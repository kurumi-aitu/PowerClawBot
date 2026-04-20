import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { useT } from '@/context/LanguageContext';
import { Sparkles, MessageCircle } from 'lucide-react';
import ChatInput from '../chat/ChatInput';

export default function ChatView() {
  const { messages, setMessages, setJobs, setCurrentView, setIsChatDrawerOpen } = useApp();
  const [isChatting, setIsChatting] = useState(false);
  const [isGeneratingTask, setIsGeneratingTask] = useState(false);
  const t = useT();

  const handleSend = async (message: string) => {
    const newMessage = {
      id: Date.now(),
      role: 'user' as const,
      text: message,
      time: 'Now',
    };
    setMessages((prev) => [...prev, newMessage]);
    setIsChatting(true);

    // 模拟 AI 响应（实际应该调用 API）
    setTimeout(() => {
      const response = {
        id: Date.now() + 1,
        role: 'assistant' as const,
        text: t('chat.mockResponse'),
        time: 'Now',
      };
      setMessages((prev) => [...prev, response]);
      setIsChatting(false);
    }, 1000);
  };

  const handleGenerateWorkflow = async (message: string) => {
    const newMessage = {
      id: Date.now(),
      role: 'user' as const,
      text: message,
      time: 'Now',
    };
    setMessages((prev) => [...prev, newMessage]);
    setIsGeneratingTask(true);

    // 模拟生成工作流（实际应该调用 API）
    setTimeout(() => {
      const mockJobs = [
        {
          id: 'job_1',
          agent: '需求分析师 (Analyst)',
          iconName: 'Activity',
          title: '解析用户需求与意图拆解',
          status: 'completed' as const,
          time: new Date().toLocaleTimeString(),
          color: 'text-purple-400',
          bgColor: 'bg-purple-500/10',
          borderColor: 'border-purple-500/20',
          steps: [
            {
              id: 's1',
              desc: '读取用户输入',
              status: 'done' as const,
              log: '[INFO] 识别核心实体',
            },
            {
              id: 's2',
              desc: '提取约束条件',
              status: 'done' as const,
              log: '[INFO] 平台: Web, 技术栈: React',
            },
          ],
        },
      ];

      setJobs(mockJobs);
      const response = {
        id: Date.now() + 1,
        role: 'assistant' as const,
        text: t('chat.workflowGenerated', { count: mockJobs.length }),
        time: 'Now',
      };
      setMessages((prev) => [...prev, response]);
      setIsGeneratingTask(false);
      setCurrentView('jobs');
      setIsChatDrawerOpen(true);
    }, 2000);
  };

  const hasMessages = messages.length > 0;

  return (
    <div className="flex-1 flex flex-col items-center justify-center max-w-4xl mx-auto w-full px-6 pt-10 pb-10 relative">
      {/* 消息列表 */}
      <div className={`w-full flex flex-col overflow-y-auto custom-scrollbar ${hasMessages ? 'flex-1 justify-end pb-8' : 'flex-1 justify-center items-center'}`}>
        {hasMessages ? (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col mb-6 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] p-4 rounded-2xl text-base leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-indigo-100 dark:bg-indigo-600/20 text-indigo-900 dark:text-indigo-100 border border-indigo-200 dark:border-indigo-500/20 rounded-br-sm'
                    : 'bg-transparent text-zinc-800 dark:text-zinc-300'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))
        ) : (
          /* 中央水印提示 */
          <div className="flex flex-col items-center justify-center text-center select-none pointer-events-none">
            <div className="relative">
              <Sparkles className="w-16 h-16 text-indigo-500/10 absolute -top-8 -right-8" />
              <MessageCircle className="w-20 h-20 text-zinc-200 dark:text-zinc-800 mb-6" strokeWidth={1} />
            </div>
            <h2 className="text-2xl font-semibold text-zinc-300 dark:text-zinc-700 mb-3">
              {t('chat.welcomeMessage')}
            </h2>
            <p className="text-sm text-zinc-400 dark:text-zinc-600 max-w-md">
              {t('chat.placeholder')}
            </p>
          </div>
        )}
      </div>

      <ChatInput
        onSend={handleSend}
        onGenerateWorkflow={handleGenerateWorkflow}
        isLoading={isChatting}
        isGenerating={isGeneratingTask}
        size="large"
      />
    </div>
  );
}
