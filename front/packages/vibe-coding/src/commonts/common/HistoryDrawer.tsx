import { Clock, GitCommit, History, X } from 'lucide-react'
import type { Version } from '@/types'

interface Props {
  isOpen: boolean
  versions: Version[]
  onClose: () => void
  onRestore: (id: string) => void
}

/** 右侧滑出的版本历史抽屉（不挤压主内容区，绝对定位覆盖） */
export default function HistoryDrawer({ isOpen, versions, onClose, onRestore }: Props) {
  return (
    <>
      {/* 点击遮罩关闭抽屉 */}
      {isOpen && (
        <div
          className="absolute inset-0 bg-black/20 z-20 transition-opacity"
          onClick={onClose}
        />
      )}

      {/* 抽屉面板 */}
      <div className={`absolute top-0 right-0 w-80 h-full bg-[#161B22] border-l border-gray-800 flex flex-col shadow-[-20px_0_50px_rgba(0,0,0,0.5)] z-30 transform transition-transform duration-300 ease-in-out ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      }`}>
        {/* 面板头部 */}
        <div className="p-4 border-b border-gray-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2">
            <History size={18} className="text-gray-400" />
            <h3 className="font-semibold text-gray-200">版本历史</h3>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-300 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Timeline 列表 */}
        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
          <div className="relative border-l-2 border-gray-700 ml-3 space-y-6 pb-4">
            {versions.map((item) => (
              <div key={item.id} className="relative pl-6 group cursor-pointer">
                {/* Timeline 圆点 */}
                <div className={`absolute -left-[9px] top-1 w-4 h-4 rounded-full border-4 border-[#161B22] transition-colors ${
                  item.active ? 'bg-blue-500' : 'bg-gray-600 group-hover:bg-gray-400'
                }`} />

                {/* 版本卡片 */}
                <div className={`p-3 rounded-lg border transition-all ${
                  item.active
                    ? 'bg-blue-900/20 border-blue-800/50'
                    : 'bg-[#0d1117] border-gray-800 group-hover:border-gray-600'
                }`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-sm font-medium ${item.active ? 'text-blue-400' : 'text-gray-300'}`}>
                      {item.name}
                    </span>
                    {item.active && (
                      <span className="text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded">Current</span>
                    )}
                  </div>

                  <p className="text-xs text-gray-500 mb-2 line-clamp-2 leading-relaxed">
                    {item.desc || '没有提供版本描述'}
                  </p>

                  <div className="flex items-center text-[10px] text-gray-600 space-x-3">
                    <span className="flex items-center"><Clock size={10} className="mr-1" /> {item.time}</span>
                    <span className="flex items-center"><GitCommit size={10} className="mr-1" /> {item.id}</span>
                  </div>

                  {/* 非当前版本：悬停显示恢复按钮 */}
                  {!item.active && (
                    <div className="mt-2 pt-2 border-t border-gray-800 hidden group-hover:flex">
                      <button
                        onClick={() => onRestore(item.id)}
                        className="text-xs text-blue-400 hover:text-blue-300 flex-1 text-center py-1 bg-blue-900/10 rounded transition-colors"
                      >
                        恢复此版本
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
