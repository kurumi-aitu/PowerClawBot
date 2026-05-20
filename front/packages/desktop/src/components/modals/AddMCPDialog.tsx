import React, { useState, useEffect } from 'react';
import { X, Plus } from 'lucide-react';
import { mcpsApi } from '@/services';
import type { MCPClientConfig } from '@xyxandwxx/api-gateway';
import Editor from 'react-simple-code-editor';
import { highlight, languages } from 'prismjs';
import 'prismjs/components/prism-json';
import 'prismjs/themes/prism-tomorrow.css';
import { useToast } from '@/components/common/Toast/useToast';

interface AddMCPDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editService?: {
    name: string;
    config: MCPClientConfig;
  };
}

// JSON 编辑器组件
function JsonEditor({ value, onChange, placeholder, rows = 3 }: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <div className="border border-zinc-300 dark:border-zinc-700 rounded-lg overflow-hidden bg-[#2d2d2d]">
      <Editor
        value={value}
        onValueChange={onChange}
        highlight={(code) => highlight(code, languages.json, 'json')}
        padding={12}
        placeholder={placeholder}
        style={{
          fontFamily: '"Fira Code", "Fira Mono", Consolas, Menlo, Monaco, "Courier New", monospace',
          fontSize: 13,
          minHeight: `${rows * 24}px`,
          backgroundColor: '#2d2d2d',
          color: '#ccc',
        }}
        textareaClassName="focus:outline-none"
      />
    </div>
  );
}

export default function AddMCPDialog({ isOpen, onClose, onSuccess, editService }: AddMCPDialogProps) {
  const isEditMode = !!editService;
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'simple' | 'detailed'>('detailed');
  const [jsonInput, setJsonInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState<MCPClientConfig>({
    name: '',
    describe: '',
    transportType: 'http' as any,
    dependency: undefined,
    version: undefined,
    command: undefined,
    args: undefined,
    url: undefined,
    headers: undefined,
    timeout: 10000,
    shell: false,
    env: undefined
  });

  const [argsInput, setArgsInput] = useState('');
  const [headersInput, setHeadersInput] = useState('');
  const [envInput, setEnvInput] = useState('');

  useEffect(() => {
    if (editService) {
      setFormData({ ...editService.config });
      if (editService.config.args) {
        setArgsInput(JSON.stringify(editService.config.args, null, 2));
      }
      if (editService.config.headers) {
        setHeadersInput(JSON.stringify(editService.config.headers, null, 2));
      }
      if (editService.config.env) {
        setEnvInput(JSON.stringify(editService.config.env, null, 2));
      }
    } else {
      // Reset form
      setFormData({
        name: '',
        describe: '',
        transportType: 'http' as any,
        dependency: undefined,
        version: undefined,
        command: undefined,
        args: undefined,
        url: undefined,
        headers: undefined,
        timeout: 10000,
        shell: false,
        env: undefined
      });
      setArgsInput('');
      setHeadersInput('');
      setEnvInput('');
      setJsonInput('');
    }
  }, [editService, isOpen]);

  const parseJsonConfig = () => {
    try {
      const parsed = JSON.parse(jsonInput);
      const firstKey = Object.keys(parsed)[0];
      if (!firstKey) {
        toast.warning('JSON配置为空');
        return;
      }

      const config = parsed[firstKey];
      const typeMapping: Record<string, string> = {
        'streamable_http': 'streamable_http',
        'http': 'http',
        'sse': 'sse',
        'websocket': 'websocket',
        'stdio': 'stdio'
      };

      setFormData({
        ...formData,
        name: firstKey,
        describe: config.describe || '',
        transportType: typeMapping[config.type] || config.transportType || 'http',
        url: config.url,
        command: config.command,
        timeout: config.timeout || 10000,
        shell: config.shell || false,
        dependency: config.dependency,
        version: config.version
      });

      if (config.args) setArgsInput(JSON.stringify(config.args, null, 2));
      if (config.headers) setHeadersInput(JSON.stringify(config.headers, null, 2));
      if (config.env) setEnvInput(JSON.stringify(config.env, null, 2));

      setActiveTab('detailed');
      toast.success('JSON配置解析成功');
    } catch (error) {
      toast.error('JSON格式错误，请检查');
    }
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.transportType) {
      toast.warning('请填写必填字段：服务名称、传输类型');
      return;
    }

    if (formData.transportType === 'stdio' && !formData.command) {
      toast.warning('STDIO类型需要填写命令');
      return;
    }

    if (['http', 'streamable_http', 'sse', 'websocket'].includes(formData.transportType) && !formData.url) {
      toast.warning('HTTP/Streamable HTTP/SSE/WebSocket类型需要填写URL');
      return;
    }

    setSubmitting(true);

    try {
      let args: string[] | undefined;
      let headers: Record<string, string> | undefined;
      let env: Record<string, string> | undefined;

      if (argsInput.trim()) {
        try {
          const parsed = JSON.parse(argsInput);
          args = Array.isArray(parsed) ? parsed : argsInput.split('\n').filter(Boolean);
        } catch {
          args = argsInput.split('\n').filter(Boolean);
        }
      }

      if (headersInput.trim()) {
        headers = JSON.parse(headersInput);
      }

      if (envInput.trim()) {
        env = JSON.parse(envInput);
      }

      const config: MCPClientConfig = {
        ...formData,
        args,
        headers,
        env
      };

      // 清理不需要的字段
      if (config.transportType === 'stdio') {
        delete config.url;
        delete config.headers;
        delete config.timeout;
      } else {
        delete config.command;
        delete config.args;
        delete config.shell;
      }

      if (!config.dependency) {
        delete config.dependency;
        delete config.version;
      }

      if (isEditMode) {
        const res = await mcpsApi.update(formData.name, config);
        if (res.success) {
          if (res.warning) {
            toast.warning(res.warning);
          } else {
            toast.success('更新成功');
          }
          onSuccess();
          onClose();
        } else {
          toast.error(res.error || '更新失败');
        }
      } else {
        const res = await mcpsApi.create(formData.name, config);
        if (res.success) {
          if (res.warning) {
            toast.warning(res.warning);
          } else {
            toast.success(res.message || '添加成功');
          }
          onSuccess();
          onClose();
        } else {
          toast.error(res.error || '添加失败');
        }
      }
    } catch (error: any) {
      toast.error(error.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-xl w-[900px] max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            {isEditMode ? '编辑MCP服务' : '添加MCP服务'}
          </h2>
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex gap-4">
            <button
              onClick={() => setActiveTab('simple')}
              className={`px-4 py-2 font-medium transition-colors ${
                activeTab === 'simple'
                  ? 'text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600 dark:border-indigo-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              简化配置
            </button>
            <button
              onClick={() => setActiveTab('detailed')}
              className={`px-4 py-2 font-medium transition-colors ${
                activeTab === 'detailed'
                  ? 'text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600 dark:border-indigo-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              详细配置
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'simple' ? (
            <div>
              <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg text-sm text-blue-800 dark:text-blue-200">
                粘贴JSON配置，支持格式如: {`{"服务名": {"type": "http", "url": "..."}}`}
              </div>
              <JsonEditor
                value={jsonInput}
                onChange={setJsonInput}
                placeholder='{"Tongyi-Wanzhixiang": {"type": "streamable_http", "url": "https://..."}}'
                rows={12}
              />
              <button
                onClick={parseJsonConfig}
                className="mt-3 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
              >
                解析并填充到详细配置
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 服务名称 */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  服务名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  disabled={isEditMode}
                  placeholder="输入MCP服务名称"
                  className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* 服务描述 */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  服务描述
                </label>
                <input
                  type="text"
                  value={formData.describe}
                  onChange={(e) => setFormData({ ...formData, describe: e.target.value })}
                  placeholder="输入服务描述（可选）"
                  className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* 传输类型 */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  传输类型 <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.transportType}
                  onChange={(e) => setFormData({ ...formData, transportType: e.target.value as any })}
                  className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="stdio">STDIO</option>
                  <option value="http">HTTP</option>
                  <option value="streamable_http">Streamable HTTP</option>
                  <option value="sse">SSE</option>
                  <option value="websocket">WebSocket</option>
                </select>
              </div>

              {/* 依赖环境 */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  依赖环境
                </label>
                <select
                  value={formData.dependency || ''}
                  onChange={(e) => setFormData({ ...formData, dependency: e.target.value as any || undefined })}
                  className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">无</option>
                  <option value="python">Python</option>
                  <option value="node">Node.js</option>
                </select>
              </div>

              {/* 版本 */}
              {formData.dependency && (
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    版本
                  </label>
                  <input
                    type="text"
                    value={formData.version || ''}
                    onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                    placeholder="输入版本号（可选）"
                    className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              {/* STDIO 特有字段 */}
              {formData.transportType === 'stdio' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      命令 <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.command || ''}
                      onChange={(e) => setFormData({ ...formData, command: e.target.value })}
                      placeholder="例如: node 或 python"
                      className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      命令参数
                    </label>
                    <JsonEditor
                      value={argsInput}
                      onChange={setArgsInput}
                      placeholder='["arg1", "arg2"]'
                      rows={3}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.shell || false}
                      onChange={(e) => setFormData({ ...formData, shell: e.target.checked })}
                      className="w-4 h-4 text-indigo-600 rounded focus:ring-2 focus:ring-indigo-500"
                    />
                    <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      使用Shell
                    </label>
                  </div>
                </>
              )}

              {/* HTTP/SSE/WebSocket 特有字段 */}
              {formData.transportType !== 'stdio' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      URL <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.url || ''}
                      onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                      placeholder="输入服务URL"
                      className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      超时时间(ms)
                    </label>
                    <input
                      type="number"
                      value={formData.timeout || 10000}
                      onChange={(e) => setFormData({ ...formData, timeout: parseInt(e.target.value) })}
                      min={1000}
                      step={1000}
                      className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      请求头
                    </label>
                    <JsonEditor
                      value={headersInput}
                      onChange={setHeadersInput}
                      placeholder='{"Content-Type": "application/json"}'
                      rows={3}
                    />
                  </div>
                </>
              )}

              {/* 环境变量 */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  环境变量
                </label>
                <JsonEditor
                  value={envInput}
                  onChange={setEnvInput}
                  placeholder='{"KEY": "value"}'
                  rows={3}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors disabled:opacity-50"
          >
            {submitting ? '提交中...' : isEditMode ? '更新' : '添加'}
          </button>
        </div>
      </div>
    </div>
  );
}
