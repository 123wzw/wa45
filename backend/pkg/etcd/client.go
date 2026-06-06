package etcd

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	clientv3 "go.etcd.io/etcd/client/v3"
	"distributed-scheduler/pkg/models"
)

const (
	taskPrefix = "/scheduler/tasks/"
	statusPrefix = "/scheduler/status/"
)

type Client struct {
	cli *clientv3.Client
}

func NewClient(endpoints []string) (*Client, error) {
	cli, err := clientv3.New(clientv3.Config{
		Endpoints:   endpoints,
		DialTimeout: 5 * time.Second,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to connect to etcd: %w", err)
	}
	return &Client{cli: cli}, nil
}

func (c *Client) Close() error {
	return c.cli.Close()
}

func (c *Client) PutTask(ctx context.Context, task *models.Task) error {
	data, err := json.Marshal(task)
	if err != nil {
		return fmt.Errorf("failed to marshal task: %w", err)
	}
	key := taskPrefix + task.ID
	_, err = c.cli.Put(ctx, key, string(data))
	if err != nil {
		return fmt.Errorf("failed to put task: %w", err)
	}
	return nil
}

func (c *Client) GetTask(ctx context.Context, taskID string) (*models.Task, error) {
	key := taskPrefix + taskID
	resp, err := c.cli.Get(ctx, key)
	if err != nil {
		return nil, fmt.Errorf("failed to get task: %w", err)
	}
	if len(resp.Kvs) == 0 {
		return nil, fmt.Errorf("task not found: %s", taskID)
	}
	var task models.Task
	if err := json.Unmarshal(resp.Kvs[0].Value, &task); err != nil {
		return nil, fmt.Errorf("failed to unmarshal task: %w", err)
	}
	return &task, nil
}

func (c *Client) GetAllTasks(ctx context.Context) ([]*models.Task, error) {
	resp, err := c.cli.Get(ctx, taskPrefix, clientv3.WithPrefix())
	if err != nil {
		return nil, fmt.Errorf("failed to get all tasks: %w", err)
	}
	tasks := make([]*models.Task, 0, len(resp.Kvs))
	for _, kv := range resp.Kvs {
		var task models.Task
		if err := json.Unmarshal(kv.Value, &task); err != nil {
			return nil, fmt.Errorf("failed to unmarshal task: %w", err)
		}
		tasks = append(tasks, &task)
	}
	return tasks, nil
}

func (c *Client) DeleteTask(ctx context.Context, taskID string) error {
	key := taskPrefix + taskID
	_, err := c.cli.Delete(ctx, key)
	if err != nil {
		return fmt.Errorf("failed to delete task: %w", err)
	}
	return nil
}

func (c *Client) UpdateTaskStatus(ctx context.Context, taskID string, status models.TaskStatus) error {
	task, err := c.GetTask(ctx, taskID)
	if err != nil {
		return err
	}
	task.Status = status
	task.UpdatedAt = time.Now()
	if status == models.TaskStatusRunning {
		task.StartedAt = time.Now()
	}
	if status == models.TaskStatusSuccess || status == models.TaskStatusFailed {
		task.FinishedAt = time.Now()
	}
	return c.PutTask(ctx, task)
}

func (c *Client) UpdateTaskOutput(ctx context.Context, taskID string, output string, taskError string) error {
	task, err := c.GetTask(ctx, taskID)
	if err != nil {
		return err
	}
	task.Output = output
	task.Error = taskError
	task.UpdatedAt = time.Now()
	return c.PutTask(ctx, task)
}

func (c *Client) WatchTasks(ctx context.Context) clientv3.WatchChan {
	return c.cli.Watch(ctx, taskPrefix, clientv3.WithPrefix())
}

func (c *Client) WatchTaskStatus(ctx context.Context) clientv3.WatchChan {
	return c.cli.Watch(ctx, statusPrefix, clientv3.WithPrefix())
}
