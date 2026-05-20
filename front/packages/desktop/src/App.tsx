import React, { useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AppProvider } from './context/AppContext';
import { LanguageProvider } from './context/LanguageContext';
import { UserProvider, useUser } from './context/UserContext';
import { ChatProvider, useChat } from './context/ChatContext';
import { KnowledgeProvider } from './context/KnowledgeContext';
import { DialogProvider } from './components/common/DialogProvider';
import { useT } from './context/LanguageContext';
import LoginView from './components/views/LoginView';
import MainLayout from './components/layout/MainLayout';

function AppContent() {
  const { isLoggedIn, isLoading, initFromStorage, accessToken } = useUser();
  const { connect, disconnect } = useChat();
  const t = useT();

  useEffect(() => {
    // 初始化用户状态：从存储加载并尝试自动登录
    // 只在组件挂载时执行一次
    initFromStorage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 监听登录状态，登录后连接 WebSocket，登出后断开
  useEffect(() => {
    if (isLoggedIn && accessToken) {
      console.log('[App] User logged in, connecting to WebSocket...');
      connect(accessToken);
    } else {
      console.log('[App] User logged out, disconnecting from WebSocket...');
      disconnect();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, accessToken]);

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
                <DialogProvider>
                  <AppContent />
                </DialogProvider>
              </AppProvider>
            </KnowledgeProvider>
          </ChatProvider>
        </UserProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
