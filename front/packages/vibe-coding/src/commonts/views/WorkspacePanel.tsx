import { useState } from 'react'
import {
  Code2,
  ExternalLink,
  History,
  Maximize2,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Save,
  Smartphone
} from 'lucide-react'
import type { Version } from '@/types'
import CodeEditor from '@/commonts/common/CodeEditor'
import HistoryDrawer from '@/commonts/common/HistoryDrawer'
import SaveSnapshotModal from '@/commonts/common/SaveSnapshotModal'
import { MOCK_CODE } from '@/assist/mockData'

interface Props {
  isSidebarOpen: boolean
  onToggleSidebar: () => void
  versions: Version[]
  onSaveVersion: (name: string, desc: string) => void
  onRestoreVersion: (id: string) => void
}

/** 右侧预览 & 代码工作区面板 */
export default function WorkspacePanel({
  isSidebarOpen,
  onToggleSidebar,
  versions,
  onSaveVersion,
  onRestoreVersion
}: Props) {
  const [activeTab, setActiveTab] = useState<'preview' | 'code'>('preview')
  const [deviceView, setDeviceView] = useState<'desktop' | 'mobile'>('desktop')
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false)

  // 预览 URL，从环境变量读取
  const previewUrl = import.meta.env.VITE_PREVIEW_URL || ''

  // 当前激活版本的代码
  const currentCode = versions.find(v => v.active)?.code ?? MOCK_CODE

  const handleSave = (name: string, desc: string) => {
    onSaveVersion(name, desc)
    setIsSaveModalOpen(false)
    // 保存后自动打开历史面板
    setIsHistoryOpen(true)
  }

  const handleRestore = (id: string) => {
    onRestoreVersion(id)
    setIsHistoryOpen(false)
  }

  const handleOpenInNewWindow = () => {
    const previewUrl = import.meta.env.VITE_PREVIEW_URL ?? '#'
    window.open(previewUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#0d1117] relative">
      {/* 右侧顶部工具栏 */}
      <header className="flex items-center justify-between px-4 h-14 border-b border-gray-800 bg-[#161B22] z-10 flex-shrink-0">
        {/* 左区：折叠按钮 + Tab 切换 */}
        <div className="flex items-center">
          <button
            onClick={onToggleSidebar}
            className="p-1.5 mr-3 text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded-md transition-colors"
            title={isSidebarOpen ? '收起聊天栏（全屏）' : '展开聊天栏'}
          >
            {isSidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </button>

          {/* Preview / Code Tabs */}
          <div className="flex space-x-1 bg-[#0d1117] p-1 rounded-lg border border-gray-800">
            <button
              onClick={() => setActiveTab('preview')}
              className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'preview'
                  ? 'bg-gray-800 text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
              }`}
            >
              <Play size={16} />
              <span>预览</span>
            </button>
            <button
              onClick={() => setActiveTab('code')}
              className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'code'
                  ? 'bg-gray-800 text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
              }`}
            >
              <Code2 size={16} />
              <span>代码</span>
            </button>
          </div>
        </div>

        {/* 右区：功能按钮 */}
        <div className="flex items-center space-x-1">
          {/* Preview 模式下的设备视图切换 */}
          {activeTab === 'preview' && (
            <div className="flex items-center space-x-1 mr-2 border-r border-gray-700 pr-2">
              <button
                onClick={() => setDeviceView('desktop')}
                className={`p-1.5 rounded-md transition-colors ${
                  deviceView === 'desktop' ? 'text-blue-400 bg-blue-900/30' : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
                }`}
                title="桌面视图"
              >
                <Monitor size={18} />
              </button>
              <button
                onClick={() => setDeviceView('mobile')}
                className={`p-1.5 rounded-md transition-colors ${
                  deviceView === 'mobile' ? 'text-blue-400 bg-blue-900/30' : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
                }`}
                title="移动端视图"
              >
                <Smartphone size={18} />
              </button>
            </div>
          )}

          {/* 版本控制按钮组 */}
          <div className="flex items-center space-x-1 mr-2 border-r border-gray-700 pr-2">
            <button
              onClick={() => setIsSaveModalOpen(true)}
              className="flex items-center space-x-1 px-2 py-1.5 text-blue-400 hover:bg-blue-900/30 rounded-md transition-colors text-sm font-medium"
              title="保存当前快照"
            >
              <Save size={16} />
              <span className="hidden lg:inline">保存快照</span>
            </button>
            <button
              onClick={() => setIsHistoryOpen(!isHistoryOpen)}
              className={`flex items-center space-x-1 px-2 py-1.5 rounded-md transition-colors text-sm font-medium ${
                isHistoryOpen ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
              }`}
              title="查看历史版本"
            >
              <History size={16} />
              <span className="hidden lg:inline">历史</span>
            </button>
          </div>

          {/* 在新标签页打开 */}
          <button
            onClick={handleOpenInNewWindow}
            className="p-1.5 text-gray-500 hover:text-gray-300 hover:bg-gray-800 rounded-md transition-colors mr-1"
            title="在新浏览器标签页中打开"
          >
            <ExternalLink size={18} />
          </button>

          <button
            className="p-1.5 text-gray-500 hover:text-gray-300 hover:bg-gray-800 rounded-md transition-colors"
            title="全屏"
          >
            <Maximize2 size={18} />
          </button>
        </div>
      </header>

      {/* 内容区（相对定位，用于历史抽屉的绝对定位） */}
      <div className="flex-1 overflow-hidden relative flex">
        {/* 主工作区 */}
        <div className="flex-1 h-full overflow-hidden">
          {/* 预览模式 */}
          {activeTab === 'preview' && (
            <div className="w-full h-full bg-[#0E1117] flex items-stretch p-2 overflow-y-auto">
              <div className={`bg-white text-gray-900 rounded-xl shadow-2xl overflow-hidden transition-all duration-300 ${
                deviceView === 'mobile' ? 'w-[375px] h-[812px] mx-auto my-auto' : 'w-full h-full'
              }`}>
                {/* 桌面视图：模拟浏览器地址栏 */}
                {deviceView === 'desktop' && (
                  <div className="h-10 bg-gray-100 border-b flex items-center px-4 space-x-2 flex-shrink-0">
                    <div className="flex space-x-1.5">
                      <div className="w-3 h-3 rounded-full bg-red-400" />
                      <div className="w-3 h-3 rounded-full bg-yellow-400" />
                      <div className="w-3 h-3 rounded-full bg-green-400" />
                    </div>
                    <div className="flex-1 flex justify-center">
                      <div className="bg-white text-gray-500 text-xs px-24 py-1 rounded-md border shadow-sm">
                        localhost:5174
                      </div>
                    </div>
                  </div>
                )}
                <div className="w-full h-full overflow-hidden">
                  {previewUrl ? (
                    <iframe
                      src={previewUrl}
                      className="w-full h-full border-0"
                      title="预览"
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-500 text-sm">
                      请配置 VITE_PREVIEW_URL 环境变量
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 代码模式 */}
          {activeTab === 'code' && (
            <div className="w-full h-full">
              <CodeEditor code={currentCode} />
            </div>
          )}
        </div>

        {/* 版本历史抽屉（覆盖在内容区之上） */}
        <HistoryDrawer
          isOpen={isHistoryOpen}
          versions={versions}
          onClose={() => setIsHistoryOpen(false)}
          onRestore={handleRestore}
        />
      </div>

      {/* 保存快照 Modal */}
      <SaveSnapshotModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  )
}
