import { Bot, User, AlertCircle, Loader2 } from 'lucide-react'
import { MessageRole } from '@xyxandwxx/api-gateway/enums'
import type { HistoryMessage } from '@xyxandwxx/api-gateway'

interface Props {
  message: HistoryMessage
}

/** 单条聊天气泡组件 */
export default function MessageBubble({ message }: Props) {
  const isUser = message.role === MessageRole.User
  const isError = message.role === MessageRole.Error
  const isAssistant = message.role === MessageRole.Assistant

  // 仅渲染用户、助手、错误消息；其余类型（AskAgent 等）忽略
  if (!isUser && !isAssistant && !isError) return null

  // 格式化时间戳
  const timeStr = message.timestamp
    ? new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : ''

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      <div className={`flex items-start max-w-[90%] space-x-3 ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`}>
        {/* 头像 */}
        <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-1 ${
          isUser
            ? 'bg-gray-700'
            : isError
              ? 'bg-red-900'
              : 'bg-gradient-to-br from-blue-600 to-indigo-600'
        }`}>
          {isUser
            ? <User size={16} className="text-gray-300" />
            : isError
              ? <AlertCircle size={16} className="text-red-400" />
              : <Bot size={16} className="text-white" />
          }
        </div>

        {/* 消息气泡 */}
        <div className="flex flex-col space-y-2">
          <div className={`p-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
            isUser
              ? 'bg-blue-600 text-white rounded-tr-sm'
              : isError
                ? 'bg-red-950 border border-red-800 text-red-300 rounded-tl-sm'
                : 'bg-[#161B22] border border-gray-800 text-gray-300 rounded-tl-sm'
          }`}>
            {message.content}
            {/* 流式输出光标 */}
            {message.isStreaming && (
              <Loader2 size={12} className="inline-block ml-1 animate-spin text-gray-500" />
            )}
          </div>

          <span className={`text-xs text-gray-600 ${isUser ? 'text-right' : 'text-left'}`}>
            {timeStr}
          </span>
        </div>
      </div>
    </div>
  )
}
