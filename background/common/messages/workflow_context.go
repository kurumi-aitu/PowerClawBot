package messages

// AskUserData 询问用户结构
type AskUserData struct {
	// 当前操作的函数调用ID
	FunctionCallId string `json:"functionCallId,omitempty"`
	// 询问用户输入的消息
	AskMessage string `json:"askMessage"`
}

// SpecialChatOption 特殊聊天选项
type SpecialChatOption struct {

	// KnowledgeIds 知识库ID列表
	KnowledgeIds []string `json:"knowledgeIds,omitempty"`
}
