import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ClipboardList, ChevronDown, ChevronRight, MessageSquare, Users, Loader2, RefreshCw } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { useChat } from '@/context/ChatContext';
import { issuesApi, type IssueBoardSummary, type IssueBoardDetail } from '@/services';
import { MessageRole } from '@xyxandwxx/common/enums';
import type { RunAgentInfo } from '@xyxandwxx/common';
import MessageBubble from '../chat/MessageBubble';
import AgentAvatar from '../chat/AgentAvatar';

export default function IssueBoardsView() {
  const t = useT();
  const { sessionId, getTransport } = useChat();

  const [boards, setBoards] = useState<IssueBoardSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedBoardId, setExpandedBoardId] = useState<string | null>(null);
  const [selectedSubscriber, setSelectedSubscriber] = useState<string | null>(null);
  const [boardDetail, setBoardDetail] = useState<IssueBoardDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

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
      // 如果当前正在查看该看板，刷新消息
      if (expandedBoardId === data.issueBoardId) {
        loadBoardDetail(data.issueBoardId, selectedSubscriber || undefined);
      }
      // 更新看板列表中的消息计数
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

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [boardDetail?.messages]);

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
          <ClipboardList className="w-6 h-6 text-indigo-400" />
          {t('issueBoards.title')}
        </h2>
        <button
          onClick={loadBoards}
          disabled={loading}
          className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading && boards.length === 0 ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
        </div>
      ) : boards.length === 0 ? (
        <div className="text-zinc-500 dark:text-zinc-500 text-center py-10">
          {t('issueBoards.noBoards')}
        </div>
      ) : (
        <div className="space-y-3">
          {boards.map(board => (
            <div
              key={board.issueBoardId}
              className="bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-xl overflow-hidden transition-all"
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
                  {/* 订阅者列表 */}
                  <div className="px-5 py-3 flex items-center gap-2 flex-wrap border-b border-zinc-200 dark:border-zinc-800/50">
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
                      <button
                        key={`${sub.type}-${sub.name}`}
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
                    ))}
                  </div>

                  {/* 消息列表 */}
                  <div className="max-h-96 overflow-y-auto custom-scrollbar p-4">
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
  );
}
