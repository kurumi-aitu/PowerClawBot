import React, { useState, KeyboardEvent } from 'react';
import { Paperclip, Send, Loader2, Sparkles } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

interface ChatInputProps {
  onSend: (message: string) => void;
  onGenerateWorkflow?: (message: string) => void;
  disabled?: boolean;
  isLoading?: boolean;
  isGenerating?: boolean;
  size?: 'small' | 'large';
}

export default function ChatInput({
  onSend,
  onGenerateWorkflow,
  disabled = false,
  isLoading = false,
  isGenerating = false,
  size = 'large',
}: ChatInputProps) {
  const [inputText, setInputText] = useState('');
  const t = useT();

  const handleSend = () => {
    if (!inputText.trim() || disabled || isLoading) return;
    onSend(inputText);
    setInputText('');
  };

  const handleGenerateWorkflow = () => {
    if (!inputText.trim() || disabled || isGenerating || !onGenerateWorkflow) return;
    onGenerateWorkflow(inputText);
    setInputText('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col gap-2 w-full">
      <div
        className={`relative w-full ${
          size === 'large' ? 'bg-zinc-100 dark:bg-zinc-900/50' : 'bg-zinc-200 dark:bg-zinc-900'
        } border border-zinc-300 dark:border-zinc-800/80 rounded-2xl p-2 focus-within:border-indigo-400 dark:focus-within:border-indigo-500/50 focus-within:ring-1 focus-within:ring-indigo-500/20 transition-all shadow-xl shadow-black/20 backdrop-blur-md`}
      >
        <div className="flex items-end gap-2">
          <button className="p-3 text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors shrink-0">
            <Paperclip className="w-5 h-5" />
          </button>

          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('chat.placeholder')}
            disabled={disabled}
            className={`flex-1 bg-transparent border-none focus:outline-none resize-none custom-scrollbar py-3 text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 dark:placeholder-zinc-600 ${
              size === 'large'
                ? 'text-lg min-h-[60px] max-h-48'
                : 'text-sm min-h-[44px] max-h-32'
            }`}
            rows={1}
          />

          <button
            onClick={handleSend}
            disabled={disabled || isLoading || !inputText.trim()}
            className={`p-3 rounded-xl shrink-0 transition-all duration-300 ${
              inputText.trim()
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/50 dark:shadow-indigo-900/50 scale-100'
                : 'bg-zinc-300 dark:bg-zinc-800/50 text-zinc-500 dark:text-zinc-600 scale-95'
            } disabled:opacity-50`}
          >
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {onGenerateWorkflow && (
        <div className="flex gap-2 px-2 mt-1">
          <button
            onClick={handleGenerateWorkflow}
            disabled={disabled || isGenerating || !inputText.trim()}
            className="text-xs font-medium text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 bg-indigo-100 dark:bg-indigo-500/10 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-500/20 hover:bg-indigo-200 dark:hover:bg-indigo-500/20 hover:text-indigo-800 dark:hover:text-indigo-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {t('chat.generateWorkflow')}
          </button>
        </div>
      )}
    </div>
  );
}
