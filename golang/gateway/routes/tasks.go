package routes

import (
	"fmt"
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterTaskRoutes 注册定时任务相关路由
func RegisterTaskRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	taskRouter := router.Group("/tasks")
	{
		// 获取任务列表
		// GET /api/tasks
		taskRouter.GET("", middleware.AuthenticateToken(), func(c *gin.Context) {
			user := middleware.GetAuthUser(c)
			if user == nil || user.Username == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "User not authenticated",
				})
				return
			}

			taskManager := serverids.GetTaskManager()
			if taskManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "任务管理器服务不可用",
				})
				return
			}

			tasks := taskManager.GetTasks(user.Username)

			if logger != nil {
				logger.Debug(fmt.Sprintf("[TasksRoute] Retrieved %d tasks for user: %s", len(tasks), user.Username))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    tasks,
			})
		})

		// 获取单个任务详情
		// GET /api/tasks/:taskId
		taskRouter.GET("/:taskId", middleware.AuthenticateToken(), func(c *gin.Context) {
			user := middleware.GetAuthUser(c)
			if user == nil || user.Username == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "User not authenticated",
				})
				return
			}

			taskId := c.Param("taskId")

			taskManager := serverids.GetTaskManager()
			if taskManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "任务管理器服务不可用",
				})
				return
			}

			task := taskManager.GetTask(user.Username, taskId)
			if task == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Task not found",
				})
				return
			}

			if logger != nil {
				logger.Debug(fmt.Sprintf("[TasksRoute] Retrieved task: %s for user: %s", taskId, user.Username))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    task,
			})
		})
	}
}
