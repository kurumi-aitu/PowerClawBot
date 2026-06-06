package execute

import "power-claw-bot/common/messages"

// PeekStack 查看栈顶元素
func PeekStack(stack *[]messages.IWorkflowStack) *messages.IWorkflowStack {
	if stack == nil || len(*stack) == 0 {
		return nil
	}
	return &(*stack)[len(*stack)-1]
}

func PopStack(stack *[]messages.IWorkflowStack) *messages.IWorkflowStack {
	if stack == nil || len(*stack) == 0 {
		return nil
	}
	top := &(*stack)[len(*stack)-1]
	*stack = (*stack)[:len(*stack)-1]
	return top
}

// PushStack 入栈
func PushStack(stack *[]messages.IWorkflowStack, item messages.IWorkflowStack) {
	*stack = append(*stack, item)
}
