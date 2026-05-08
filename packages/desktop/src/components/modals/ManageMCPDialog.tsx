import React, { useState, useEffect } from 'react';
import { X, Edit2, Trash2, RefreshCw } from 'lucide-react';
import { mcpsApi, type McpService } from '@/services';
import AddMCPDialog from './AddMCPDialog';
import { useToast } from '@/components/common/Toast/useToast';

interface ManageMCPDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ManageMCPDialog({ isOpen, onClose, onSuccess }: ManageMCPDialogProps) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [services, setServices] = useState<McpService[]>([]);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingService, setEditingService] = useState<{ name: string; config: any } | undefined>();
  const [reloadingMap, setReloadingMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen) {
      loadServices();
    }
  }, [isOpen]);

  const loadServices = async () => {
    setLoading(true);
    try {
      const res = await mcpsApi.getAll();
      if (res.success && res.data) {
        setServices(res.data);
      }
    } catch (error) {
      console.error('Failed to load MCP services:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (service: McpService) => {
    setEditingService({
      name: service.name,
      config: service.config
    });
    setEditDialogOpen(true);
  };

  const handleReload = async (service: McpService) => {
    setReloadingMap({ ...reloadingMap, [service.name]: true });
    try {
      const res = await mcpsApi.reload(service.name);
      if (res.success) {
        toast.success('重新连接成功');
        await loadServices();
        onSuccess();
      } else {
        toast.error(res.error || '重新连接失败');
      }
    } catch (error) {
      toast.error('重新连接失败');
    } finally {
      setReloadingMap({ ...reloadingMap, [service.name]: false });
    }
  };

  const handleDelete = async (service: McpService) => {
    if (!window.confirm(`确定要删除MCP服务"${service.name}"吗？此操作不可恢复。`)) {
      return;
    }

    try {
      const res = await mcpsApi.delete(service.name);
      if (res.success) {
        toast.success('删除成功');
        await loadServices();
        onSuccess();
      } else {
        toast.error(res.error || '删除失败');
      }
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const handleEditSuccess = async () => {
    await loadServices();
    onSuccess();
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-xl w-[1000px] max-h-[90vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
              管理MCP服务
            </h2>
            <button
              onClick={onClose}
              className="text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {loading ? (
              <div className="text-center py-10 text-zinc-500">加载中...</div>
            ) : services.length === 0 ? (
              <div className="text-center py-20">
                <p className="text-zinc-500 dark:text-zinc-400">暂无MCP服务</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-zinc-50 dark:bg-zinc-800">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        服务名称
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        描述
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        传输类型
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        连接状态
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        错误信息
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-zinc-700 dark:text-zinc-300">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {services.map((service) => (
                      <tr key={service.name} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                        <td className="px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100 font-medium">
                          {service.name}
                        </td>
                        <td className="px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400">
                          {service.config.describe || '-'}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300">
                            {service.config.transportType}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <span
                            className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
                              service.status.connected
                                ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                                : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
                            }`}
                          >
                            {service.status.connected ? '已连接' : '连接失败'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-red-600 dark:text-red-400 max-w-xs truncate">
                          {service.status.error || '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleEdit(service)}
                              className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors"
                              title="编辑"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            {!service.status.connected && (
                              <button
                                onClick={() => handleReload(service)}
                                disabled={reloadingMap[service.name]}
                                className="p-1.5 text-yellow-600 dark:text-yellow-400 hover:text-yellow-800 dark:hover:text-yellow-200 hover:bg-yellow-100 dark:hover:bg-yellow-900/30 rounded transition-colors disabled:opacity-50"
                                title="重试连接"
                              >
                                <RefreshCw className={`w-4 h-4 ${reloadingMap[service.name] ? 'animate-spin' : ''}`} />
                              </button>
                            )}
                            <button
                              onClick={() => handleDelete(service)}
                              className="p-1.5 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/30 rounded transition-colors"
                              title="删除"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Dialog */}
      <AddMCPDialog
        isOpen={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        onSuccess={handleEditSuccess}
        editService={editingService}
      />
    </>
  );
}
