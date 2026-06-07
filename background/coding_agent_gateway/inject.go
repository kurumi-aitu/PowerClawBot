package main

import (
	"power-claw-bot/coding_agent_gateway/service"
	serverids "power-claw-bot/common/serverIds"
)

// gitService 全局 git 操作服务实例
var gitService *service.GitService

// registerServices 注册所有服务
func registerServices() {
	logger := serverids.GetLogger()

	// 创建 git 操作服务
	gitService = service.NewGitService(logger)
}
