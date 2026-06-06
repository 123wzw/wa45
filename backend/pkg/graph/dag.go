package graph

import (
	"fmt"

	"distributed-scheduler/pkg/models"
)

type Graph struct {
	nodes map[string]*models.Task
	edges map[string][]string
	inDegree map[string]int
}

func NewGraph() *Graph {
	return &Graph{
		nodes:    make(map[string]*models.Task),
		edges:    make(map[string][]string),
		inDegree: make(map[string]int),
	}
}

func (g *Graph) AddTask(task *models.Task) {
	g.nodes[task.ID] = task
	if _, exists := g.inDegree[task.ID]; !exists {
		g.inDegree[task.ID] = 0
	}
	for _, depID := range task.DependsOn {
		g.AddEdge(depID, task.ID)
	}
}

func (g *Graph) AddEdge(from, to string) {
	g.edges[from] = append(g.edges[from], to)
	g.inDegree[to]++
}

func (g *Graph) RemoveTask(taskID string) {
	task, exists := g.nodes[taskID]
	if !exists {
		return
	}
	for _, depID := range task.DependsOn {
		g.removeEdge(depID, taskID)
	}
	for _, to := range g.edges[taskID] {
		g.inDegree[to]--
	}
	delete(g.edges, taskID)
	delete(g.nodes, taskID)
	delete(g.inDegree, taskID)
}

func (g *Graph) removeEdge(from, to string) {
	edges := g.edges[from]
	for i, edge := range edges {
		if edge == to {
			g.edges[from] = append(edges[:i], edges[i+1:]...)
			break
		}
	}
	g.inDegree[to]--
}

func (g *Graph) TopologicalSort() ([]string, error) {
	var result []string
	queue := make([]string, 0)
	inDegreeCopy := make(map[string]int)
	for id, degree := range g.inDegree {
		inDegreeCopy[id] = degree
	}
	for id, degree := range inDegreeCopy {
		if degree == 0 {
			queue = append(queue, id)
		}
	}
	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		result = append(result, current)
		for _, neighbor := range g.edges[current] {
			inDegreeCopy[neighbor]--
			if inDegreeCopy[neighbor] == 0 {
				queue = append(queue, neighbor)
			}
		}
	}
	if len(result) != len(g.nodes) {
		return nil, fmt.Errorf("cycle detected in dependency graph")
	}
	return result, nil
}

func (g *Graph) GetTask(taskID string) (*models.Task, bool) {
	task, exists := g.nodes[taskID]
	return task, exists
}

func (g *Graph) GetAllTasks() []*models.Task {
	tasks := make([]*models.Task, 0, len(g.nodes))
	for _, task := range g.nodes {
		tasks = append(tasks, task)
	}
	return tasks
}

func (g *Graph) GetDependents(taskID string) []string {
	return g.edges[taskID]
}

func (g *Graph) GetDependencies(taskID string) []string {
	task, exists := g.nodes[taskID]
	if !exists {
		return nil
	}
	return task.DependsOn
}

func (g *Graph) GetEdges() []models.Edge {
	var edges []models.Edge
	for from, toList := range g.edges {
		for _, to := range toList {
			edges = append(edges, models.Edge{
				Source: from,
				Target: to,
			})
		}
	}
	return edges
}

func (g *Graph) HasCycle() bool {
	_, err := g.TopologicalSort()
	return err != nil
}

func BuildGraphFromTasks(tasks []*models.Task) (*Graph, error) {
	g := NewGraph()
	for _, task := range tasks {
		g.AddTask(task)
	}
	if g.HasCycle() {
		return nil, fmt.Errorf("dependency graph contains a cycle")
	}
	return g, nil
}
