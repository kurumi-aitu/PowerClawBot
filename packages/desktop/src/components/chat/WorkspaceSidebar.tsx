import React, { useState, useEffect, useCallback, useRef } from 'react';
import MarkdownIt from 'markdown-it';
import { messagesApi } from '@xyxandwxx/api-gateway';
import { getCurrentWindow } from '@/background/Window';
import { useChat } from '@/context/ChatContext';
import { useT } from '@/context/LanguageContext';
import {
  Folder,
  FolderOpen,
  FileText,
  Image,
  File,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  X,
  ArrowLeft,
  Download,
  ExternalLink
} from 'lucide-react';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true
});

interface FileNode {
  name: string;
  path: string;
  relativePath: string;
  isDirectory: boolean;
  size: number;
  mtime: number;
  expanded: boolean;
  children: FileNode[];
  loaded: boolean;
}

interface WorkspaceSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

function getFileExtension(fileName: string): string {
  const lastDotIndex = fileName.lastIndexOf('.');
  if (lastDotIndex === -1 || lastDotIndex === fileName.length - 1) return '';
  return fileName.substring(lastDotIndex + 1).toLowerCase();
}

function getFileIcon(node: FileNode) {
  if (node.isDirectory) {
    return node.expanded ? FolderOpen : Folder;
  }
  const ext = getFileExtension(node.name);
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
    return Image;
  }
  if (['md', 'markdown', 'txt'].includes(ext)) {
    return FileText;
  }
  return File;
}

function getIconColor(node: FileNode): string {
  if (node.isDirectory) return 'text-amber-500';
  const ext = getFileExtension(node.name);
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
    return 'text-green-500';
  }
  if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) {
    return 'text-orange-500';
  }
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) {
    return 'text-blue-500';
  }
  if (['md', 'markdown'].includes(ext)) {
    return 'text-indigo-500';
  }
  if (['pdf'].includes(ext)) {
    return 'text-red-500';
  }
  return 'text-zinc-400';
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatTime(timestamp: number): string {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleString();
}

const MIN_WIDTH = 360;
const MAX_WIDTH = 900;
const DEFAULT_WIDTH = 520;

export default function WorkspaceSidebar({ isOpen, onClose }: WorkspaceSidebarProps) {
  const t = useT();
  const { sessionId } = useChat();
  const [viewMode, setViewMode] = useState<'tree' | 'preview'>('tree');
  const [workspaceDir, setWorkspaceDir] = useState('');
  const [treeData, setTreeData] = useState<FileNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<FileNode | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isBinary, setIsBinary] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_WIDTH);
  const [isResizing, setIsResizing] = useState(false);

  // 拖拽调整宽度
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    setIsResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  }, []);

  useEffect(() => {
    const handleResize = (e: MouseEvent) => {
      if (!isResizing) return;
      const newWidth = window.innerWidth - e.clientX;
      setSidebarWidth(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, newWidth)));
    };
    const handleResizeEnd = () => {
      if (!isResizing) return;
      setIsResizing(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', handleResize);
    window.addEventListener('mouseup', handleResizeEnd);
    return () => {
      window.removeEventListener('mousemove', handleResize);
      window.removeEventListener('mouseup', handleResizeEnd);
    };
  }, [isResizing]);

  // 获取文件扩展名
  const getFileExt = useCallback((fileName: string) => getFileExtension(fileName), []);

  // 文件大小限制：10MB
  const MAX_PREVIEW_SIZE = 10 * 1024 * 1024;

  // 文本文件扩展名（可预览）
  const TEXT_EXTENSIONS = [
    'md', 'markdown', 'txt', 'text',
    'json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'config',
    'js', 'jsx', 'ts', 'tsx', 'vue', 'svelte',
    'html', 'htm', 'css', 'scss', 'sass', 'less',
    'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'php', 'py', 'rb', 'go', 'rs', 'swift', 'kt',
    'sh', 'bash', 'zsh', 'fish', 'bat', 'cmd', 'ps1',
    'sql', 'graphql', 'proto',
    'log', 'env', 'gitignore', 'dockerignore', 'editorconfig',
    'csv', 'tsv'
  ];

  // Office 文件扩展名（不可预览）
  const OFFICE_EXTENSIONS = [
    'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
    'odt', 'ods', 'odp'
  ];

  // 二进制文件扩展名（不可预览）
  const BINARY_EXTENSIONS = [
    'exe', 'dll', 'so', 'dylib', 'bin',
    'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz',
    'pdf', 'epub', 'mobi',
    'mp3', 'mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm',
    'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'
  ];

  const isMarkdownFile = selectedFile ? ['md', 'markdown'].includes(getFileExt(selectedFile.name)) : false;
  const isImageFile = selectedFile ? ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(getFileExt(selectedFile.name)) : false;

  // 判断是否为可预览的文本文件
  const isTextFile = useCallback((file: FileNode | null) => {
    if (!file) return false;
    const ext = getFileExt(file.name);

    // 检查文件大小
    if (file.size > MAX_PREVIEW_SIZE) return false;

    // 排除 Office 文件
    if (OFFICE_EXTENSIONS.includes(ext)) return false;

    // 排除已知的二进制文件
    if (BINARY_EXTENSIONS.includes(ext)) return false;

    // 检查是否在文本扩展名列表中
    return TEXT_EXTENSIONS.includes(ext);
  }, []);

  const isPreviewableTextFile = selectedFile ? isTextFile(selectedFile) : false;

  // 当侧边栏打开时加载数据
  useEffect(() => {
    if (isOpen && sessionId) {
      loadWorkspaceDir();
    }
  }, [isOpen, sessionId]);

  const loadWorkspaceDir = async () => {
    setLoading(true);
    try {
      const sid = sessionId;
      if (!sid) {
        console.warn('[WorkspaceSidebar] No active sessionId');
        return;
      }
      const res = await messagesApi.getSessionOverview(sid);
      if (res.success && res.data?.workspaceDir) {
        const dir = res.data.workspaceDir;
        setWorkspaceDir(dir);
        const children = await loadFiles(dir, '');
        setTreeData(children);
      } else {
        setWorkspaceDir('');
      }
    } catch (error) {
      console.error('Failed to load workspace dir:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadFiles = async (baseDir: string, relativePath: string) => {
    try {
      const win = await getCurrentWindow();
      const targetDir = relativePath ? `${baseDir}/${relativePath}` : baseDir;
      const files = await win.request<{ name: string; isDirectory: boolean; size: number; mtime: number }[]>('system/listWorkspaceFiles', [targetDir]);

      const nodes: FileNode[] = files.map(item => ({
        name: item.name,
        path: relativePath ? `${relativePath}/${item.name}` : item.name,
        relativePath: relativePath ? `${relativePath}/${item.name}` : item.name,
        isDirectory: item.isDirectory,
        size: item.size,
        mtime: item.mtime,
        expanded: false,
        children: [],
        loaded: false
      }));

      return nodes;
    } catch (error) {
      console.error('Failed to load files:', error);
      return [];
    }
  };

  const handleToggle = async (node: FileNode) => {
    if (!node.isDirectory) return;

    const newExpanded = !node.expanded;

    // 更新节点展开状态
    const updateNode = (nodes: FileNode[]): FileNode[] => {
      return nodes.map(n => {
        if (n.path === node.path) {
          return { ...n, expanded: newExpanded };
        }
        if (n.children.length > 0) {
          return { ...n, children: updateNode(n.children) };
        }
        return n;
      });
    };

    setTreeData(prev => updateNode(prev));

    // 如果展开且未加载，加载子目录
    if (newExpanded && !node.loaded) {
      const children = await loadFiles(workspaceDir, node.relativePath);
      setTreeData(prev => {
        const setChildren = (nodes: FileNode[]): FileNode[] => {
          return nodes.map(n => {
            if (n.path === node.path) {
              return { ...n, children, loaded: true };
            }
            if (n.children.length > 0) {
              return { ...n, children: setChildren(n.children) };
            }
            return n;
          });
        };
        return setChildren(prev);
      });
    }
  };

  const handleSelect = async (node: FileNode) => {
    if (node.isDirectory) {
      handleToggle(node);
      return;
    }

    setSelectedFile(node);
    setFileContent('');
    setImageUrl('');
    setIsBinary(false);
    setViewMode('preview');

    const ext = getFileExtension(node.name);

    // 检查文件大小
    if (node.size > MAX_PREVIEW_SIZE) {
      console.log('File too large for preview:', node.size);
      return;
    }

    // 图片文件
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
      try {
        const win = await getCurrentWindow();
        const result = await win.request<{ content: string; isBinary: boolean }>('system/readWorkspaceFile', [`${workspaceDir}/${node.relativePath}`]);
        if (result.isBinary && result.content) {
          const mimeType = ext === 'svg' ? 'image/svg+xml' : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
          setImageUrl(`data:${mimeType};base64,${result.content}`);
        }
      } catch (error) {
        console.error('Failed to read image:', error);
      }
      return;
    }

    // 文本文件（包括 Markdown）
    if (isTextFile(node)) {
      try {
        const win = await getCurrentWindow();
        const result = await win.request<{ content: string; isBinary: boolean }>('system/readWorkspaceFile', [`${workspaceDir}/${node.relativePath}`]);
        setFileContent(result.content);
        setIsBinary(result.isBinary);
      } catch (error) {
        console.error('Failed to read file:', error);
      }
      return;
    }
  };

  const handleOpenWithSystem = async () => {
    if (!selectedFile) return;
    try {
      const win = await getCurrentWindow();
      await win.request<boolean>('system/openFileWithSystem', [`${workspaceDir}/${selectedFile.relativePath}`]);
    } catch (error) {
      console.error('Failed to open file:', error);
    }
  };

  const handleRefresh = () => {
    setTreeData([]);
    setSelectedFile(null);
    setFileContent('');
    setImageUrl('');
    setViewMode('tree');
    loadWorkspaceDir();
  };

  const handleOpenInExplorer = async () => {
    if (!workspaceDir) return;
    try {
      const win = await getCurrentWindow();
      await win.request<boolean>('system/openDirectory', [workspaceDir]);
    } catch (error) {
      console.error('Failed to open directory:', error);
    }
  };

  const handleBackToTree = () => {
    setViewMode('tree');
    setFileContent('');
    setImageUrl('');
  };

  const handleClose = () => {
    onClose();
    // 延迟重置状态，等待关闭动画完成
    setTimeout(() => {
      setViewMode('tree');
      setSelectedFile(null);
      setFileContent('');
      setImageUrl('');
    }, 300);
  };

  // 渲染文件树节点
  const renderTreeNode = (node: FileNode, level: number) => {
    const Icon = getFileIcon(node);
    const isSelected = selectedFile?.path === node.path;

    return (
      <div key={node.path}>
        <div
          className={`flex items-center gap-2 py-1.5 pr-3 rounded-lg cursor-pointer transition-colors ${
            isSelected
              ? 'bg-indigo-100 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400'
              : 'hover:bg-zinc-200 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
          }`}
          style={{ paddingLeft: `${level * 16 + 12}px` }}
          onClick={() => handleSelect(node)}
        >
          {node.isDirectory ? (
            <span className="text-zinc-400 dark:text-zinc-500 w-4 h-4 flex items-center justify-center flex-shrink-0">
              {node.expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </span>
          ) : (
            <span className="w-4 flex-shrink-0" />
          )}
          <Icon className={`w-4 h-4 flex-shrink-0 ${getIconColor(node)}`} />
          <span className="text-sm truncate flex-1">{node.name}</span>
        </div>
        {node.isDirectory && node.expanded && (
          <div>
            {node.children.map(child => renderTreeNode(child, level + 1))}
            {node.loaded && node.children.length === 0 && (
              <div className="text-xs text-zinc-400 dark:text-zinc-500 py-1" style={{ paddingLeft: `${(level + 1) * 16 + 32}px` }}>
                {t('common.no_data') || 'Empty folder'}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`absolute top-0 right-0 h-full bg-white dark:bg-zinc-950 border-l border-zinc-300 dark:border-zinc-800/50 shadow-2xl z-50 flex flex-col ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      } ${isResizing ? '' : 'transition-transform duration-300 ease-in-out'}`}
      style={{ width: sidebarWidth }}
    >
      {/* 拖拽调整宽度手柄 */}
      <div
        className="absolute left-0 top-0 bottom-0 w-[5px] cursor-col-resize z-[60] hover:bg-indigo-500"
        style={{ backgroundColor: isResizing ? 'var(--tw-colors-indigo-500, #6366f1)' : undefined }}
        onMouseDown={handleResizeStart}
        title="拖拽调整宽度"
      />
      {/* 头部栏 */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-300 dark:border-zinc-800/50 shrink-0">
        {viewMode === 'tree' ? (
          <>
            <div className="flex items-center gap-2">
              <Folder className="w-4 h-4 text-indigo-500" />
              <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">{t('workspace.fileTree')}</span>
            </div>
            <div className="flex items-center gap-2">
              {workspaceDir && (
                <>
                  <button
                    onClick={handleOpenInExplorer}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                    title={t('workspace.openInExplorer')}
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleRefresh}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                    title={t('common.refresh')}
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                onClick={handleClose}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                title={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <button
                onClick={handleBackToTree}
                className="p-1.5 rounded-lg text-indigo-500 hover:bg-indigo-100 dark:hover:bg-indigo-500/10 transition-colors flex-shrink-0"
                title={t('common.back')}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 truncate">{selectedFile?.name}</span>
            </div>
            <button
              onClick={handleClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors flex-shrink-0"
              title={t('common.close')}
            >
              <X className="w-4 h-4" />
            </button>
          </>
        )}
      </div>


      {/* 内容区 */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {viewMode === 'tree' ? (
          // 文件树模式
          <div className="py-2 px-2">
            {loading && treeData.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-400 dark:text-zinc-500">
                <RefreshCw className="w-6 h-6 animate-spin" />
                <span className="text-sm">{t('common.loading')}</span>
              </div>
            ) : !workspaceDir ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-400 dark:text-zinc-500">
                <Folder className="w-10 h-10 opacity-50" />
                <span className="text-sm">{t('workspace.noSession')}</span>
              </div>
            ) : treeData.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-400 dark:text-zinc-500">
                <FolderOpen className="w-10 h-10 opacity-50" />
                <span className="text-sm">{t('workspace.emptyDir')}</span>
              </div>
            ) : (
              treeData.map(node => renderTreeNode(node, 0))
            )}
          </div>
        ) : (
          // 预览模式
          <div className="p-6">
            {selectedFile && (
              <>
                {/* 文件信息栏 */}
                <div className="flex items-center justify-between mb-4 px-4 py-3 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl">
                  <div className="flex items-center gap-3">
                    {(() => {
                      const Icon = getFileIcon(selectedFile);
                      return <Icon className={`w-5 h-5 ${getIconColor(selectedFile)}`} />;
                    })()}
                    <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{selectedFile.name}</span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{formatFileSize(selectedFile.size)}</span>
                    <span>{formatTime(selectedFile.mtime)}</span>
                    {!selectedFile.isDirectory && (
                      <button
                        onClick={handleOpenWithSystem}
                        className="flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-100 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-200 dark:hover:bg-indigo-500/20 transition-colors"
                        title="Open with system default"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 文件大小超限提示 */}
                {selectedFile.size > MAX_PREVIEW_SIZE && (
                  <div className="flex flex-col items-center justify-center py-16 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl gap-4">
                    <File className="w-16 h-16 text-amber-400 dark:text-amber-500" />
                    <p className="text-sm text-zinc-700 dark:text-zinc-300 font-medium">{selectedFile.name}</p>
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      文件过大（{formatFileSize(selectedFile.size)}），超过预览限制（10MB）
                    </p>
                    <button
                      onClick={handleOpenWithSystem}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-100 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-200 dark:hover:bg-indigo-500/20 transition-colors text-sm font-medium"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open with system default</span>
                    </button>
                  </div>
                )}

                {/* Markdown 预览 */}
                {selectedFile.size <= MAX_PREVIEW_SIZE && isMarkdownFile && fileContent && (
                  <div className="bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl p-6">
                    <div
                      className="prose dark:prose-invert max-w-none prose-zinc dark:prose-zinc"
                      dangerouslySetInnerHTML={{ __html: md.render(fileContent) }}
                    />
                  </div>
                )}

                {/* 图片预览 */}
                {selectedFile.size <= MAX_PREVIEW_SIZE && isImageFile && imageUrl && (
                  <div className="flex justify-center bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl p-6">
                    <img
                      src={imageUrl}
                      alt={selectedFile.name}
                      className="max-w-full max-h-[70vh] object-contain rounded-lg"
                    />
                  </div>
                )}

                {/* 文本文件预览（非 markdown） */}
                {selectedFile.size <= MAX_PREVIEW_SIZE && !isMarkdownFile && !isImageFile && isPreviewableTextFile && fileContent && !isBinary && (
                  <div className="bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl">
                    <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-200 dark:border-zinc-800">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {getFileExt(selectedFile.name).toUpperCase()} File
                      </span>
                      <span className="text-xs text-zinc-400 dark:text-zinc-500">
                        {fileContent.split('\n').length} lines
                      </span>
                    </div>
                    <pre className="p-4 text-sm font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto whitespace-pre-wrap break-all max-h-[70vh] overflow-y-auto">
                      {fileContent}
                    </pre>
                  </div>
                )}

                {/* 二进制/Office/其他不可预览文件 */}
                {selectedFile.size <= MAX_PREVIEW_SIZE && !isMarkdownFile && !isImageFile && !isPreviewableTextFile && (!fileContent || isBinary) && (
                  <div className="flex flex-col items-center justify-center py-16 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl gap-4">
                    <File className="w-16 h-16 text-zinc-300 dark:text-zinc-700" />
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">{selectedFile.name}</p>
                    <p className="text-xs text-zinc-400 dark:text-zinc-500">
                      {formatFileSize(selectedFile.size)} · {formatTime(selectedFile.mtime)}
                    </p>
                    <button
                      onClick={handleOpenWithSystem}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-100 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-200 dark:hover:bg-indigo-500/20 transition-colors text-sm font-medium"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open with system default</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
