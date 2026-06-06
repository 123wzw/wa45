package scheduler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"time"

	clientv3 "go.etcd.io/etcd/client/v3"
	"distributed-scheduler/pkg/etcd"
	"distributed-scheduler/pkg/executor"
	"distributed-scheduler/pkg/graph"
	"distributed-scheduler/pkg/models"
)

type Scheduler struct {
	etcdClient *etcd.Client
	executor   *executor.Executor
	graph      *graph.Graph
	mu         sync.RWMutex
	running    bool
}

func NewScheduler(etcdEndpoints []string, execTimeout time.Duration) (*Scheduler, error) {
	etcdCli, err := etcd.NewClient(etcdEndpoints)
	if err != nil {
		return nil, fmt.Errorf("failed to create etcd client: %w", err)
	}

	exec := executor.NewExecutor(execTimeout)

	return &Scheduler{
		etcdClient: etcdCli,
		executor:   exec,
		graph:      graph.NewGraph(),
	}, nil
}

func (s *Scheduler) Start(ctx context.Context) error {
	s.running = true
	if err := s.loadTasks(ctx); err != nil {
		return fmt.Errorf("failed to load tasks: %w", err)
	}
	go s.watchTasks(ctx)
	go s.scheduleLoop(ctx)
	log.Println("Scheduler started successfully")
	return nil
}

func (s *Scheduler) Stop() {
	s.running = false
	s.etcdClient.Close()
}

func (s *Scheduler) loadTasks(ctx context.Context) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	tasks, err := s.etcdClient.GetAllTasks(ctx)
	if err != nil {
		return err
	}

	s.graph = graph.NewGraph()
	for _, task := range tasks {
		s.graph.AddTask(task)
	}
	return nil
}

func (s *Scheduler) watchTasks(ctx context.Context) {
	watchChan := s.etcdClient.WatchTasks(ctx)
	for watchResp := range watchChan {
		for _, event := range watchResp.Events {
			switch event.Type {
			case clientv3.EventTypePut:
				var task models.Task
				if err := json.Unmarshal(event.Kv.Value, &task); err != nil {
					log.Printf("Failed to unmarshal task from watch event: %v", err)
					continue
				}
				s.mu.Lock()
				s.graph.AddTask(&task)
				s.mu.Unlock()
				log.Printf("Task updated: %s (%s)", task.ID, task.Status)
				if task.Status == models.TaskStatusSuccess || task.Status == models.TaskStatusFailed {
					go s.checkAndScheduleDependents(ctx, task.ID)
				}
			case clientv3.EventTypeDelete:
				taskID := string(event.Kv.Key[len("/scheduler/tasks/"):])
				s.mu.Lock()
				s.graph.RemoveTask(taskID)
				s.mu.Unlock()
				log.Printf("Task deleted: %s", taskID)
			}
		}
	}
}

func (s *Scheduler) scheduleLoop(ctx context.Context) {
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if s.running {
				s.scheduleReadyTasks(ctx)
			}
		}
	}
}

func (s *Scheduler) scheduleReadyTasks(ctx context.Context) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	tasks := s.graph.GetAllTasks()
	for _, task := range tasks {
		if task.Status != models.TaskStatusPending {
			continue
		}
		if s.canRunTask(task) {
			go s.runTask(ctx, task.ID)
		}
	}
}

func (s *Scheduler) canRunTask(task *models.Task) bool {
	for _, depID := range task.DependsOn {
		depTask, exists := s.graph.GetTask(depID)
		if !exists {
			return false
		}
		if depTask.Status == models.TaskStatusBlocked {
			return false
		}
		if depTask.Status != models.TaskStatusSuccess {
			return false
		}
	}
	return true
}

func (s *Scheduler) runTask(ctx context.Context, taskID string) {
	s.mu.Lock()
	task, exists := s.graph.GetTask(taskID)
	if !exists || task.Status != models.TaskStatusPending {
		s.mu.Unlock()
		return
	}
	task.Status = models.TaskStatusRunning
	task.StartedAt = time.Now()
	task.UpdatedAt = time.Now()
	s.graph.AddTask(task)
	s.mu.Unlock()

	if err := s.etcdClient.UpdateTaskStatus(ctx, taskID, models.TaskStatusRunning); err != nil {
		log.Printf("Failed to update task status to running: %v", err)
	}

	log.Printf("Executing task: %s (attempt %d/%d)", task.Name, task.RetryCount+1, task.MaxRetries)
	result, err := s.executor.Execute(task.Command)
	if err != nil {
		log.Printf("Executor error for task %s: %v", taskID, err)
		s.handleTaskCompletion(ctx, taskID, "", err.Error(), false)
		return
	}

	success := result.Success
	if success {
		log.Printf("Task completed successfully: %s", task.Name)
		s.handleTaskCompletion(ctx, taskID, result.Output, result.Error, true)
	} else {
		log.Printf("Task failed: %s, error: %s", task.Name, result.Error)
		s.handleTaskCompletion(ctx, taskID, result.Output, result.Error, false)
	}
}

func (s *Scheduler) handleTaskCompletion(ctx context.Context, taskID, output, taskError string, success bool) {
	s.mu.Lock()
	task, exists := s.graph.GetTask(taskID)
	if !exists {
		s.mu.Unlock()
		return
	}

	if success {
		task.Status = models.TaskStatusSuccess
		task.Output = output
		task.Error = taskError
		task.FinishedAt = time.Now()
		task.UpdatedAt = time.Now()
		s.graph.AddTask(task)
		s.mu.Unlock()

		if err := s.etcdClient.PutTask(ctx, task); err != nil {
			log.Printf("Failed to update task: %v", err)
		}
		go s.checkAndScheduleDependents(ctx, taskID)
	} else {
		task.RetryCount++
		task.Output = output
		task.Error = taskError
		task.FinishedAt = time.Now()
		task.UpdatedAt = time.Now()

		maxRetries := task.MaxRetries
		if maxRetries <= 0 {
			maxRetries = models.MaxRetries
		}

		if task.RetryCount < maxRetries {
			log.Printf("Task %s failed, retrying (%d/%d)...", task.Name, task.RetryCount, maxRetries)
			task.Status = models.TaskStatusPending
			s.graph.AddTask(task)
			s.mu.Unlock()

			if err := s.etcdClient.PutTask(ctx, task); err != nil {
				log.Printf("Failed to update task for retry: %v", err)
			}
			go func() {
				retryDelay := time.Duration(task.RetryCount) * 2 * time.Second
				time.Sleep(retryDelay)
				s.mu.RLock()
				currentTask, exists := s.graph.GetTask(taskID)
				s.mu.RUnlock()
				if exists && currentTask.Status == models.TaskStatusPending && s.canRunTask(currentTask) {
					s.runTask(ctx, taskID)
				}
			}()
		} else {
			log.Printf("Task %s failed after %d retries, blocking downstream tasks", task.Name, maxRetries)
			task.Status = models.TaskStatusFailed
			s.graph.AddTask(task)
			s.mu.Unlock()

			if err := s.etcdClient.PutTask(ctx, task); err != nil {
				log.Printf("Failed to update task: %v", err)
			}
			go s.blockDownstreamTasks(ctx, taskID)
		}
	}
}

func (s *Scheduler) blockDownstreamTasks(ctx context.Context, failedTaskID string) {
	s.mu.Lock()
	blockedTasks := make([]string, 0)
	queue := []string{failedTaskID}
	visited := make(map[string]bool)
	visited[failedTaskID] = true

	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]

		dependents := s.graph.GetDependents(current)
		for _, depID := range dependents {
			if !visited[depID] {
				visited[depID] = true
				queue = append(queue, depID)

				task, exists := s.graph.GetTask(depID)
				if exists && (task.Status == models.TaskStatusPending || task.Status == models.TaskStatusRunning) {
					task.Status = models.TaskStatusBlocked
					task.Error = "上游任务失败，已被阻塞"
					task.UpdatedAt = time.Now()
					s.graph.AddTask(task)
					blockedTasks = append(blockedTasks, depID)
					log.Printf("Task %s blocked due to upstream failure", task.Name)
				}
			}
		}
	}
	s.mu.Unlock()

	for _, taskID := range blockedTasks {
		s.mu.RLock()
		task, _ := s.graph.GetTask(taskID)
		s.mu.RUnlock()
		if task != nil {
			if err := s.etcdClient.PutTask(ctx, task); err != nil {
				log.Printf("Failed to update blocked task %s: %v", taskID, err)
			}
		}
	}
}

func (s *Scheduler) checkAndScheduleDependents(ctx context.Context, completedTaskID string) {
	s.mu.RLock()
	dependents := s.graph.GetDependents(completedTaskID)
	s.mu.RUnlock()

	for _, depID := range dependents {
		s.mu.RLock()
		depTask, exists := s.graph.GetTask(depID)
		if !exists || depTask.Status != models.TaskStatusPending {
			s.mu.RUnlock()
			continue
		}
		canRun := s.canRunTask(depTask)
		s.mu.RUnlock()

		if canRun {
			go s.runTask(ctx, depID)
		}
	}
}

func (s *Scheduler) GetGraph() *graph.Graph {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.graph
}

func (s *Scheduler) GetAllTasks() []*models.Task {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.graph.GetAllTasks()
}

func (s *Scheduler) GetTask(taskID string) (*models.Task, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.graph.GetTask(taskID)
}

func (s *Scheduler) TriggerTask(ctx context.Context, taskID string) error {
	s.mu.Lock()
	task, exists := s.graph.GetTask(taskID)
	if !exists {
		s.mu.Unlock()
		return fmt.Errorf("task not found: %s", taskID)
	}
	if task.Status == models.TaskStatusRunning {
		s.mu.Unlock()
		return fmt.Errorf("task is already running")
	}
	task.Status = models.TaskStatusPending
	task.RetryCount = 0
	task.Output = ""
	task.Error = ""
	task.UpdatedAt = time.Now()
	s.graph.AddTask(task)
	s.mu.Unlock()

	if err := s.etcdClient.PutTask(ctx, task); err != nil {
		return err
	}
	go func() {
		time.Sleep(100 * time.Millisecond)
		s.scheduleReadyTasks(ctx)
	}()
	return nil
}

func (s *Scheduler) ResetBlockedTasks(ctx context.Context, taskID string) error {
	s.mu.Lock()
	queue := []string{taskID}
	visited := make(map[string]bool)
	visited[taskID] = true
	resetTasks := make([]string, 0)

	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]

		dependents := s.graph.GetDependents(current)
		for _, depID := range dependents {
			if !visited[depID] {
				visited[depID] = true
				queue = append(queue, depID)

				task, exists := s.graph.GetTask(depID)
				if exists && task.Status == models.TaskStatusBlocked {
					task.Status = models.TaskStatusPending
					task.RetryCount = 0
					task.Error = ""
					task.UpdatedAt = time.Now()
					s.graph.AddTask(task)
					resetTasks = append(resetTasks, depID)
					log.Printf("Task %s reset from blocked to pending", task.Name)
				}
			}
		}
	}
	s.mu.Unlock()

	for _, tID := range resetTasks {
		s.mu.RLock()
		task, _ := s.graph.GetTask(tID)
		s.mu.RUnlock()
		if task != nil {
			if err := s.etcdClient.PutTask(ctx, task); err != nil {
				log.Printf("Failed to update reset task %s: %v", tID, err)
			}
		}
	}
	return nil
}

func (s *Scheduler) CancelTask(ctx context.Context, taskID string) error {
	s.mu.Lock()
	task, exists := s.graph.GetTask(taskID)
	if !exists {
		s.mu.Unlock()
		return fmt.Errorf("task not found: %s", taskID)
	}
	if task.Status != models.TaskStatusRunning && task.Status != models.TaskStatusPending {
		s.mu.Unlock()
		return fmt.Errorf("cannot cancel task in status: %s", task.Status)
	}
	task.Status = models.TaskStatusCancelled
	task.UpdatedAt = time.Now()
	s.graph.AddTask(task)
	s.mu.Unlock()

	return s.etcdClient.PutTask(ctx, task)
}

func (s *Scheduler) CreateTask(ctx context.Context, task *models.Task) error {
	s.mu.Lock()
	s.graph.AddTask(task)
	s.mu.Unlock()
	return s.etcdClient.PutTask(ctx, task)
}

func (s *Scheduler) UpdateTask(ctx context.Context, taskID string, updates *models.TaskUpdateRequest) (*models.Task, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	task, exists := s.graph.GetTask(taskID)
	if !exists {
		return nil, fmt.Errorf("task not found: %s", taskID)
	}

	if updates.Name != "" {
		task.Name = updates.Name
	}
	if updates.Command != "" {
		task.Command = updates.Command
	}
	if updates.Description != "" {
		task.Description = updates.Description
	}
	if updates.DependsOn != nil {
		task.DependsOn = updates.DependsOn
	}
	task.UpdatedAt = time.Now()

	s.graph.RemoveTask(taskID)
	s.graph.AddTask(task)

	if err := s.etcdClient.PutTask(ctx, task); err != nil {
		return nil, err
	}
	return task, nil
}

func (s *Scheduler) DeleteTask(ctx context.Context, taskID string) error {
	s.mu.Lock()
	s.graph.RemoveTask(taskID)
	s.mu.Unlock()
	return s.etcdClient.DeleteTask(ctx, taskID)
}
