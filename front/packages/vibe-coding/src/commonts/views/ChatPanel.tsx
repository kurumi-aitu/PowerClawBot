import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, Bot, BrainCircuit, Check, ChevronRight, Code2,
  Copy, Cpu, FileEdit, FileText, Loader2, Paperclip,
  Plus, RefreshCw, Send, Sparkles, TerminalSquare,
  User, Wifi, WifiOff, Wrench, XCircle, BookOpen, Play
} from 'lucide-react'
import { MessageRole } from '@xyxandwxx/api-gateway/enums'
import type { HistoryMessage } from '@xyxandwxx/api-gateway'
import { useChat } from '@/context/ChatContext'

// ==================== 类型 ====================

interface ToolCall {
  toolName: string
  args: string
  status: 'pending' | 'success' | 'failed'
  result?: string
  error?: string
  timestamp?: number
}

interface InternalStep {
  type: 'ask' | 'reason' | 'tool'
  msg: HistoryMessage
  tool?: ToolCall
}

interface Turn {
  userMsg: HistoryMessage | null
  internalSteps: InternalStep[]
  finalContent: Array<{ type: 'content'; msg: HistoryMessage }>
}

// ==================== 工具函数 ====================

function formatTime(ts?: number): string {
  if (!ts) return ''
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** 将扁平消息列表聚合成「对话回合 (Turn)」 */
function buildTurns(messages: HistoryMessage[]): Turn[] {
  const turns: Turn[] = []
  let current: Turn | null = null

  for (const msg of messages) {
    if (msg.role === MessageRole.User || msg.role === MessageRole.AskUser) {
      if (current) turns.push(current)
      current = { userMsg: msg, internalSteps: [], finalContent: [] }
    } else {
      if (!current) current = { userMsg: null, internalSteps: [], finalContent: [] }

      if (msg.role === MessageRole.AskAgent) {
        current.internalSteps.push({ type: 'ask', msg })
      } else if (msg.role === MessageRole.Assistant) {
        if (msg.reasonContent) {
          current.internalSteps.push({ type: 'reason', msg })
        }
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          for (const tool of msg.toolCalls) {
            current.internalSteps.push({ type: 'tool', msg, tool })
          }
        }
        if (msg.content || msg.isStreaming) {
          current.finalContent.push({ type: 'content', msg })
        }
      } else if (msg.role === MessageRole.Error) {
        // 错误消息作为 finalContent 展示
        current.finalContent.push({ type: 'content', msg })
      }
    }
  }
  if (current) turns.push(current)
  return turns
}

// ==================== 子组件 ====================

function ToolCallItem({ tool, isMain }: { tool: ToolCall; isMain: boolean }) {
  const StatusIcon = () => {
    if (tool.status === 'success') return <Check size={isMain ? 12 : 10} className="text-green-500" />
    if (tool.status === 'failed') return <XCircle size={isMain ? 12 : 10} className="text-red-500" />
    return <Loader2 size={isMain ? 12 : 10} className="text-blue-500 animate-spin" />
  }

  if (!isMain) {
    // 简化节点
    return (
      <div className="flex items-center space-x-2 text-[11px] text-gray-500 py-0.5 pl-1">
        {tool.toolName === 'runAgent'
          ? <Cpu size={12} className="opacity-60" />
          : <Wrench size={12} className="opacity-60" />
        }
        <span className="font-mono truncate max-w-[220px]">
          {tool.toolName === 'runAgent' ? '后台调度子智能体' : `执行 ${tool.toolName}`}
        </span>
        <StatusIcon />
      </div>
    )
  }

  // 主智能体工具调用，带专属样式
  let parsedArgs: Record<string, string> = {}
  try { parsedArgs = JSON.parse(tool.args) } catch { /* 解析失败保持空对象 */ }

  const statusNode = (
    <div className="flex-shrink-0 flex items-center ml-2">
      <StatusIcon />
    </div>
  )

  switch (tool.toolName) {
    case 'runAgent':
      return (
        <div className="flex items-center justify-between bg-purple-900/20 border border-purple-800/40 rounded-lg px-3 py-2 w-full max-w-[95%] shadow-sm">
          <div className="flex items-center space-x-2 text-xs min-w-0">
            <div className="p-1 bg-purple-500/20 rounded"><Cpu size={12} className="text-purple-400" /></div>
            <span className="text-purple-200/80 truncate">
              调用子智能体: <span className="font-semibold text-purple-200">{parsedArgs.agentName || parsedArgs.agent || 'Unknown'}</span>
            </span>
          </div>
          {statusNode}
        </div>
      )
    case 'loadSkill':
      return (
        <div className="flex items-center justify-between bg-amber-900/10 border border-amber-800/40 rounded-lg px-3 py-2 w-full max-w-[95%] shadow-sm">
          <div className="flex items-center space-x-2 text-xs min-w-0">
            <div className="p-1 bg-amber-500/20 rounded"><BookOpen size={12} className="text-amber-400" /></div>
            <span className="text-amber-200/80 truncate">
              加载核心技能: <span className="font-semibold text-amber-200">{parsedArgs.skillName || parsedArgs.skill || 'Unknown'}</span>
            </span>
          </div>
          {statusNode}
        </div>
      )
    case 'readFile':
      return (
        <div className="flex items-center justify-between bg-blue-900/10 border border-blue-800/40 rounded-lg px-3 py-2 w-full max-w-[95%] shadow-sm">
          <div className="flex items-center space-x-2 text-xs min-w-0">
            <div className="p-1 bg-blue-500/20 rounded"><FileText size={12} className="text-blue-400" /></div>
            <span className="text-blue-200/80 truncate">
              读取文件: <span className="font-mono text-blue-300">{parsedArgs.filepath || parsedArgs.file || 'Unknown'}</span>
            </span>
          </div>
          {statusNode}
        </div>
      )
    case 'writeFile':
      return (
        <div className="flex items-center justify-between bg-emerald-900/10 border border-emerald-800/40 rounded-lg px-3 py-2 w-full max-w-[95%] shadow-sm">
          <div className="flex items-center space-x-2 text-xs min-w-0">
            <div className="p-1 bg-emerald-500/20 rounded"><FileEdit size={12} className="text-emerald-400" /></div>
            <span className="text-emerald-200/80 truncate">
              写入文件: <span className="font-mono text-emerald-300">{parsedArgs.filepath || parsedArgs.file || 'Unknown'}</span>
            </span>
          </div>
          {statusNode}
        </div>
      )
    default:
      return (
        <details className="group border border-gray-800/80 bg-[#161B22]/40 rounded-lg overflow-hidden w-full max-w-[95%]">
          <summary className="flex items-center px-3 py-2 text-xs font-medium text-gray-400 cursor-pointer hover:bg-gray-800/50 hover:text-gray-300 list-none [&::-webkit-details-marker]:hidden select-none">
            <Wrench size={12} className="mr-2 text-yellow-500" />
            <span className="font-mono truncate flex-1">工具执行: {tool.toolName}</span>
            {statusNode}
            <ChevronRight size={12} className="opacity-50 group-open:rotate-90 transition-transform duration-200 ml-2" />
          </summary>
          <div className="px-3 pb-3 pt-1 border-t border-gray-800/50 text-[11px] text-gray-500 font-mono bg-[#0d1117]/30">
            <div className="mb-1"><span className="text-purple-400/80">Args:</span> {tool.args}</div>
            {tool.result && <div><span className="text-green-400/80">Result:</span> {tool.result}</div>}
            {tool.error && <div className="text-red-400/80">Error: {tool.error}</div>}
          </div>
        </details>
      )
  }
}

// ==================== 主组件 ====================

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

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [currentMessages])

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
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  const turns = buildTurns(currentMessages)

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
          {isConnected
            ? <Wifi size={14} className="text-green-500" />
            : <WifiOff size={14} className="text-gray-500" />
          }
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
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        <div className="space-y-8 pb-4">

          {/* 空状态 */}
          {turns.length === 0 && !isLoading && !connectionError && (
            <div className="flex flex-col items-center justify-center h-full pt-20 text-gray-600 space-y-2">
              <TerminalSquare size={32} />
              <p className="text-sm">描述你想构建的功能，开始对话</p>
            </div>
          )}

          {/* Turn 列表 */}
          {turns.map((turn, tIdx) => {
            const mainAgentName = turn.finalContent.length > 0
              ? (turn.finalContent[0].msg.agent || 'AI')
              : (turn.internalSteps.find(s => s.msg.agent && s.type !== 'ask')?.msg.agent || 'AI')

            return (
              <div key={tIdx} className="flex flex-col space-y-6">

                {/* ====== 用户提问层 ====== */}
                {turn.userMsg && (
                  <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0 w-7 h-7 mt-1 rounded bg-[#2D333B] border border-gray-700 flex items-center justify-center z-10 shadow-sm">
                      <User size={14} className="text-gray-300" />
                    </div>
                    <div className="flex-1 bg-[#161B22]/50 border border-gray-800/80 rounded-xl p-3.5 shadow-sm">
                      {/* 附件 */}
                      {turn.userMsg.documents && turn.userMsg.documents.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-3">
                          {turn.userMsg.documents.map((doc, i) => (
                            <div key={i} className="flex items-center space-x-2 bg-[#0d1117] border border-gray-700 rounded-md px-2.5 py-1.5 text-xs cursor-pointer hover:border-gray-500 transition-colors">
                              <FileText size={12} className="text-blue-400" />
                              <div>
                                <p className="text-gray-300 font-medium truncate max-w-[120px]">{doc.name}</p>
                                {doc.size && <p className="text-[9px] text-gray-500">{doc.size}</p>}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="text-[13px] text-gray-200 leading-relaxed whitespace-pre-wrap">
                        {turn.userMsg.content}
                      </div>
                    </div>
                  </div>
                )}

                {/* ====== AI 主容器层 ====== */}
                {(turn.internalSteps.length > 0 || turn.finalContent.length > 0) && (
                  <div className="flex items-start space-x-3 group/agent">
                    {/* 主 AI 头像 */}
                    <div className="flex-shrink-0 w-7 h-7 mt-0.5 rounded bg-gradient-to-br from-blue-500 to-blue-700 shadow shadow-blue-900/30 flex items-center justify-center z-10">
                      <Sparkles size={14} className="text-white" />
                    </div>

                    <div className="flex-1 flex flex-col min-w-0">
                      <div className="text-[13px] font-semibold text-gray-300 mb-3 pt-1">
                        {mainAgentName}
                      </div>

                      {/* 内部时间线 */}
                      <div className="relative pl-5 space-y-3 before:absolute before:inset-y-2 before:left-[5px] before:w-px before:bg-gray-800">

                        {/* 内部步骤 */}
                        {turn.internalSteps.map((step, i) => {
                          const isMainAgent = step.msg.agent === mainAgentName
                          const isSimplified = step.type === 'ask' || !isMainAgent

                          return (
                            <div key={`step-${i}`} className="relative mt-1">
                              <div className={`absolute -left-[17px] top-1.5 ring-4 ring-[#0E1117] rounded-full ${isSimplified ? 'w-1.5 h-1.5 bg-gray-600' : 'w-2 h-2 bg-blue-500/50'}`} />

                              {isSimplified ? (
                                // 简化节点
                                <div className="flex items-center space-x-2 text-[11px] text-gray-500 py-0.5 pl-1">
                                  {step.type === 'ask' && (
                                    <>
                                      <Bot size={12} className="opacity-60" />
                                      <span className="font-mono text-gray-500">{step.msg.fromAgent}</span>
                                      <ArrowRight size={10} className="opacity-40 mx-0.5" />
                                      <span className="font-mono text-gray-400">唤起 {step.msg.toAgent}</span>
                                    </>
                                  )}
                                  {step.type === 'reason' && !isMainAgent && (
                                    <>
                                      <BrainCircuit size={12} className="opacity-60" />
                                      <span className="font-mono">{step.msg.agent} 正在思考分析...</span>
                                    </>
                                  )}
                                  {step.type === 'tool' && step.tool && !isMainAgent && (
                                    <ToolCallItem tool={step.tool} isMain={false} />
                                  )}
                                </div>
                              ) : (
                                // 主智能体步骤
                                <div className="text-xs text-gray-400">
                                  {step.type === 'reason' && (
                                    <details className="group border border-gray-800/80 bg-[#161B22]/40 rounded-lg overflow-hidden w-full max-w-[95%]">
                                      <summary className="flex items-center px-3 py-2 text-xs font-medium text-gray-400 cursor-pointer hover:bg-gray-800/50 hover:text-gray-300 list-none [&::-webkit-details-marker]:hidden select-none">
                                        <BrainCircuit size={12} className="mr-2 text-emerald-500" />
                                        <span className="flex-1">主智能体的思考过程</span>
                                        <ChevronRight size={12} className="ml-2 group-open:rotate-90 transition-transform duration-200" />
                                      </summary>
                                      <div className="px-3 pb-3 pt-1 border-t border-gray-800/50 text-[11px] text-gray-500 leading-relaxed whitespace-pre-wrap font-mono">
                                        {step.msg.reasonContent}
                                      </div>
                                    </details>
                                  )}
                                  {step.type === 'tool' && step.tool && (
                                    <ToolCallItem tool={step.tool} isMain={true} />
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        })}

                        {/* 最终回复 */}
                        {turn.finalContent.map((item, i) => {
                          const isError = item.msg.role === MessageRole.Error
                          return (
                            <div key={`final-${i}`} className="relative mt-2">
                              <div className="absolute -left-[19px] top-2 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-[#0E1117]" />
                              <div className="pl-1.5 pb-2">
                                <div className={`text-[13px] leading-relaxed whitespace-pre-wrap ${isError ? 'text-red-400' : 'text-gray-200'}`}>
                                  {item.msg.content}
                                  {item.msg.isStreaming && (
                                    <span className="inline-block w-1.5 h-3.5 ml-1 bg-gray-400 animate-pulse align-middle" />
                                  )}
                                </div>

                                {/* AI 消息底部操作栏 */}
                                {!isError && (
                                  <div className="flex items-center space-x-4 pt-3 opacity-0 group-hover/agent:opacity-100 transition-opacity">
                                    <span className="text-[10px] text-gray-600 font-mono">{formatTime(item.msg.timestamp)}</span>
                                    <button className="text-[10px] text-gray-500 hover:text-gray-300 flex items-center transition-colors">
                                      <Copy size={10} className="mr-1" /> 复制
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          )
                        })}

                        {/* 最后一个 Turn 且正在加载时，显示思考中占位 */}
                        {tIdx === turns.length - 1 && isLoading && turn.finalContent.length === 0 && turn.internalSteps.length === 0 && (
                          <div className="relative mt-1">
                            <div className="absolute -left-[17px] top-1.5 w-1.5 h-1.5 bg-gray-600 ring-4 ring-[#0E1117] rounded-full" />
                            <div className="flex space-x-1 pl-1 pt-1">
                              <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:0ms]" />
                              <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:150ms]" />
                              <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:300ms]" />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 全局加载占位（无任何步骤时） */}
                {tIdx === turns.length - 1 && isLoading &&
                  turn.internalSteps.length === 0 && turn.finalContent.length === 0 && !turn.userMsg && (
                  <div className="flex items-start space-x-3">
                    <div className="flex-shrink-0 w-7 h-7 rounded bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                      <Loader2 size={14} className="text-white animate-spin" />
                    </div>
                    <div className="flex space-x-1 pt-2">
                      <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:0ms]" />
                      <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:300ms]" />
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          {/* 发送消息后等待第一个响应 */}
          {isLoading && turns.length === 0 && (
            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0 w-7 h-7 rounded bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                <Loader2 size={14} className="text-white animate-spin" />
              </div>
              <div className="flex space-x-1 pt-2">
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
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
          <div className="flex items-center justify-between p-2">
            <button type="button" className="p-2 text-gray-500 hover:text-gray-300 hover:bg-gray-800 rounded-lg transition-colors">
              <Paperclip size={18} />
            </button>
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
