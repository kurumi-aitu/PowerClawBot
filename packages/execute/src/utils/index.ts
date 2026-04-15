import { IWorkflowStack } from '@xyxandwxx/common';

export * from './textUtils.js';

export function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 判断是否是用户输入的消息
 * @param stack 当前工作流堆栈
 * @returns 是否是用户输入的消息
 */
export function isUserInputMessage(stack : IWorkflowStack) {
    return stack.functionCallId === undefined;
}

/**
 * 判断是否是智能体回复的消息
 * @param stack 当前工作流堆栈
 * @returns 是否是智能体回复的消息
 */
export function isAgentAnswerMessage(stack : IWorkflowStack) {
    return stack.functionCallId !== undefined;
}