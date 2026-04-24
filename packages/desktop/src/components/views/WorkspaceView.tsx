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
  HardDrive,
  Eye,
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

export default function WorkspaceView() {
  const t = useT();
  const { sessionId } = useChat();
  const [workspaceDir, setWorkspaceDir] = useState('');
  const [treeData, setTreeData] = useState<FileNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<FileNode | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isBinary, setIsBinary] = useState(false);
  const selectedPathRef = useRef('');

  // 获取文件扩展名
  const getFileExt = useCallback((fileName: string) => getFileExtension(fileName), []);

  const isMarkdownFile = selectedFile ? getFileExt(selectedFile.name) === 'md' || getFileExt(selectedFile.name) === 'markdown' : false;
  const isImageFile = selectedFile ? ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(getFileExt(selectedFile.name)) : false;

  // 初始化加载，sessionId 变化时重新加载
  useEffect(() => {
    if (sessionId) {
      loadWorkspaceDir();
    }
  }, [sessionId]);

  const loadWorkspaceDir = async () => {
    setLoading(true);
    try {
      const sid = sessionId;
      if (!sid) {
        console.warn('[Workspace] No active sessionId');
        return;
      }
      const res = await messagesApi.getSessionOverview(sid);
      if (res.success && res.data?.workspaceDir) {
        const dir = res.data.workspaceDir;
        setWorkspaceDir(dir);
        await loadFiles(dir, '');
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
    selectedPathRef.current = node.path;
    setFileContent('');
    setImageUrl('');
    setIsBinary(false);

    const ext = getFileExtension(node.name);

    // Markdown 或文本文件
    if (['md', 'markdown', 'txt', 'json', 'js', 'ts', 'jsx', 'tsx', 'vue', 'css', 'html', 'xml', 'yaml', 'yml'].includes(ext)) {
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
    loadWorkspaceDir();
  };

  // 渲染文件树节点
  const renderTreeNode = (node: FileNode, level: number) => {
    const Icon = getFileIcon(node);
    const isSelected = selectedPathRef.current === node.path;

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
    <div className="flex h-full w-full">
      {/* 左侧文件树 */}
      <div className="w-80 flex flex-col border-r border-zinc-300 dark:border-zinc-800/50 bg-white dark:bg-zinc-950">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-300 dark:border-zinc-800/50">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-indigo-500" />
            <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">{t('nav.workspace')}</span>
          </div>
          <button
            onClick={handleRefresh}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
            title={t('common.refresh')}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {workspaceDir && (
          <div className="px-4 py-2 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800/30 truncate">
            {workspaceDir}
          </div>
        )}

        <div className="flex-1 overflow-y-auto py-2 px-2 custom-scrollbar">
          {loading && treeData.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-400 dark:text-zinc-500">
              <RefreshCw className="w-6 h-6 animate-spin" />
              <span className="text-sm">{t('common.loading')}</span>
            </div>
          ) : !workspaceDir ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-400 dark:text-zinc-500">
              <Folder className="w-10 h-10 opacity-50" />
              <span className="text-sm">{t('dashboard.no_session') || 'No active session'}</span>
            </div>
          ) : treeData.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-400 dark:text-zinc-500">
              <FolderOpen className="w-10 h-10 opacity-50" />
              <span className="text-sm">{t('common.no_data') || 'Empty directory'}</span>
            </div>
          ) : (
            treeData.map(node => renderTreeNode(node, 0))
          )}
        </div>
      </div>

      {/* 右侧预览区 */}
      <div className="flex-1 flex flex-col bg-zinc-50 dark:bg-[#09090b]">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-300 dark:border-zinc-800/50">
          <Eye className="w-4 h-4 text-indigo-500" />
          <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">{t('workspace.preview')}</span>
        </div>

        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          {!selectedFile ? (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-zinc-400 dark:text-zinc-500">
              <FileText className="w-16 h-16 opacity-30" />
              <p className="text-sm">{t('workspace.selectFileHint')}</p>
            </div>
          ) : (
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

              {/* Markdown 预览 */}
              {isMarkdownFile && (
                <div className="bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl p-6">
                  <div
                    className="prose dark:prose-invert max-w-none prose-zinc dark:prose-zinc"
                    dangerouslySetInnerHTML={{ __html: md.render(fileContent) }}
                  />
                </div>
              )}

              {/* 图片预览 */}
              {isImageFile && imageUrl && (
                <div className="flex justify-center bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl p-6">
                  <img
                    src={imageUrl}
                    alt={selectedFile.name}
                    className="max-w-full max-h-[70vh] object-contain rounded-lg"
                  />
                </div>
              )}

              {/* 文本文件预览（非 markdown） */}
              {!isMarkdownFile && !isImageFile && fileContent && !isBinary && (
                <div className="bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 rounded-xl">
                  <pre className="p-4 text-sm font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto whitespace-pre-wrap break-all">
                    {fileContent}
                  </pre>
                </div>
              )}

              {/* 二进制/其他文件 */}
              {!isMarkdownFile && !isImageFile && (!fileContent || isBinary) && (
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
      </div>
    </div>
  );
}
