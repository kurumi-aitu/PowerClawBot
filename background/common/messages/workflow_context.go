package messages

// AskUserData 询问用户结构
type AskUserData struct {
	// 当前操作的函数调用ID
	FunctionCallId string `json:"functionCallId,omitempty"`
	// 询问用户输入的消息
	AskMessage string `json:"askMessage"`
}
