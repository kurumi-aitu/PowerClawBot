package utils

import (
	"fmt"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"

)

// fakeAgentToAsk 使用 LLM 代理进行问答
func FakeAgentToAsk(systemPrompt string, prompt string, agentCtx interfaces.IAgentBuildMessageContext, agentName string, agentDescribe string) (string, error) {
	model := serverids.GetModel()
	if model == nil {
		return "", fmt.Errorf("未找到模型服务")
	}

	// 创建临时上下文
	tmpContext := agentCtx.ForkContext()
	tmpContext.SetAgent(&messages.Agent{
		IsFake:       true,
		Name:         agentName,
		Describe:     agentDescribe,
		SystemPrompt: systemPrompt,
		IsEnabled:    true,
		Temperature:  1,
	})
	tmpContext.AppendMessage(messages.NewUserMessage(prompt, agentName, nil))

	// 调用模型
	var stack = messages.IWorkflowStack{
		Message: messages.WorkflowStackMessage{},
	}
	res, err := model.Chat(tmpContext, &stack)
	if err != nil {
		return "", err
	}

	return res.Content, nil
}
