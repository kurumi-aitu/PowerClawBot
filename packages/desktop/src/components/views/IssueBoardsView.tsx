import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ClipboardList, ChevronDown, ChevronRight, MessageSquare, Users, Loader2,
  RefreshCw, Plus, X, UserPlus, Trash2, Send, Bot, UsersRound
} from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { useChat } from '@/context/ChatContext';
import {
  issuesApi, agentsApi, agentGroupsApi,
  type IssueBoardSummary, type IssueBoardDetail
} from '@/services';
import { MessageRole } from '@xyxandwxx/common/enums';
import type { RunAgentInfo, IAgent, DocumentInfo } from '@xyxandwxx/common';
import type { AgentGroup } from '@xyxandwxx/common';
import { useToast } from '@/components/common/Toast/useToast';
import MessageBubble from '../chat/MessageBubble';
import AgentAvatar from '../chat/AgentAvatar';

export default function IssueBoardsView() {
  const t = useT();
  const toast = useToast();
  const { sessionId, getTransport } = useChat();

  const [boards, setBoards] = useState<IssueBoardSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedBoardId, setExpandedBoardId] = useState<string | null>(null);
  const [selectedSubscriber, setSelectedSubscriber] = useState<string | null>(null);
  const [boardDetail, setBoardDetail] = useState<IssueBoardDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 创建看板弹窗状态
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createDescribe, setCreateDescribe] = useState('');
  const [creating, setCreating] = useState(false);

  // 订阅管理状态
  const [showSubscribePanel, setShowSubscribePanel] = useState<string | null>(null);
  const [agents, setAgents] = useState<IAgent[]>([]);
  const [groups, setGroups] = useState<AgentGroup[]>([]);
  const [subscribing, setSubscribing] = useState(false);

  // 输入区域状态
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 加载看板列表
  const loadBoards = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const res = await issuesApi.getBoards(sessionId);
      if (res.success && res.data) {
        setBoards(res.data);
      }
    } catch (error) {
      console.error('[IssueBoards] Failed to load boards:', error);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadBoards();
  }, [loadBoards]);

  // 加载智能体和智能体列表（用于订阅选择）
  const loadAgentsAndGroups = useCallback(async () => {
    try {
      const [agentsRes, groupsRes] = await Promise.all([
        agentsApi.getAll(),
        agentGroupsApi.getAll()
      ]);
      if (agentsRes.success && agentsRes.data) setAgents(agentsRes.data);
      if (groupsRes.success && groupsRes.data) setGroups(groupsRes.data);
    } catch (error) {
      console.error('[IssueBoards] Failed to load agents/groups:', error);
    }
  }, []);

  useEffect(() => {
    loadAgentsAndGroups();
  }, [loadAgentsAndGroups]);

  // 监听 WebSocket 实时消息
  useEffect(() => {
    const transport = getTransport();
    if (!transport) return;

    const handler = (data: { issueBoardId: string; message: string }) => {
      if (expandedBoardId === data.issueBoardId) {
        loadBoardDetail(data.issueBoardId, selectedSubscriber || undefined);
      }
      setBoards(prev =>
        prev.map(b =>
          b.issueBoardId === data.issueBoardId
            ? { ...b, messageCount: b.messageCount + 1 }
            : b
        )
      );
    };

    transport.registerHandleMethod('onWeb/issueBoardReplyMessage', handler);
    return () => {
      transport.unregisterHandleMethod?.('onWeb/issueBoardReplyMessage', handler);
    };
  }, [getTransport, expandedBoardId, selectedSubscriber]);

  // 加载看板详情
  const loadBoardDetail = useCallback(async (boardId: string, subscriber?: string) => {
    if (!sessionId) return;
    setDetailLoading(true);
    try {
      const res = await issuesApi.getBoardMessages(sessionId, boardId, subscriber);
      if (res.success && res.data) {
        setBoardDetail(res.data);
      }
    } catch (error) {
      console.error('[IssueBoards] Failed to load board detail:', error);
    } finally {
      setDetailLoading(false);
    }
  }, [sessionId]);

  // 展开/折叠看板
  const toggleBoard = (boardId: string) => {
    if (expandedBoardId === boardId) {
      setExpandedBoardId(null);
      setSelectedSubscriber(null);
      setBoardDetail(null);
    } else {
      setExpandedBoardId(boardId);
      setSelectedSubscriber(null);
      setBoardDetail(null);
      loadBoardDetail(boardId);
    }
  };

  // 选择订阅者
  const handleSelectSubscriber = (boardId: string, subscriberName: string) => {
    setSelectedSubscriber(subscriberName);
    loadBoardDetail(boardId, subscriberName);
  };

  // 查看全部消息
  const handleViewAll = (boardId: string) => {
    setSelectedSubscriber(null);
    loadBoardDetail(boardId);
  };

  // 创建看板
  const handleCreateBoard = async () => {
    if (!sessionId || !createTitle.trim()) return;
    setCreating(true);
    try {
      const res = await issuesApi.createBoard(sessionId, createTitle.trim(), createDescribe.trim());
      if (res.success) {
        toast.success(t('issueBoards.createSuccess'));
        setShowCreateDialog(false);
        setCreateTitle('');
        setCreateDescribe('');
        loadBoards();
      }
    } catch (error) {
      console.error('[IssueBoards] Failed to create board:', error);
      toast.error(t('issueBoards.createFailed'));
    } finally {
      setCreating(false);
    }
  };

  // 添加订阅者
  const handleAddSubscribe = async (boardId: string, name: string, type: 'agent' | 'group') => {
    if (!sessionId) return;
    setSubscribing(true);
    try {
      const res = await issuesApi.addSubscribe(sessionId, boardId, name, type);
      if (res.success) {
        toast.success(t('issueBoards.subscribeSuccess'));
        loadBoards();
        if (expandedBoardId === boardId) {
          loadBoardDetail(boardId, selectedSubscriber || undefined);
        }
      }
    } catch (error) {
      console.error('[IssueBoards] Failed to add subscriber:', error);
      toast.error(t('issueBoards.subscribeFailed'));
    } finally {
      setSubscribing(false);
    }
  };

  // 移除订阅者
  const handleRemoveSubscribe = async (boardId: string, name: string, type: 'agent' | 'group') => {
    if (!sessionId) return;
    try {
      const res = await issuesApi.removeSubscribe(sessionId, boardId, name, type);
      if (res.success) {
        toast.success(t('issueBoards.unsubscribeSuccess'));
        loadBoards();
        if (expandedBoardId === boardId) {
          loadBoardDetail(boardId, selectedSubscriber || undefined);
        }
      }
    } catch (error) {
      console.error('[IssueBoards] Failed to remove subscriber:', error);
      toast.error(t('issueBoards.unsubscribeFailed'));
    }
  };

  // 发送消息到看板
  const handleSendMessage = async () => {
    if (!inputText.trim() || !expandedBoardId) return;
    const transport = getTransport();
    if (!transport) return;

    setSending(true);
    try {
      await transport.request('messageChannel/fromIssueBoardMessage', [inputText.trim(), expandedBoardId, []]);
      setInputText('');
      // 刷新消息列表
      loadBoardDetail(expandedBoardId, selectedSubscriber || undefined);
    } catch (error) {
      console.error('[IssueBoards] Failed to send message:', error);
      toast.error(t('issueBoards.sendFailed'));
    } finally {
      setSending(false);
    }
  };

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [boardDetail?.messages]);

  // 输入框自动高度
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  };

  // 获取当前看板的可添加订阅者（排除已订阅的）
  const getAvailableSubscribers = (board: IssueBoardSummary) => {
    const subscribedNames = new Set(board.subscribes.map(s => `${s.type}:${s.name}`));
    const availableAgents = agents
      .filter(a => !a.isFake && !subscribedNames.has(`agent:${a.name}`))
      .map(a => ({ name: a.name, type: 'agent' as const, describe: a.describe }));
    const availableGroups = groups
      .filter(g => !subscribedNames.has(`group:${g.name}`))
      .map(g => ({ name: g.name, type: 'group' as const, describe: g.describe }));
    return { agents: availableAgents, groups: availableGroups };
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-zinc-50 dark:bg-[#050505]">
      {/* 顶部标题栏 */}
      <div className="flex items-center justify-between px-8 py-5 flex-shrink-0">
        <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
          <ClipboardList className="w-6 h-6 text-indigo-400" />
          {t('issueBoards.title')}
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCreateDialog(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-600 transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t('issueBoards.create')}
          </button>
          <button
            onClick={loadBoards}
            disabled={loading}
            className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 看板列表区域 - 垂直多列布局 */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-8 pb-4">
        {loading && boards.length === 0 ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
          </div>
        ) : boards.length === 0 ? (
          <div className="text-zinc-500 dark:text-zinc-500 text-center py-10">
            {t('issueBoards.noBoards')}
          </div>
        ) : (
          <div className="columns-1 md:columns-2 lg:columns-3 gap-4 space-y-4">
            {boards.map(board => (
              <div
                key={board.issueBoardId}
                className="break-inside-avoid bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-xl overflow-hidden transition-all"
              >
                {/* 看板头部 */}
                <button
                  onClick={() => toggleBoard(board.issueBoardId)}
                  className="w-full px-5 py-4 flex items-center gap-4 hover:bg-zinc-200/80 dark:hover:bg-zinc-900/70 transition-colors text-left"
                >
                  {expandedBoardId === board.issueBoardId ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400 flex-shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-zinc-400 flex-shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                      {board.title}
                    </h3>
                    {board.describe && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {board.describe}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <Users className="w-3.5 h-3.5" />
                      {board.subscribes.length}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {board.messageCount}
                    </span>
                  </div>
                </button>

                {/* 展开区域 */}
                {expandedBoardId === board.issueBoardId && (
                  <div className="border-t border-zinc-300 dark:border-zinc-800">
                    {/* 订阅管理区域 */}
                    <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800/50">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          {t('issueBoards.subscribers')}
                        </span>
                        <button
                          onClick={() => setShowSubscribePanel(
                            showSubscribePanel === board.issueBoardId ? null : board.issueBoardId
                          )}
                          className="flex items-center gap-1 px-2 py-1 rounded text-xs text-indigo-500 hover:bg-indigo-500/10 transition-colors"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          {t('issueBoards.addSubscribe')}
                        </button>
                      </div>

                      {/* 已订阅列表 */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() => handleViewAll(board.issueBoardId)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            selectedSubscriber === null
                              ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                              : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-transparent'
                          }`}
                        >
                          {t('issueBoards.allMessages')}
                        </button>
                        {board.subscribes.map((sub: RunAgentInfo) => (
                          <div key={`${sub.type}-${sub.name}`} className="flex items-center gap-1">
                            <button
                              onClick={() => handleSelectSubscriber(board.issueBoardId, sub.name)}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                selectedSubscriber === sub.name
                                  ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                                  : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-transparent'
                              }`}
                            >
                              <AgentAvatar agentName={sub.name} size="tiny" />
                              {sub.name}
                            </button>
                            <button
                              onClick={() => handleRemoveSubscribe(board.issueBoardId, sub.name, sub.type as 'agent' | 'group')}
                              className="p-0.5 rounded text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                              title={t('issueBoards.removeSubscribe')}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* 添加订阅者面板 */}
                      {showSubscribePanel === board.issueBoardId && (
                        <div className="mt-3 p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700">
                          {(() => {
                            const available = getAvailableSubscribers(board);
                            const hasAgents = available.agents.length > 0;
                            const hasGroups = available.groups.length > 0;

                            if (!hasAgents && !hasGroups) {
                              return (
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-2">
                                  {t('issueBoards.noAvailableSubscribers')}
                                </p>
                              );
                            }

                            return (
                              <div className="space-y-2 max-h-40 overflow-y-auto custom-scrollbar">
                                {hasAgents && (
                                  <div>
                                    <div className="flex items-center gap-1.5 mb-1.5">
                                      <Bot className="w-3.5 h-3.5 text-zinc-400" />
                                      <span className="text-xs text-zinc-500 dark:text-zinc-400">{t('issueBoards.agents')}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {available.agents.map(a => (
                                        <button
                                          key={`agent-${a.name}`}
                                          onClick={() => handleAddSubscribe(board.issueBoardId, a.name, 'agent')}
                                          disabled={subscribing}
                                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors disabled:opacity-50"
                                        >
                                          <AgentAvatar agentName={a.name} size="tiny" />
                                          {a.name}
                                          <Plus className="w-3 h-3" />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {hasGroups && (
                                  <div>
                                    <div className="flex items-center gap-1.5 mb-1.5">
                                      <UsersRound className="w-3.5 h-3.5 text-zinc-400" />
                                      <span className="text-xs text-zinc-500 dark:text-zinc-400">{t('issueBoards.groups')}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {available.groups.map(g => (
                                        <button
                                          key={`group-${g.name}`}
                                          onClick={() => handleAddSubscribe(board.issueBoardId, g.name, 'group')}
                                          disabled={subscribing}
                                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors disabled:opacity-50"
                                        >
                                          <UsersRound className="w-3 h-3" />
                                          {g.name}
                                          <Plus className="w-3 h-3" />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>

                    {/* 消息列表 */}
                    <div className="max-h-80 overflow-y-auto custom-scrollbar p-4">
                      {detailLoading ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
                        </div>
                      ) : boardDetail && boardDetail.messages.length > 0 ? (
                        <div className="space-y-3">
                          {boardDetail.messages.map((msg: any, idx: number) => {
                            const isUser = msg.role === MessageRole.User || msg.role === MessageRole.UserAnswer;
                            return (
                              <div
                                key={msg.id || idx}
                                className={`flex gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                              >
                                {!isUser && (
                                  <div className="flex-shrink-0 mt-1">
                                    <AgentAvatar
                                      agentName={msg.agent || ''}
                                      size="small"
                                    />
                                  </div>
                                )}
                                <div className="max-w-[85%]">
                                  <MessageBubble
                                    message={msg}
                                    senderName={msg.agent || (isUser ? 'User' : 'Agent')}
                                    showToolCalls={false}
                                    position={isUser ? 'right' : 'left'}
                                  />
                                </div>
                              </div>
                            );
                          })}
                          <div ref={messagesEndRef} />
                        </div>
                      ) : (
                        <div className="text-zinc-500 dark:text-zinc-500 text-center py-8 text-sm">
                          {t('issueBoards.noMessages')}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 固定底部输入区域 */}
      {expandedBoardId && (
        <div className="flex-shrink-0 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-6 py-4">
          <div className="flex items-end gap-3 max-w-4xl mx-auto">
            <textarea
              ref={inputRef}
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={t('issueBoards.inputPlaceholder')}
              rows={1}
              className="flex-1 px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors resize-none overflow-hidden"
              style={{ minHeight: '40px', maxHeight: '120px' }}
            />
            <button
              onClick={handleSendMessage}
              disabled={!inputText.trim() || sending}
              className="flex items-center justify-center w-10 h-10 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors flex-shrink-0"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* 创建看板弹窗 */}
      {showCreateDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-xl w-[480px] max-h-[80vh] overflow-hidden flex flex-col border border-zinc-200 dark:border-zinc-800">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
                {t('issueBoards.createTitle')}
              </h3>
              <button
                onClick={() => {
                  setShowCreateDialog(false);
                  setCreateTitle('');
                  setCreateDescribe('');
                }}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  {t('issueBoards.boardTitle')} <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={createTitle}
                  onChange={e => setCreateTitle(e.target.value)}
                  placeholder={t('issueBoards.boardTitlePlaceholder')}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
                  autoFocus
                  onKeyDown={e => {
                    if (e.key === 'Enter' && createTitle.trim()) {
                      handleCreateBoard();
                    }
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  {t('issueBoards.boardDescribe')}
                </label>
                <textarea
                  value={createDescribe}
                  onChange={e => setCreateDescribe(e.target.value)}
                  placeholder={t('issueBoards.boardDescribePlaceholder')}
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-zinc-200 dark:border-zinc-800">
              <button
                onClick={() => {
                  setShowCreateDialog(false);
                  setCreateTitle('');
                  setCreateDescribe('');
                }}
                className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleCreateBoard}
                disabled={!createTitle.trim() || creating}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('common.create')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
