import { useEffect, useRef, useState } from 'react'
import { Paperclip, Plus, Send, TerminalSquare } from 'lucide-react'
import type { Message } from '@/types'
import MessageBubble from '@/commonts/common/MessageBubble'

interface Props {
  messages: Message[]
  onSendMessage: (content: string) => void
}

/** 左侧聊天对话面板 */
export default function ChatPanel({ messages, onSendMessage }: Props) {
  const [inputValue, setInputValue] = useState('')
  const chatEndRef = useRef<HTMLDivElement>(null)

  // 新消息时自动滚到底部
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim()) return
    onSendMessage(inputValue)
    setInputValue('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter 发送，Shift+Enter 换行
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  return (
    <div className="w-full flex flex-col h-full">
      {/* 头部 */}
      <header className="flex items-center justify-between p-4 border-b border-gray-800 bg-[#161B22] flex-shrink-0">
        <div className="flex items-center space-x-2">
          <div className="bg-blue-600 p-1.5 rounded-md">
            <TerminalSquare size={20} className="text-white" />
          </div>
          <h1 className="text-sm font-semibold text-gray-100">AI 编程助手</h1>
        </div>
        <button className="p-1.5 hover:bg-gray-800 rounded-md text-gray-400 hover:text-gray-100 transition-colors">
          <Plus size={18} />
        </button>
      </header>

      {/* 消息列表 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* 输入框区域 */}
      <div className="p-4 bg-[#161B22] border-t border-gray-800 flex-shrink-0">
        <form
          onSubmit={handleSubmit}
          className="flex flex-col bg-[#0d1117] border border-gray-700 rounded-xl overflow-hidden focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-all"
        >
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="描述你想构建的功能或遇到的问题..."
            className="w-full bg-transparent text-sm text-gray-200 p-3 outline-none resize-none min-h-[80px]"
          />
          <div className="flex items-center justify-between p-2">
            <button
              type="button"
              className="p-2 text-gray-500 hover:text-gray-300 hover:bg-gray-800 rounded-lg transition-colors"
            >
              <Paperclip size={18} />
            </button>
            <button
              type="submit"
              disabled={!inputValue.trim()}
              className="flex items-center justify-center p-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-800 disabled:text-gray-600 text-white rounded-lg transition-colors"
            >
              <Send size={18} className={inputValue.trim() ? 'translate-x-0.5' : ''} />
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
