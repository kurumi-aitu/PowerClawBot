import { useState } from 'react'
import { Check, ChevronRight, Code2, Copy, FileCode, Folder, GitBranch, LayoutTemplate, RefreshCw, Search, Settings } from 'lucide-react'
import Editor from '@monaco-editor/react'

interface Props {
  code: string
  fileName?: string
}

/** VS Code 风格代码编辑区 */
export default function CodeEditor({ code, fileName = 'TodoApp.jsx' }: Props) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="w-full h-full bg-[#1e1e1e] flex flex-col font-sans overflow-hidden">
      <div className="flex flex-1 overflow-hidden">
        {/* 活动栏 (Activity Bar) */}
        <div className="w-12 bg-[#333333] flex flex-col items-center py-3 space-y-5 text-[#858585] flex-shrink-0">
          <FileCode size={24} strokeWidth={1.5} className="text-white" />
          <Search size={24} strokeWidth={1.5} className="hover:text-white cursor-pointer transition-colors" />
          <GitBranch size={24} strokeWidth={1.5} className="hover:text-white cursor-pointer transition-colors" />
          <LayoutTemplate size={24} strokeWidth={1.5} className="hover:text-white cursor-pointer transition-colors" />
          <div className="flex-1" />
          <Settings size={24} strokeWidth={1.5} className="hover:text-white cursor-pointer transition-colors" />
        </div>

        {/* 资源管理器侧边栏 */}
        <div className="w-52 bg-[#252526] border-r border-[#1e1e1e] flex flex-col hidden md:flex flex-shrink-0">
          <div className="px-4 py-3 text-[11px] font-semibold text-[#cccccc] uppercase tracking-wider">
            Explorer
          </div>
          <div className="flex items-center px-1 py-1 cursor-pointer hover:bg-[#2a2d2e] text-[#cccccc]">
            <ChevronRight size={16} />
            <Folder size={14} className="mx-1 text-blue-400" />
            <span className="text-sm ml-1 font-medium">src</span>
          </div>
          <div className="flex items-center px-1 py-1 cursor-pointer bg-[#37373d] text-white">
            <span className="w-5" />
            <FileCode size={14} className="mx-1 text-[#519aba]" />
            <span className="text-sm ml-1 text-blue-300">{fileName}</span>
          </div>
        </div>

        {/* 编辑器主区域 */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#1e1e1e]">
          {/* 编辑器 Tab 栏 */}
          <div className="flex h-9 bg-[#2d2d2d] overflow-x-auto flex-shrink-0">
            <div className="flex items-center px-3 bg-[#1e1e1e] border-t border-[#007acc] text-[#cccccc] min-w-[140px] cursor-pointer">
              <FileCode size={14} className="mr-2 text-[#519aba]" />
              <span className="text-[13px] text-white">{fileName}</span>
            </div>
            <div className="ml-auto flex items-center pr-3">
              <button
                onClick={handleCopy}
                className="flex items-center space-x-1.5 px-2 py-1 hover:bg-[#333333] rounded text-[#cccccc] text-xs transition-colors"
              >
                {copied
                  ? <><Check size={14} className="text-[#89d185]" /><span className="text-[#89d185]">已复制</span></>
                  : <><Copy size={14} /><span>复制</span></>
                }
              </button>
            </div>
          </div>

          {/* 面包屑导航 */}
          <div className="flex items-center px-4 h-[22px] text-[12px] text-[#969696] bg-[#1e1e1e] flex-shrink-0">
            <span className="hover:text-[#cccccc] cursor-pointer">src</span>
            <ChevronRight size={14} className="mx-0.5 opacity-70" />
            <FileCode size={12} className="mx-1 text-[#519aba]" />
            <span className="hover:text-[#cccccc] cursor-pointer">{fileName}</span>
          </div>

          {/* Monaco 编辑器 */}
          <div className="flex-1 overflow-hidden">
            <Editor
              height="100%"
              defaultLanguage="javascript"
              value={code}
              theme="vs-dark"
              options={{
                readOnly: false,
                minimap: { enabled: true },
                fontSize: 13,
                lineHeight: 22,
                fontFamily: "'Cascadia Code', 'Fira Code', 'Consolas', monospace",
                scrollBeyondLastLine: false,
                wordWrap: 'on',
                tabSize: 2,
                automaticLayout: true
              }}
            />
          </div>
        </div>
      </div>

      {/* 状态栏 */}
      <div className="h-6 bg-[#007acc] flex items-center justify-between px-3 text-white text-[11px] select-none flex-shrink-0">
        <div className="flex items-center space-x-4">
          <span className="flex items-center hover:bg-white/20 px-1 py-0.5 rounded cursor-pointer transition-colors">
            <GitBranch size={12} className="mr-1" /> main*
          </span>
          <span className="flex items-center hover:bg-white/20 px-1 py-0.5 rounded cursor-pointer transition-colors">
            <RefreshCw size={12} className="mr-1" /> 0 <span className="ml-1 opacity-80">⚠ 0</span>
          </span>
        </div>
        <div className="flex items-center space-x-4">
          <span className="hover:bg-white/20 px-1 py-0.5 rounded cursor-pointer transition-colors hidden sm:inline">UTF-8</span>
          <span className="flex items-center hover:bg-white/20 px-1 py-0.5 rounded cursor-pointer transition-colors">
            <Code2 size={12} className="mr-1" /> JavaScript React
          </span>
        </div>
      </div>
    </div>
  )
}
