import { Bot, Code2, User } from 'lucide-react'
import type { Message } from '@/types'

interface Props {
  message: Message
}

/** 单条聊天气泡组件 */
export default function MessageBubble({ message }: Props) {
  const isUser = message.role === 'user'

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      <div className={`flex items-start max-w-[90%] space-x-3 ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`}>
        {/* 头像 */}
        <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-1 ${
          isUser ? 'bg-gray-700' : 'bg-gradient-to-br from-blue-600 to-indigo-600'
        }`}>
          {isUser
            ? <User size={16} className="text-gray-300" />
            : <Bot size={16} className="text-white" />
          }
        </div>

        {/* 消息气泡 */}
        <div className="flex flex-col space-y-2">
          <div className={`p-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
            isUser
              ? 'bg-blue-600 text-white rounded-tr-sm'
              : 'bg-[#161B22] border border-gray-800 text-gray-300 rounded-tl-sm'
          }`}>
            {message.content}
          </div>

          {/* Artifact 卡片（AI 生成的组件引用） */}
          {message.hasArtifact && (
            <div className="mt-1 border border-gray-700 bg-[#0d1117] rounded-lg p-3 flex items-center justify-between cursor-pointer hover:border-gray-500 transition-colors">
              <div className="flex items-center space-x-3">
                <Code2 size={20} className="text-blue-400" />
                <div>
                  <p className="text-sm font-medium text-gray-200">{message.artifactTitle}</p>
                  <p className="text-xs text-gray-500">React Component</p>
                </div>
              </div>
              <button className="px-3 py-1 text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-md transition-colors border border-gray-700">
                查看
              </button>
            </div>
          )}

          <span className={`text-xs text-gray-600 ${isUser ? 'text-right' : 'text-left'}`}>
            {message.time}
          </span>
        </div>
      </div>
    </div>
  )
}
