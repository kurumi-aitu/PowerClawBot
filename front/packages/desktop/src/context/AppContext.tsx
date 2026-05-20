import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import type { ViewType, Message, Job } from '@/types';

interface AppContextType {
  currentView: ViewType;
  setCurrentView: (view: ViewType) => void;
  isNavOpen: boolean;
  setIsNavOpen: (open: boolean) => void;
  toggleNav: () => void;
  isChatDrawerOpen: boolean;
  setIsChatDrawerOpen: (open: boolean) => void;
  toggleChatDrawer: () => void;
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  jobs: Job[];
  setJobs: React.Dispatch<React.SetStateAction<Job[]>>;
  initializeWelcomeMessage: (welcomeText: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentView, setCurrentView] = useState<ViewType>('chat');
  const [isNavOpen, setIsNavOpen] = useState(true);
  const [isChatDrawerOpen, setIsChatDrawerOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);

  const initializeWelcomeMessage = (welcomeText: string) => {
    if (!isInitialized) {
      setMessages([
        {
          id: 1,
          role: 'assistant',
          text: welcomeText,
          time: 'Just now',
        },
      ]);
      setIsInitialized(true);
    }
  };

  const toggleNav = () => setIsNavOpen(prev => !prev);
  const toggleChatDrawer = () => setIsChatDrawerOpen(prev => !prev);

  const value: AppContextType = {
    currentView,
    setCurrentView,
    isNavOpen,
    setIsNavOpen,
    toggleNav,
    isChatDrawerOpen,
    setIsChatDrawerOpen,
    toggleChatDrawer,
    messages,
    setMessages,
    jobs,
    setJobs,
    initializeWelcomeMessage,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextType {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
