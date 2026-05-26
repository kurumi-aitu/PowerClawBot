import { useEffect, useRef, useState } from 'react'
import { Loader2, Plus, Send, TerminalSquare, Wifi, WifiOff } from 'lucide-react'
import MessageBubble from '@/commonts/common/MessageBubble'
import { useChat } from '@/context/ChatContext'

/** 左侧聊天对话面板 */
export default function ChatPanel() {
  const {
    currentMessages,
    isConnected,
    isLoading,
    connectionError,
    isTokenExpired,
    sendMessage,
    connect,
    startNewSession,
  } = useChat()

  const [inputValue, setInputValue] = useState('')
  const chatEndRef = useRef<HTMLDivElement>(null)

  // 新消息时自动滚到底部
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [currentMessages])

  // 挂载时自动连接
  useEffect(() => {
    connect()
  }, [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || isLoading) return
    sendMessage(inputValue.trim())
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
        <div className="flex items-center space-x-2">
          {/* 连接状态指示 */}
          {isConnected
            ? <Wifi size={14} className="text-green-500" />
            : <WifiOff size={14} className="text-gray-500" />
          }
          {/* 新建会话 */}
          <button
            onClick={startNewSession}
            disabled={!isConnected}
            className="p-1.5 hover:bg-gray-800 rounded-md text-gray-400 hover:text-gray-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            title="新建会话"
          >
            <Plus size={18} />
          </button>
        </div>
      </header>

      {/* 错误提示 */}
      {(connectionError || isTokenExpired) && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-red-950 border border-red-800 text-red-300 text-xs">
          {isTokenExpired ? '登录已过期，请重新登录后刷新页面' : connectionError}
        </div>
      )}

      {/* 消息列表 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
        {currentMessages.length === 0 && !connectionError && (
          <div className="flex flex-col items-center justify-center h-full text-gray-600 space-y-2">
            <TerminalSquare size={32} />
            <p className="text-sm">描述你想构建的功能，开始对话</p>
          </div>
        )}
        {currentMessages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}
        {/* 加载中气泡 */}
        {isLoading && (
          <div className="flex items-start space-x-3">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center">
              <Loader2 size={14} className="text-white animate-spin" />
            </div>
            <div className="p-3 rounded-2xl rounded-tl-sm bg-[#161B22] border border-gray-800">
              <div className="flex space-x-1">
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}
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
            placeholder={isConnected ? '描述你想构建的功能或遇到的问题...' : '正在连接服务器...'}
            disabled={!isConnected || isLoading}
            className="w-full bg-transparent text-sm text-gray-200 p-3 outline-none resize-none min-h-[80px] disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <div className="flex items-center justify-end p-2">
            <button
              type="submit"
              disabled={!inputValue.trim() || !isConnected || isLoading}
              className="flex items-center justify-center p-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-800 disabled:text-gray-600 text-white rounded-lg transition-colors"
            >
              {isLoading
                ? <Loader2 size={18} className="animate-spin" />
                : <Send size={18} className={inputValue.trim() ? 'translate-x-0.5' : ''} />
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
