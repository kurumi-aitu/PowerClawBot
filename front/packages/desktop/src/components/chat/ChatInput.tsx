import React, { useState, useRef, useEffect, useCallback, KeyboardEvent } from 'react';
import {
  Paperclip, Send, Loader2, Sparkles, AtSign, X, Bot, Users,
  Image, FileText, File, Table, Code, Package, Music, Video, Square,
  BookOpen
} from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { useUser } from '@/context/UserContext';
import { agentsApi, agentGroupsApi } from '@/services';
import { knowledgeApi, type KnowledgeGroup } from '@xyxandwxx/api-gateway';
import { getCurrentWindow } from '@/background/Window';
import type { IAgent, DocumentInfo } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';

interface MentionItem {
  type: 'agent' | 'group';
  name: string;
  describe?: string;
}

interface FileAttachment extends Partial<DocumentInfo> {
  fileName: string;
  localPath: string;
  ext: string; // 用于前端显示图标
}

/** 根据文件后缀判断类型、图标、颜色 */
function getFileMeta(ext: string) {
  const e = ext.toLowerCase();
  const map: Record<string, { label: string; icon: React.ElementType; color: string; bg: string; border: string }> = {
    img:    { label: '图片',   icon: Image,    color: 'text-pink-400',    bg: 'bg-pink-500/10',    border: 'border-pink-500/20' },
    doc:    { label: 'Word',   icon: FileText, color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/20' },
    pdf:    { label: 'PDF',    icon: File,     color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-red-500/20' },
    sheet:  { label: '表格',   icon: Table,    color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
    code:   { label: '代码',   icon: Code,     color: 'text-violet-400',  bg: 'bg-violet-500/10',  border: 'border-violet-500/20' },
    text:   { label: '文本',   icon: FileText, color: 'text-zinc-400',    bg: 'bg-zinc-500/10',    border: 'border-zinc-500/20' },
    zip:    { label: '压缩包', icon: Package,  color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/20' },
    audio:  { label: '音频',   icon: Music,    color: 'text-cyan-400',    bg: 'bg-cyan-500/10',    border: 'border-cyan-500/20' },
    video:  { label: '视频',   icon: Video,    color: 'text-rose-400',    bg: 'bg-rose-500/10',    border: 'border-rose-500/20' },
  };

  const groups: Record<string, string[]> = {
    img:   ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico', 'tiff'],
    doc:   ['doc', 'docx', 'rtf', 'odt'],
    pdf:   ['pdf'],
    sheet: ['xls', 'xlsx', 'csv', 'ods'],
    code:  ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cpp', 'c', 'go', 'rs', 'php', 'rb', 'swift', 'kt', 'cs', 'html', 'css', 'sql'],
    text:  ['txt', 'md', 'json', 'xml', 'yaml', 'yml', 'log', 'ini', 'conf', 'toml'],
    zip:   ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
    audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
    video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v'],
  };

  for (const [key, exts] of Object.entries(groups)) {
    if (exts.includes(e)) return map[key];
  }
  return map.text;
}

/** 从完整路径提取文件名 */
function getFileName(path: string): string {
  const sep = path.includes('/') ? '/' : '\\';
  return path.split(sep).pop() || path;
}

/** 从完整路径提取后缀 */
function getFileExt(path: string): string {
  const name = getFileName(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1) : '';
}

interface ChatInputProps {
  onSend: (message: string, mention?: { type: 'agent' | 'group'; name: string }, documents?: DocumentInfo[], knowledgeIds?: string[]) => void;
  onStop?: () => void;
  disabled?: boolean;
  isLoading?: boolean;
  isGenerating?: boolean;
  isWaitingResponse?: boolean;
  size?: 'small' | 'large';
  mention?: { type: 'agent' | 'group'; name: string } | null;
  onMentionChange?: (mention: { type: 'agent' | 'group'; name: string } | null) => void;
  boundAgent?: string | null;
}

export default function ChatInput({
  onSend,
  onStop,
  disabled = false,
  isLoading = false,
  isGenerating = false,
  isWaitingResponse = false,
  size = 'large',
  mention: externalMention,
  onMentionChange,
  boundAgent,
}: ChatInputProps) {
  const [inputText, setInputText] = useState('');
  const [localMention, setLocalMention] = useState<MentionItem | null>(null);
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [showMentionPanel, setShowMentionPanel] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionStartIndex, setMentionStartIndex] = useState(-1);
  const [agents, setAgents] = useState<IAgent[]>([]);
  const [groups, setGroups] = useState<AgentGroup[]>([]);
  const [selectedMentionIndex, setSelectedMentionIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mentionPanelRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);
  const t = useT();
  const { user } = useUser();

  // 知识库相关状态
  const [knowledgeGroups, setKnowledgeGroups] = useState<KnowledgeGroup[]>([]);
  const [selectedKnowledgeIds, setSelectedKnowledgeIds] = useState<string[]>([]);
  const [showKnowledgePanel, setShowKnowledgePanel] = useState(false);
  const [knowledgeQuery, setKnowledgeQuery] = useState('');
  const [knowledgeStartIndex, setKnowledgeStartIndex] = useState(-1);
  const [selectedKnowledgeIndex, setSelectedKnowledgeIndex] = useState(0);
  const knowledgePanelRef = useRef<HTMLDivElement>(null);

  // 受控/非受控兼容：外部提供了 mention 就用外部的，否则用本地 state
  const isControlled = externalMention !== undefined;
  const effectiveMention = isControlled ? externalMention : localMention;
  const setEffectiveMention = (value: MentionItem | null) => {
    if (isControlled) {
      onMentionChange?.(value);
    } else {
      setLocalMention(value);
    }
  };

  const hasContent = inputText.trim() || attachments.length > 0;

  // 输入框占位符提示
  const placeholder = boundAgent
    ? `${t('chat.placeholder')} (默认发送给: ${boundAgent})`
    : `${t('chat.placeholder')} (请使用 @ 指定智能体)`;

  // 加载智能体和智能体组
  useEffect(() => {
    const loadData = async () => {
      try {
        const [agentsRes, groupsRes] = await Promise.all([
          agentsApi.getAll(),
          agentGroupsApi.getAll(),
        ]);
        if (agentsRes.success && agentsRes.data) {
          setAgents(agentsRes.data);
        }
        if (groupsRes.success && groupsRes.data) {
          setGroups(groupsRes.data);
        }
      } catch (error) {
        console.error('Failed to load agents/groups:', error);
      }

      // 加载知识库组列表
      try {
        const configured = await knowledgeApi.isRagServerConfigured();
        if (configured && user?.username) {
          const userResult = await knowledgeApi.ensureRagUser(user.username);
          if (userResult.success && userResult.token) {
            const result = await knowledgeApi.listKnowledgeGroups(userResult.token);
            if (result.success && result.groups) {
              setKnowledgeGroups(result.groups);
            }
          }
        }
      } catch (error) {
        console.error('Failed to load knowledge groups:', error);
      }
    };
    loadData();
  }, [user?.username]);

  // 自适应高度
  const adjustTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const newHeight = Math.min(textarea.scrollHeight, size === 'large' ? 192 : 128);
    textarea.style.height = `${newHeight}px`;
  }, [size]);

  useEffect(() => {
    adjustTextareaHeight();
  }, [inputText, adjustTextareaHeight]);

  // 过滤 mention 列表
  const filteredItems = (() => {
    const query = mentionQuery.toLowerCase();
    const filteredAgents = agents
      .filter(
        (a) =>
          a.name.toLowerCase().includes(query) ||
          (a.describe && a.describe.toLowerCase().includes(query))
      )
      .map((a) => ({ type: 'agent' as const, name: a.name, describe: a.describe }));
    const filteredGroups = groups
      .filter(
        (g) =>
          g.name.toLowerCase().includes(query) ||
          (g.describe && g.describe.toLowerCase().includes(query))
      )
      .map((g) => ({ type: 'group' as const, name: g.name, describe: g.describe }));
    return [...filteredAgents, ...filteredGroups];
  })();

  // 过滤知识库列表
  const filteredKnowledgeGroups = (() => {
    const query = knowledgeQuery.toLowerCase();
    return knowledgeGroups.filter(
      (g) =>
        g.name.toLowerCase().includes(query) ||
        (g.description && g.description.toLowerCase().includes(query))
    );
  })();

  // 处理输入变化，检测 @ 和 # 触发
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart;
    setInputText(value);

    const textBeforeCursor = value.slice(0, cursorPos);

    // 检测 # 触发知识库选择
    const lastHashIndex = textBeforeCursor.lastIndexOf('#');
    if (lastHashIndex !== -1) {
      const textAfterHash = textBeforeCursor.slice(lastHashIndex + 1);
      if (!textAfterHash.includes(' ') && !textAfterHash.includes('\n')) {
        setKnowledgeQuery(textAfterHash);
        setKnowledgeStartIndex(lastHashIndex);
        setShowKnowledgePanel(true);
        setSelectedKnowledgeIndex(0);
        setShowMentionPanel(false);
        return;
      }
    }

    // 检测 @ 触发智能体选择
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');
    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
      if (!textAfterAt.includes(' ') && !textAfterAt.includes('\n')) {
        if (effectiveMention) setEffectiveMention(null);
        setMentionQuery(textAfterAt);
        setMentionStartIndex(lastAtIndex);
        setShowMentionPanel(true);
        setSelectedMentionIndex(0);
        setShowKnowledgePanel(false);
        return;
      }
    }

    setShowMentionPanel(false);
    setMentionQuery('');
    setMentionStartIndex(-1);
    setShowKnowledgePanel(false);
    setKnowledgeQuery('');
    setKnowledgeStartIndex(-1);
  };

  // 选择 mention（只保留 tag，不在 textarea 中插入文本）
  const selectMention = (item: { type: 'agent' | 'group'; name: string }) => {
    if (mentionStartIndex === -1) return;
    const before = inputText.slice(0, mentionStartIndex);
    const after = inputText.slice(mentionStartIndex + 1 + mentionQuery.length);
    // 只移除 textarea 中的 @query，不插入 mention 标记文本
    const newText = before + after;
    setInputText(newText);
    setEffectiveMention({ type: item.type, name: item.name });
    setShowMentionPanel(false);
    setMentionQuery('');
    setMentionStartIndex(-1);
    setTimeout(() => {
      const textarea = textareaRef.current;
      if (textarea) {
        const newCursorPos = before.length;
        textarea.setSelectionRange(newCursorPos, newCursorPos);
        textarea.focus();
      }
    }, 0);
  };

  // 移除 mention
  const removeMention = () => {
    setEffectiveMention(null);
  };

  // 选择知识库（单选，选中后立即关闭面板）
  const selectKnowledge = (group: KnowledgeGroup) => {
    // 避免重复选择
    setSelectedKnowledgeIds((prev) => {
      if (prev.includes(group.id)) return prev;
      return [...prev, group.id];
    });

    // 移除输入中的 #query
    if (knowledgeStartIndex !== -1) {
      const before = inputText.slice(0, knowledgeStartIndex);
      const after = inputText.slice(knowledgeStartIndex + 1 + knowledgeQuery.length);
      setInputText(before + after);
    }
    setShowKnowledgePanel(false);
    setKnowledgeQuery('');
    setKnowledgeStartIndex(-1);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
  };

  // 移除已选知识库
  const removeKnowledge = (id: string) => {
    setSelectedKnowledgeIds((prev) => prev.filter((kId) => kId !== id));
  };

  // 手动触发 mention 面板（已有 mention 则覆盖）
  const handleAtButtonClick = () => {
    if (effectiveMention) setEffectiveMention(null);
    const textarea = textareaRef.current;
    if (!textarea) return;
    const cursorPos = textarea.selectionStart || 0;
    const newText = inputText.slice(0, cursorPos) + '@' + inputText.slice(cursorPos);
    setInputText(newText);
    setMentionQuery('');
    setMentionStartIndex(cursorPos);
    setShowMentionPanel(true);
    setSelectedMentionIndex(0);
    setTimeout(() => {
      const pos = cursorPos + 1;
      textarea.setSelectionRange(pos, pos);
      textarea.focus();
    }, 0);
  };

  // 键盘导航知识库面板和 mention 面板
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 知识库面板键盘导航
    if (showKnowledgePanel && filteredKnowledgeGroups.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedKnowledgeIndex((prev) => (prev + 1) % filteredKnowledgeGroups.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedKnowledgeIndex((prev) => (prev - 1 + filteredKnowledgeGroups.length) % filteredKnowledgeGroups.length);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        selectKnowledge(filteredKnowledgeGroups[selectedKnowledgeIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setShowKnowledgePanel(false);
        return;
      }
    }

    // mention 面板键盘导航
    if (showMentionPanel && filteredItems.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedMentionIndex((prev) => (prev + 1) % filteredItems.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedMentionIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        selectMention(filteredItems[selectedMentionIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setShowMentionPanel(false);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // 选择文件附件
  const handleAttachFile = async () => {
    try {
      const win = await getCurrentWindow();
      const filePaths = await win.request<string[]>('system/selectFile', []);
      if (filePaths && filePaths.length > 0) {
        const newAttachments = filePaths.map((filePath) => {
          const name = getFileName(filePath);
          const ext = getFileExt(filePath);
          return {
            fileName: name,
            localPath: filePath,
            ext
          };
        });
        setAttachments((prev) => [...prev, ...newAttachments]);
      }
    } catch (error) {
      console.error('Failed to select file:', error);
    }
  };

  // 移除附件
  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  // 组装最终消息文本：只有用户输入（mention 和附件不拼在消息里）
  const composeMessage = (): string => {
    return inputText.trim();
  };

  /** 获取附件 DocumentInfo 列表 */
  const getAttachments = (): DocumentInfo[] => {
    return attachments.map((a) => ({
      fileName: a.fileName,
      localPath: a.localPath,
      url: '' // 前端不需要设置 url，只设置 fileName 和 localPath
    }));
  };

  const handleSend = () => {
    const message = composeMessage();
    if ((!message && !attachments.length) || disabled) return;
    onSend(message, effectiveMention || undefined, getAttachments(), selectedKnowledgeIds.length > 0 ? [...selectedKnowledgeIds] : undefined);
    setInputText('');
    // 不清除 mention，保持选中状态
    // setMention(null);
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleSendOrStop = () => {
    if (isWaitingResponse) {
      onStop?.();
    } else {
      handleSend();
    }
  };

  // 当过滤结果变化时，确保选中索引不越界
  useEffect(() => {
    if (selectedMentionIndex >= filteredItems.length) {
      setSelectedMentionIndex(0);
    }
  }, [filteredItems.length, selectedMentionIndex]);

  // 自动滚动到选中项
  useEffect(() => {
    if (selectedItemRef.current && showMentionPanel) {
      selectedItemRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [selectedMentionIndex, showMentionPanel]);

  // 点击外部关闭 mention 面板和知识库面板
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        mentionPanelRef.current &&
        !mentionPanelRef.current.contains(e.target as Node) &&
        textareaRef.current !== e.target
      ) {
        setShowMentionPanel(false);
      }
      if (
        knowledgePanelRef.current &&
        !knowledgePanelRef.current.contains(e.target as Node) &&
        textareaRef.current !== e.target
      ) {
        setShowKnowledgePanel(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="flex flex-col gap-2 w-full">
      {/* 已选知识库 Tags（独立行） */}
      {selectedKnowledgeIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-1">
          {selectedKnowledgeIds.map((kid) => {
            const group = knowledgeGroups.find((g) => g.id === kid);
            return (
              <span
                key={kid}
                className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
              >
                <BookOpen className="w-3 h-3" />
                <span>{group?.name || kid}</span>
                <button
                  onClick={() => removeKnowledge(kid)}
                  className="hover:text-white transition-colors ml-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* 已选 Mention Tag 或绑定智能体 */}
      <div className="flex flex-wrap gap-1.5 px-1">
        {effectiveMention ? (
          <span
            className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${
              effectiveMention.type === 'agent'
                ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
            }`}
          >
            {effectiveMention.type === 'agent' ? (
              <Bot className="w-3 h-3" />
            ) : (
              <Users className="w-3 h-3" />
            )}
            <span>{effectiveMention.name}</span>
            <button
              onClick={removeMention}
              className="hover:text-white transition-colors ml-0.5"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ) : boundAgent ? (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border bg-amber-500/10 text-amber-400 border-amber-500/20">
            <Bot className="w-3 h-3" />
            <span>{boundAgent}</span>
            <span className="text-[10px] opacity-70 ml-0.5">默认</span>
          </span>
        ) : null}
      </div>

      {/* 附件文件 Tags */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-1">
          {attachments.map((file, i) => {
            const meta = getFileMeta(file.ext);
            const Icon = meta.icon;
            return (
              <span
                key={`${file.localPath}-${i}`}
                className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border ${meta.bg} ${meta.color} ${meta.border}`}
                title={file.localPath}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[120px] truncate">{file.fileName}</span>
                <button
                  onClick={() => removeAttachment(i)}
                  className="hover:text-white transition-colors ml-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div
        className={`relative w-full ${
          size === 'large' ? 'bg-zinc-100 dark:bg-zinc-900/50' : 'bg-zinc-200 dark:bg-zinc-900'
        } border border-zinc-300 dark:border-zinc-800/80 rounded-2xl p-2 focus-within:border-indigo-400 dark:focus-within:border-indigo-500/50 focus-within:ring-1 focus-within:ring-indigo-500/20 transition-all shadow-xl shadow-black/20 backdrop-blur-md`}
      >
        {/* 知识库选择面板 */}
        {showKnowledgePanel && (
          <div
            ref={knowledgePanelRef}
            className="absolute bottom-full left-0 mb-2 w-80 max-h-80 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl z-50 flex flex-col custom-scrollbar"
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-700">
              <span className="text-sm font-medium text-zinc-200">{t('knowledge.selectKnowledge')}</span>
              {selectedKnowledgeIds.length > 0 && (
                <span className="text-xs text-emerald-400">
                  {t('knowledge.selected', { count: selectedKnowledgeIds.length })}
                </span>
              )}
            </div>
            {filteredKnowledgeGroups.length === 0 ? (
              <div className="px-3 py-3 text-sm text-zinc-500 text-center">{t('knowledge.noKnowledgeAvailable')}</div>
            ) : (
              <div className="flex-1 overflow-y-auto py-1">
                {filteredKnowledgeGroups.map((group, index) => (
                  <button
                    key={group.id}
                    onClick={() => selectKnowledge(group)}
                    className={`w-full text-left px-3 py-2 flex items-center gap-2 transition-colors ${
                      index === selectedKnowledgeIndex
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-zinc-300 hover:bg-zinc-800'
                    }`}
                    onMouseEnter={() => setSelectedKnowledgeIndex(index)}
                  >
                    <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{group.name}</div>
                      {group.description && (
                        <div className="text-xs text-zinc-500 truncate">{group.description}</div>
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-500 shrink-0">{group.doc_count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mention 选择面板 */}
        {showMentionPanel && (
          <div
            ref={mentionPanelRef}
            className="absolute bottom-full left-0 mb-2 w-72 max-h-64 overflow-y-auto bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl z-50 custom-scrollbar"
          >
            {filteredItems.length === 0 ? (
              <div className="px-3 py-2 text-sm text-zinc-500">{t('common.search') || '搜索'}...</div>
            ) : (
              <div className="py-1">
                {filteredItems.map((item, index) => (
                  <button
                    key={`${item.type}-${item.name}`}
                    ref={index === selectedMentionIndex ? selectedItemRef : null}
                    onClick={() => selectMention(item)}
                    className={`w-full text-left px-3 py-2 flex items-center gap-2 transition-colors ${
                      index === selectedMentionIndex
                        ? 'bg-indigo-500/20 text-indigo-300'
                        : 'text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {item.type === 'agent' ? (
                      <Bot className="w-4 h-4 text-indigo-400 shrink-0" />
                    ) : (
                      <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{item.name}</div>
                      {item.describe && (
                        <div className="text-xs text-zinc-500 truncate">{item.describe}</div>
                      )}
                    </div>
                    <span
                      className={`ml-auto text-[10px] px-1.5 py-0.5 rounded ${
                        item.type === 'agent'
                          ? 'bg-indigo-500/10 text-indigo-400'
                          : 'bg-emerald-500/10 text-emerald-400'
                      }`}
                    >
                      {item.type === 'agent' ? 'Agent' : 'Group'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-end gap-2">
          <button
            onClick={handleAtButtonClick}
            className="p-3 text-zinc-400 dark:text-zinc-500 hover:text-indigo-500 dark:hover:text-indigo-400 transition-colors shrink-0"
            title="@ 提及智能体或智能体组"
          >
            <AtSign className="w-5 h-5" />
          </button>

          <button
            onClick={handleAttachFile}
            className="p-3 text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors shrink-0"
            title="添加附件"
          >
            <Paperclip className="w-5 h-5" />
          </button>

          <textarea
            ref={textareaRef}
            value={inputText}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            className={`flex-1 bg-transparent border-none focus:outline-none resize-none custom-scrollbar py-3 text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 dark:placeholder-zinc-600 overflow-y-auto ${
              size === 'large' ? 'text-lg' : 'text-sm'
            }`}
            style={{
              minHeight: size === 'large' ? 44 : 36,
              maxHeight: size === 'large' ? 192 : 128,
            }}
            rows={1}
          />

          <button
            onClick={handleSendOrStop}
            disabled={disabled || (!hasContent && !isWaitingResponse)}
            className={`p-3 rounded-xl shrink-0 transition-all duration-300 ${
              isWaitingResponse
                ? 'bg-red-600 text-white shadow-lg shadow-red-900/50 dark:shadow-red-900/50 scale-100 hover:bg-red-700'
                : hasContent
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/50 dark:shadow-indigo-900/50 scale-100 hover:bg-indigo-700'
                : 'bg-zinc-300 dark:bg-zinc-800/50 text-zinc-500 dark:text-zinc-600 scale-95'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
            title={isWaitingResponse ? '终止生成' : '发送消息'}
          >
            {isWaitingResponse ? (
              <Square className="w-5 h-5 fill-current" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
