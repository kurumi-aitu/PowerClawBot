import React, { useState, useEffect, useMemo } from 'react';
import { PlugZap, Search, Wrench, Plus, Settings } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { toolsApi } from '@/services';
import type { ITools, IToolsLibrary } from '@xyxandwxx/api-gateway';
import AddMCPDialog from '../modals/AddMCPDialog';
import ManageMCPDialog from '../modals/ManageMCPDialog';

export default function MCPToolsView() {
  const t = useT();
  const [tools, setTools] = useState<ITools[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [addMCPDialogOpen, setAddMCPDialogOpen] = useState(false);
  const [manageMCPDialogOpen, setManageMCPDialogOpen] = useState(false);
  const pageSize = 12;

  useEffect(() => {
    loadTools();
  }, []);

  const loadTools = async () => {
    try {
      setLoading(true);
      const res = await toolsApi.getAll();
      if (res.success && res.data) {
        setTools(res.data);
      }
    } catch (error) {
      console.error('Failed to load tools:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredTools = useMemo(() => {
    if (!searchQuery.trim()) return tools;
    const query = searchQuery.toLowerCase();
    return tools.filter(
      tool =>
        tool.name.toLowerCase().includes(query) ||
        (tool.describe && tool.describe.toLowerCase().includes(query))
    );
  }, [tools, searchQuery]);

  const paginatedTools = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTools.slice(start, start + pageSize);
  }, [filteredTools, currentPage]);

  const totalPages = Math.ceil(filteredTools.length / pageSize);

  const toggleToolEnabled = async (name: string, enabled: boolean) => {
    try {
      const res = await toolsApi.disable(name, !enabled);
      if (res.success) {
        await loadTools();
      }
    } catch (error) {
      console.error('Failed to toggle tool:', error);
    }
  };

  const getToolIconColor = (library: IToolsLibrary) => {
    // 根据工具库类型返回图标颜色
    if (library.toolsLibraryType === 'system') {
      // 系统工具 - 绿色
      return {
        bg: 'bg-green-500/10',
        icon: 'text-green-400'
      };
    }
    // MCP工具 - 橙色
    return {
      bg: 'bg-orange-500/10',
      icon: 'text-orange-400'
    };
  };

  const getLibraryTooltip = (library: IToolsLibrary) => {
    // 返回工具库的提示信息
    if (library.toolsLibraryType === 'system') {
      return `系统工具库: ${library.name}`;
    }
    return `MCP工具库: ${library.name || '未知'}`;
  };

  const handleMCPSuccess = async () => {
    await loadTools();
  };

  if (loading) {
    return (
      <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
        <div className="text-zinc-500 dark:text-zinc-500 text-center py-10">{t('common.loading')}</div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
          <PlugZap className="w-6 h-6 text-indigo-400" /> {t('tools.title')}
        </h2>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setAddMCPDialogOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            添加MCP服务
          </button>
          <button
            onClick={() => setManageMCPDialogOpen(true)}
            className="px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-sm rounded-lg flex items-center gap-2 transition-colors"
          >
            <Settings className="w-4 h-4" />
            管理MCP服务
          </button>
          <div className="relative w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder={t('tools.searchPlaceholder')}
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-zinc-200 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg pl-10 pr-4 py-2 text-sm text-zinc-800 dark:text-zinc-100 placeholder-zinc-500 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Tools Grid */}
      {paginatedTools.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {paginatedTools.map(tool => (
              <div
                key={tool.name}
                className={`bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg p-5 hover:border-green-500/50 transition-all relative ${
                  tool.isEnabled === false ? 'opacity-50' : ''
                }`}
              >
                {/* 右上角类型标签 */}
                {tool.toolLibrary && (
                  <div className="absolute top-3 right-3">
                    <span
                      className={`text-xs px-2 py-1 rounded ${
                        tool.toolLibrary.toolsLibraryType === 'system'
                          ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                          : 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400'
                      }`}
                      title={getLibraryTooltip(tool.toolLibrary)}
                    >
                      {tool.toolLibrary.toolsLibraryType === 'system' ? 'SYSTEM' : 'MCP'}
                    </span>
                  </div>
                )}

                <div className="flex items-start justify-between mb-3 pr-16">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {tool.toolLibrary && (
                      <div
                        className={`flex-shrink-0 w-10 h-10 ${getToolIconColor(tool.toolLibrary).bg} rounded-lg flex items-center justify-center`}
                        title={getLibraryTooltip(tool.toolLibrary)}
                      >
                        <Wrench className={`w-5 h-5 ${getToolIconColor(tool.toolLibrary).icon}`} />
                      </div>
                    )}
                    {!tool.toolLibrary && (
                      <div className="flex-shrink-0 w-10 h-10 bg-gray-500/10 rounded-lg flex items-center justify-center">
                        <Wrench className="w-5 h-5 text-gray-400" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h4
                        className={`text-base font-semibold text-zinc-800 dark:text-zinc-100 truncate ${
                          tool.isEnabled === false ? 'line-through' : ''
                        }`}
                      >
                        {tool.name}
                      </h4>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 ml-3">
                    <input
                      type="checkbox"
                      checked={tool.isEnabled !== false}
                      onChange={e => toggleToolEnabled(tool.name, e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-green-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                  </label>
                </div>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2">{tool.describe}</p>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                &lt;
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`px-3 py-1 rounded text-sm transition-colors ${
                    currentPage === page
                      ? 'bg-green-500 text-white'
                      : 'bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700'
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                &gt;
              </button>
              <span className="text-sm text-zinc-500 dark:text-zinc-500 ml-2">
                {t('common.all')} {filteredTools.length}
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-20">
          <div className="text-zinc-500 dark:text-zinc-500 text-lg">{t('tools.noData')}</div>
        </div>
      )}

      {/* Dialogs */}
      <AddMCPDialog
        isOpen={addMCPDialogOpen}
        onClose={() => setAddMCPDialogOpen(false)}
        onSuccess={handleMCPSuccess}
      />
      <ManageMCPDialog
        isOpen={manageMCPDialogOpen}
        onClose={() => setManageMCPDialogOpen(false)}
        onSuccess={handleMCPSuccess}
      />
    </div>
  );
}
