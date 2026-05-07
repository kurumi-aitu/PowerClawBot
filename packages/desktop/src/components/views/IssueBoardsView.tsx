import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ClipboardList, ChevronDown, ChevronRight, MessageSquare, Users, Loader2,
  RefreshCw, Plus, X, UserPlus, Send, PanelRightOpen, PanelRightClose
} from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { useChat } from '@/context/ChatContext';
import { issuesApi, type IssueBoardSummary, type IssueBoardDetail } from '@/services';
import { MessageRole } from '@xyxandwxx/common/enums';
import type { RunAgentInfo, DocumentInfo } from '@xyxandwxx/common';
import { useToast } from '@/components/common/Toast/useToast';
import MessageBubble from '../chat/MessageBubble';
import AgentAvatar from '../chat/AgentAvatar';
import SendMessageDialog from '../modals/SendMessageDialog';
import AddSubscriberDialog from '../modals/AddSubscriberDialog';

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

  // 订阅者侧边面板：当前打开的看板 ID
  const [subscriberPanelBoardId, setSubscriberPanelBoardId] = useState<string | null>(null);

  // 创建看板弹窗状态
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createDescribe, setCreateDescribe] = useState('');
  const [creating, setCreating] = useState(false);

  // 发送消息弹窗状态
  const [sendMessageBoardId, setSendMessageBoardId] = useState<string | null>(null);
  const [sendMessageBoardTitle, setSendMessageBoardTitle] = useState('');

  // 添加订阅者弹窗状态
  const [addSubscriberBoardId, setAddSubscriberBoardId] = useState<string | null>(null);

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

  // 切换订阅者侧边面板
  const toggleSubscriberPanel = (boardId: string) => {
    setSubscriberPanelBoardId(prev => prev === boardId ? null : boardId);
  };

  // 选择订阅者过滤消息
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
  const handleSendMessage = async (message: string, documents: DocumentInfo[]) => {
    if (!sendMessageBoardId) return;
    const transport = getTransport();
    if (!transport) return;

    try {
      await transport.request('messageChannel/fromIssueBoardMessage', [message, sendMessageBoardId, documents]);
      toast.success(t('issueBoards.sendSuccess'));
      if (expandedBoardId === sendMessageBoardId) {
        loadBoardDetail(sendMessageBoardId, selectedSubscriber || undefined);
      }
    } catch (error) {
      console.error('[IssueBoards] Failed to send message:', error);
      toast.error(t('issueBoards.sendFailed'));
      throw error;
    }
  };

  // 打开发送消息弹窗
  const handleOpenSendMessage = (boardId: string, boardTitle: string) => {
    setSendMessageBoardId(boardId);
    setSendMessageBoardTitle(boardTitle);
  };

  // 打开添加订阅者弹窗
  const handleOpenAddSubscriber = (boardId: string) => {
    setAddSubscriberBoardId(boardId);
  };

  const getBoardById = (boardId: string) => boards.find(b => b.issueBoardId === boardId);

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [boardDetail?.messages]);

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

      {/* 看板列表区域 */}
      <div className="flex-1 overflow-hidden px-8 pb-4">
        {loading && boards.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
          </div>
        ) : boards.length === 0 ? (
          <div className="text-zinc-500 dark:text-zinc-500 text-center py-10">
            {t('issueBoards.noBoards')}
          </div>
        ) : (
          <div className="h-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 auto-rows-fr">
            {boards.map(board => {
              const isExpanded = expandedBoardId === board.issueBoardId;
              const isSubscriberPanelOpen = subscriberPanelBoardId === board.issueBoardId;
              const subscribers = board.subscribes || [];

              return (
                <div
                  key={board.issueBoardId}
                  className={`bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-xl overflow-hidden transition-all relative flex flex-col ${isExpanded ? 'ring-1 ring-indigo-500/30' : ''}`}
                >
                  {/* 看板头部 */}
                  <div className="flex items-center flex-shrink-0">
                    <button
                      onClick={() => toggleBoard(board.issueBoardId)}
                      className="flex-1 px-5 py-4 flex items-center gap-4 hover:bg-zinc-200/80 dark:hover:bg-zinc-900/70 transition-colors text-left"
                    >
                      {isExpanded ? (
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

                    {/* 头部右侧操作按钮 */}
                    <div className="flex items-center gap-0.5 pr-3">
                      <button
                        onClick={() => toggleSubscriberPanel(board.issueBoardId)}
                        className={`p-1.5 rounded transition-colors ${
                          isSubscriberPanelOpen
                            ? 'text-indigo-500 bg-indigo-500/10'
                            : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                        }`}
                        title={t('issueBoards.subscribers')}
                      >
                        {isSubscriberPanelOpen ? (
                          <PanelRightClose className="w-4 h-4" />
                        ) : (
                          <PanelRightOpen className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 展开区域 */}
                  {isExpanded && (
                    <div className="border-t border-zinc-300 dark:border-zinc-800 flex flex-col flex-1 min-h-0">
                      {/* 操作栏 */}
                      <div className="px-5 py-2.5 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/50 flex-shrink-0">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleViewAll(board.issueBoardId)}
                            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                              selectedSubscriber === null
                                ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                                : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-transparent'
                            }`}
                          >
                            {t('issueBoards.allMessages')}
                          </button>
                          {selectedSubscriber && (
                            <span className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                              <AgentAvatar agentName={selectedSubscriber} size="tiny" />
                              {selectedSubscriber}
                              <button
                                onClick={() => handleViewAll(board.issueBoardId)}
                                className="ml-0.5 p-0.5 rounded hover:bg-indigo-500/20 transition-colors"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleOpenSendMessage(board.issueBoardId, board.title)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded text-xs text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {t('issueBoards.sendMessage')}
                          </button>
                          <button
                            onClick={() => handleOpenAddSubscriber(board.issueBoardId)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded text-xs text-indigo-500 hover:bg-indigo-500/10 transition-colors"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            {t('issueBoards.addSubscribe')}
                          </button>
                        </div>
                      </div>

                      {/* 消息列表 */}
                      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 min-h-0">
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
                                      <AgentAvatar agentName={msg.agent || ''} size="small" />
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

                  {/* 订阅者侧边面板 */}
                  {isSubscriberPanelOpen && (
                    <div className="absolute top-0 right-0 h-full w-64 bg-white dark:bg-zinc-900 border-l border-zinc-300 dark:border-zinc-700 shadow-lg z-10 flex flex-col rounded-r-xl overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex-shrink-0">
                        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          {t('issueBoards.subscribers')}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleOpenAddSubscriber(board.issueBoardId)}
                            className="p-1 rounded text-indigo-500 hover:bg-indigo-500/10 transition-colors"
                            title={t('issueBoards.addSubscribe')}
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setSubscriberPanelBoardId(null)}
                            className="p-1 rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto custom-scrollbar py-2">
                        {subscribers.length === 0 ? (
                          <div className="text-center py-6 text-xs text-zinc-500 dark:text-zinc-400">
                            {t('issueBoards.noSubscribers')}
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <button
                              onClick={() => {
                                handleViewAll(board.issueBoardId);
                                if (!isExpanded) toggleBoard(board.issueBoardId);
                              }}
                              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                                selectedSubscriber === null && isExpanded
                                  ? 'bg-indigo-500/10 text-indigo-500'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <MessageSquare className="w-4 h-4 flex-shrink-0" />
                              <span className="flex-1 text-left truncate">{t('issueBoards.allMessages')}</span>
                            </button>

                            {subscribers.map((sub: RunAgentInfo) => (
                              <div key={`${sub.type}-${sub.name}`} className="flex items-center group/sub">
                                <button
                                  onClick={() => {
                                    if (!isExpanded) toggleBoard(board.issueBoardId);
                                    setTimeout(() => handleSelectSubscriber(board.issueBoardId, sub.name), 50);
                                  }}
                                  className={`flex-1 flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                                    selectedSubscriber === sub.name && isExpanded
                                      ? 'bg-indigo-500/10 text-indigo-500'
                                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                  }`}
                                >
                                  <AgentAvatar agentName={sub.name} size="small" />
                                  <span className="flex-1 text-left truncate">{sub.name}</span>
                                  <span className="text-[10px] text-zinc-400 dark:text-zinc-500 flex-shrink-0">
                                    {sub.type === 'group' ? t('issueBoards.group') : t('issueBoards.agent')}
                                  </span>
                                </button>
                                <button
                                  onClick={() => handleRemoveSubscribe(board.issueBoardId, sub.name, sub.type as 'agent' | 'group')}
                                  className="p-1 mr-1 rounded text-zinc-300 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover/sub:opacity-100 transition-all"
                                  title={t('issueBoards.removeSubscribe')}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 创建看板弹窗 */}
      {showCreateDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-xl w-[480px] max-h-[80vh] overflow-hidden flex flex-col border border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
                {t('issueBoards.createTitle')}
              </h3>
              <button
                onClick={() => { setShowCreateDialog(false); setCreateTitle(''); setCreateDescribe(''); }}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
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
                  onKeyDown={e => { if (e.key === 'Enter' && createTitle.trim()) handleCreateBoard(); }}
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
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-zinc-200 dark:border-zinc-800">
              <button
                onClick={() => { setShowCreateDialog(false); setCreateTitle(''); setCreateDescribe(''); }}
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

      {/* 发送消息弹窗 */}
      <SendMessageDialog
        isOpen={sendMessageBoardId !== null}
        onClose={() => setSendMessageBoardId(null)}
        onSend={handleSendMessage}
        boardTitle={sendMessageBoardTitle}
      />

      {/* 添加订阅者弹窗 */}
      <AddSubscriberDialog
        isOpen={addSubscriberBoardId !== null}
        onClose={() => setAddSubscriberBoardId(null)}
        onAdd={async (name, type) => {
          if (addSubscriberBoardId) {
            await handleAddSubscribe(addSubscriberBoardId, name, type);
          }
        }}
        existingSubscribers={
          addSubscriberBoardId
            ? getBoardById(addSubscriberBoardId)?.subscribes || []
            : []
        }
      />
    </div>
  );
}
