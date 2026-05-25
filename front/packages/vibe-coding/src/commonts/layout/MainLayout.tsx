import { useState } from 'react'
import ChatPanel from '@/commonts/views/ChatPanel'
import WorkspacePanel from '@/commonts/views/WorkspacePanel'
import type { Message, Version } from '@/types'
import { INITIAL_MESSAGES, INITIAL_VERSIONS, MOCK_CODE } from '@/assist/mockData'

/** 整体左右两栏布局 */
export default function MainLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES)
  const [versions, setVersions] = useState<Version[]>(INITIAL_VERSIONS)

  const handleSendMessage = (content: string) => {
    const newMsg: Message = {
      id: Date.now(),
      role: 'user',
      content,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
    setMessages(prev => [...prev, newMsg])
  }

  const handleSaveVersion = (name: string, desc: string) => {
    const newVersion: Version = {
      id: `v${versions.length + 1}`,
      name,
      desc,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      active: true,
      code: versions.find(v => v.active)?.code ?? MOCK_CODE
    }
    // 将新版本置为 active，旧版本 active 设为 false
    setVersions([newVersion, ...versions.map(v => ({ ...v, active: false }))])
  }

  const handleRestoreVersion = (id: string) => {
    setVersions(prev => prev.map(v => ({ ...v, active: v.id === id })))
  }

  return (
    <div className="flex h-screen w-full bg-[#0E1117] text-gray-300 font-sans overflow-hidden">
      {/* 左侧聊天面板（支持折叠） */}
      <div
        className={`h-full border-r border-gray-800 bg-[#0E1117] flex-shrink-0 transition-all duration-300 ease-in-out overflow-hidden ${
          isSidebarOpen ? 'w-[400px] lg:w-[450px]' : 'w-0 border-r-0'
        }`}
      >
        {/* 宽度固定防止折叠时内容压缩变形 */}
        <div className="w-[400px] lg:w-[450px] h-full">
          <ChatPanel
            messages={messages}
            onSendMessage={handleSendMessage}
          />
        </div>
      </div>

      {/* 右侧工作区面板 */}
      <WorkspacePanel
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(prev => !prev)}
        versions={versions}
        onSaveVersion={handleSaveVersion}
        onRestoreVersion={handleRestoreVersion}
      />
    </div>
  )
}
