package main

import (
	"context"
	"fmt"
	"os/exec"
	"power-claw-bot/coding_agent_gateway/interfaces"
	"strings"

	serverids "power-claw-bot/common/serverIds"

	"github.com/firasdarwish/ore"
)

// initializeModules 初始化所有模块
func initializeModules() error {
	logger := serverids.GetLogger()

	// 检测 git 环境
	logger.Info("[CodingAgentGateway] 检测 git 环境...")
	if err := checkGitEnvironment(); err != nil {
		return fmt.Errorf("git 环境检测失败: %w", err)
	}
	logger.Info("[CodingAgentGateway] git 环境检测通过")

	logger.Info("[CodingAgentGateway] 所有模块初始化完成")
	return nil
}

// checkGitEnvironment 检测系统是否安装了 git 并且可用
func checkGitEnvironment() error {
	// 检查 git 是否在 PATH 中
	gitPath, err := exec.LookPath("git")
	if err != nil {
		return fmt.Errorf("未找到 git 命令，请先安装 git: %w", err)
	}

	// 执行 git --version 验证可用性
	cmd := exec.Command("git", "--version")
	output, err := cmd.Output()
	if err != nil {
		return fmt.Errorf("git 命令执行失败: %w", err)
	}

	version := strings.TrimSpace(string(output))
	if !strings.HasPrefix(version, "git version") {
		return fmt.Errorf("git 输出异常: %s", version)
	}

	logger := serverids.GetLogger()
	logger.Info(fmt.Sprintf("[CodingAgentGateway] %s (路径: %s)", version, gitPath))
	return nil
}

// shutdownModules 关闭所有模块
func shutdownModules() {
	logger := serverids.GetLogger()

	// 关闭 Token 缓存服务（停止清理 goroutine）
	if tokenCacheSvc, err := ore.Get[interfaces.ITokenCacheService](context.Background()); err == nil && tokenCacheSvc != nil {
		tokenCacheSvc.Close()
		logger.Info("[CodingAgentGateway] Token 缓存服务已关闭")
	}

	// 关闭会话服务（停止清理 goroutine）
	if sessionSvc, err := ore.Get[interfaces.ISessionService](context.Background()); err == nil && sessionSvc != nil {
		sessionSvc.Close()
		logger.Info("[CodingAgentGateway] 会话服务已关闭")
	}

	// 关闭数据库连接
	if sqliteDB != nil {
		if err := sqliteDB.Close(); err != nil {
			logger.Error(fmt.Sprintf("[CodingAgentGateway] 关闭数据库失败: %v", err))
		} else {
			logger.Info("[CodingAgentGateway] 数据库已关闭")
		}
	}

	logger.Info("[CodingAgentGateway] 所有模块已关闭")
}
