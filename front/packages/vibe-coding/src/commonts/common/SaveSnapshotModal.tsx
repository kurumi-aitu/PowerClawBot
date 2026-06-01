import { useState } from 'react'
import { Save, X } from 'lucide-react'

interface Props {
  isOpen: boolean
  onClose: () => void
  onSave: (name: string, desc: string) => void
}

/** 保存版本快照的 Modal 弹窗 */
export default function SaveSnapshotModal({ isOpen, onClose, onSave }: Props) {
  const [versionName, setVersionName] = useState('')
  const [versionDesc, setVersionDesc] = useState('')

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!versionName.trim()) return
    onSave(versionName, versionDesc)
    setVersionName('')
    setVersionDesc('')
  }

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-[#161B22] border border-gray-700 rounded-xl w-[400px] shadow-2xl flex flex-col overflow-hidden">
        {/* Modal 头部 */}
        <div className="px-5 py-4 border-b border-gray-800 flex items-center justify-between bg-[#0d1117]">
          <div className="flex items-center space-x-2 text-gray-200">
            <Save size={18} className="text-blue-500" />
            <h2 className="font-semibold">保存当前版本快照</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-300 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* 表单 */}
        <form onSubmit={handleSubmit} className="p-5 flex flex-col space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-400">
              版本名称 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              autoFocus
              required
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="例如：v1.2 - 新增动画效果"
              className="w-full bg-[#0d1117] border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-400">版本描述（可选）</label>
            <textarea
              value={versionDesc}
              onChange={(e) => setVersionDesc(e.target.value)}
              placeholder="简要描述此版本修改了哪些内容..."
              rows={3}
              className="w-full bg-[#0d1117] border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all resize-none"
            />
          </div>

          <div className="flex items-center justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-gray-200 hover:bg-gray-800 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!versionName.trim()}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              保存快照
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
