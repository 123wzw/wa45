package api

import (
	"context"
	"net/http"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"distributed-scheduler/pkg/models"
	"distributed-scheduler/pkg/scheduler"
)

type Handler struct {
	scheduler *scheduler.Scheduler
}

func NewHandler(s *scheduler.Scheduler) *Handler {
	return &Handler{scheduler: s}
}

func (h *Handler) SetupRouter() *gin.Engine {
	r := gin.Default()
	r.Use(cors.New(cors.Config{
		AllowAllOrigins:  true,
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	api := r.Group("/api")
	{
		api.GET("/tasks", h.GetAllTasks)
		api.GET("/tasks/:id", h.GetTask)
		api.POST("/tasks", h.CreateTask)
		api.PUT("/tasks/:id", h.UpdateTask)
		api.DELETE("/tasks/:id", h.DeleteTask)
		api.POST("/tasks/:id/trigger", h.TriggerTask)
		api.POST("/tasks/:id/cancel", h.CancelTask)
		api.POST("/tasks/:id/reset-blocked", h.ResetBlocked)
		api.GET("/graph", h.GetGraph)
		api.POST("/trigger-all", h.TriggerAll)
	}

	return r
}

func (h *Handler) GetAllTasks(c *gin.Context) {
	tasks := h.scheduler.GetAllTasks()
	c.JSON(http.StatusOK, gin.H{"tasks": tasks})
}

func (h *Handler) GetTask(c *gin.Context) {
	id := c.Param("id")
	task, exists := h.scheduler.GetTask(id)
	if !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": "task not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"task": task})
}

func (h *Handler) CreateTask(c *gin.Context) {
	var req models.TaskCreateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	task := &models.Task{
		ID:          uuid.New().String(),
		Name:        req.Name,
		Command:     req.Command,
		Description: req.Description,
		DependsOn:   req.DependsOn,
		Status:      models.TaskStatusPending,
		RetryCount:  0,
		MaxRetries:  models.MaxRetries,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}

	ctx := context.Background()
	if err := h.scheduler.CreateTask(ctx, task); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"task": task})
}

func (h *Handler) UpdateTask(c *gin.Context) {
	id := c.Param("id")
	var req models.TaskUpdateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	ctx := context.Background()
	task, err := h.scheduler.UpdateTask(ctx, id, &req)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"task": task})
}

func (h *Handler) DeleteTask(c *gin.Context) {
	id := c.Param("id")
	ctx := context.Background()
	if err := h.scheduler.DeleteTask(ctx, id); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "task deleted"})
}

func (h *Handler) TriggerTask(c *gin.Context) {
	id := c.Param("id")
	ctx := context.Background()
	if err := h.scheduler.TriggerTask(ctx, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "task triggered"})
}

func (h *Handler) CancelTask(c *gin.Context) {
	id := c.Param("id")
	ctx := context.Background()
	if err := h.scheduler.CancelTask(ctx, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "task cancelled"})
}

func (h *Handler) GetGraph(c *gin.Context) {
	graph := h.scheduler.GetGraph()
	tasks := h.scheduler.GetAllTasks()
	edges := graph.GetEdges()

	nodes := make([]models.Task, 0, len(tasks))
	for _, t := range tasks {
		nodes = append(nodes, *t)
	}

	c.JSON(http.StatusOK, models.GraphData{
		Nodes: nodes,
		Edges: edges,
	})
}

func (h *Handler) ResetBlocked(c *gin.Context) {
	id := c.Param("id")
	ctx := context.Background()
	if err := h.scheduler.ResetBlockedTasks(ctx, id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "blocked tasks reset"})
}

func (h *Handler) TriggerAll(c *gin.Context) {
	ctx := context.Background()
	tasks := h.scheduler.GetAllTasks()
	for _, task := range tasks {
		if task.Status == models.TaskStatusSuccess || task.Status == models.TaskStatusFailed || task.Status == models.TaskStatusCancelled || task.Status == models.TaskStatusBlocked {
			h.scheduler.TriggerTask(ctx, task.ID)
		}
	}
	c.JSON(http.StatusOK, gin.H{"message": "all tasks triggered"})
}
