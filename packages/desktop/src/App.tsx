import React, { useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AppProvider } from './context/AppContext';
import { LanguageProvider } from './context/LanguageContext';
import { UserProvider, useUser } from './context/UserContext';
import { ChatProvider } from './context/ChatContext';
import { KnowledgeProvider } from './context/KnowledgeContext';
import { useT } from './context/LanguageContext';
import LoginView from './components/views/LoginView';
import MainLayout from './components/layout/MainLayout';

function AppContent() {
  const { isLoggedIn, isLoading, initFromStorage } = useUser();
  const t = useT();

  useEffect(() => {
    // 初始化用户状态：从存储加载并尝试自动登录
    // 只在组件挂载时执行一次
    initFromStorage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#09090b] text-zinc-300">
        <div className="text-center">
          <div className="mb-4 animate-pulse text-4xl">⚡</div>
          <div>{t('common.loading')}</div>
        </div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return <LoginView />;
  }

  return <MainLayout />;
}

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <UserProvider>
          <ChatProvider>
            <KnowledgeProvider>
              <AppProvider>
                <AppContent />
              </AppProvider>
            </KnowledgeProvider>
          </ChatProvider>
        </UserProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
