package serverids

import (
	"context"
	"power-claw-bot/common/interfaces"

	"github.com/firasdarwish/ore"
)

func GetLogger() interfaces.ILogger {
	ctx := context.Background()
	logger, _ := ore.Get[interfaces.ILogger](ctx)
	return logger
}

func GetAgentManager() interfaces.IAgentManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IAgentManager](ctx)
	return v
}

func GetToolsManager() interfaces.IToolsManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IToolsManager](ctx)
	return v
}

func GetSkillManager() interfaces.ISkillManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ISkillManager](ctx)
	return v
}

func GetKnowledgeManager() interfaces.IKnowledgeManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IKnowledgeManager](ctx)
	return v
}

func GetAgentMemorySystem() interfaces.IAgentMemorySystem {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IAgentMemorySystem](ctx)
	return v
}

func GetMessageOrientedMiddleware() interfaces.IMessageOrientedMiddleware {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IMessageOrientedMiddleware](ctx)
	return v
}

func GetPowerClawConfig() interfaces.IPowerClawConfig {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IPowerClawConfig](ctx)
	return v
}

func GetDataBase() interfaces.IDatabase {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IDatabase](ctx)
	return v
}

func GetUserManager() interfaces.IUserManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IUserManager](ctx)
	return v
}

func GetTaskManager() interfaces.ITaskManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ITaskManager](ctx)
	return v
}

func GetProcessEnvManager() interfaces.IProcessEnvManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IProcessEnvManager](ctx)
	return v
}

func GetSessionRuntime() interfaces.ISessionRuntime {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ISessionRuntime](ctx)
	return v
}

func GetMessageChannel() interfaces.IMessageChannel {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IMessageChannel](ctx)
	return v
}

func GetMessageBusManager() interfaces.IMessageBusManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IMessageBusManager](ctx)
	return v
}

func GetMessageSession() interfaces.IMessageSession {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IMessageSession](ctx)
	return v
}

func GetModel() interfaces.IModel {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IModel](ctx)
	return v
}

func GetHandleCommandMessage() interfaces.IHandleCommandMessage {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IHandleCommandMessage](ctx)
	return v
}

func GetPageRouterManager() interfaces.IPageRouterManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IPageRouterManager](ctx)
	return v
}

func GetMessageRunner() interfaces.IMessageRunner {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IMessageRunner](ctx)
	return v
}

func GetToolsLibrary() interfaces.IToolsLibrary {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IToolsLibrary](ctx)
	return v
}

func GetMcpToolsLibrary() interfaces.IMcpToolsLibrary {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IMcpToolsLibrary](ctx)
	return v
}

func GetTextEmbedding() interfaces.ITextEmbedding {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ITextEmbedding](ctx)
	return v
}

func GetSkillLoader() interfaces.ISkillLoader {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ISkillLoader](ctx)
	return v
}

func GetAgentSystemEventHooker() interfaces.IAgentSystemEventHooker {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IAgentSystemEventHooker](ctx)
	return v
}

func GetAgentBuildMessageContext() interfaces.IAgentBuildMessageContext {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IAgentBuildMessageContext](ctx)
	return v
}

func GetUserWorkflowSessionContext() interfaces.IUserWorkflowSessionContext {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IUserWorkflowSessionContext](ctx)
	return v
}

func GetWorkflowPromptContextManager() interfaces.IWorkflowPromptContextManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IWorkflowPromptContextManager](ctx)
	return v
}

func GetMessageHookManager() interfaces.IMessageHookManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IMessageHookManager](ctx)
	return v
}

func GetTenantHookManager() interfaces.ITenantHookManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.ITenantHookManager](ctx)
	return v
}

func GetUserEnvsManager() interfaces.IUserEnvsManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IUserEnvsManager](ctx)
	return v
}

func GetUserToolsLibraryManager() interfaces.IUserToolsLibraryManager {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IUserToolsLibraryManager](ctx)
	return v
}

func GetImportAndExportService() interfaces.IImportAndExportService {
	ctx := context.Background()
	v, _ := ore.Get[interfaces.IImportAndExportService](ctx)
	return v
}
