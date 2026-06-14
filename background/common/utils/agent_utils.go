package utils

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
)

// RunAgentToAsk 运行智能体进行问答
func RunAgentToAsk(agentContext interfaces.IAgentBuildMessageContext) (string, error) {
	// 调用模型
	model := serverids.GetModel()
	if model == nil {
		return "", fmt.Errorf("未找到模型服务")
	}
	var stack = messages.IWorkflowStack{
		Message: messages.WorkflowStackMessage{},
	}
	res, err := model.Chat(agentContext, &stack)
	if err != nil {
		return "", err
	}

	return res.Content, nil
}

// fakeAgentToAsk 使用 LLM 代理进行问答
func FakeAgentToAsk(systemPrompt string, prompt string, agentCtx interfaces.IAgentBuildMessageContext, agentName string, agentDescribe string, isFake bool) (string, error) {
	// 创建临时上下文
	tmpContext := agentCtx.ForkContext()
	tmpContext.SetAgent(&messages.Agent{
		IsFake:       isFake,
		Name:         agentName,
		Describe:     agentDescribe,
		SystemPrompt: systemPrompt,
		IsEnabled:    true,
		Temperature:  1,
	})
	tmpContext.AppendMessage(messages.NewUserMessage(prompt, agentName, nil))

	return RunAgentToAsk(tmpContext)
}
