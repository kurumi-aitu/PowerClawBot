/**
 * Context 使用示例
 *
 * 这个文件展示了如何在 React 组件中使用新创建的 Context
 */

import React, { useEffect } from 'react';
import { useUser } from '../context/UserContext';
import { useChat } from '../context/ChatContext';

// ==================== 用户管理示例 ====================

export function UserExample() {
  const { user, isLoggedIn, login, logout } = useUser();

  const handleLogin = async () => {
    try {
      await login({
        username: 'test@example.com',
        password: 'password123'
      }, true); // remember = true
      console.log('登录成功');
    } catch (error) {
      console.error('登录失败:', error);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      console.log('登出成功');
    } catch (error) {
      console.error('登出失败:', error);
    }
  };

  return (
    <div>
      <h2>用户管理示例</h2>
      {isLoggedIn ? (
        <>
          <p>欢迎, {user?.username}!</p>
          <p>角色: {user?.role}</p>
          <button onClick={handleLogout}>登出</button>
        </>
      ) : (
        <button onClick={handleLogin}>登录</button>
      )}
    </div>
  );
}

// ==================== 聊天管理示例 ====================

export function ChatExample() {
  const {
    isConnected,
    isLoading,
    currentMessages,
    agents,
    connect,
    disconnect,
    sendMessage,
    startNewSession
  } = useChat();

  const { accessToken } = useUser();

  useEffect(() => {
    // 组件挂载时自动连接
    if (accessToken && !isConnected) {
      connect(accessToken);
    }

    // 组件卸载时断开连接
    return () => {
      disconnect();
    };
  }, [accessToken]);

  const handleSendMessage = async () => {
    try {
      await sendMessage('你好，这是一条测试消息');
      console.log('消息发送成功');
    } catch (error) {
      console.error('消息发送失败:', error);
    }
  };

  const handleNewSession = async () => {
    try {
      await startNewSession();
      console.log('新会话创建成功');
    } catch (error) {
      console.error('创建新会话失败:', error);
    }
  };

  return (
    <div>
      <h2>聊天管理示例</h2>
      <div>
        <p>连接状态: {isConnected ? '已连接' : '未连接'}</p>
        <p>加载状态: {isLoading ? '正在加载...' : '空闲'}</p>
        <p>消息数量: {currentMessages.length}</p>
        <p>智能体数量: {agents.length}</p>
      </div>

      <div>
        <h3>智能体列表:</h3>
        <ul>
          {agents.map(agent => (
            <li key={agent.name}>
              {agent.name} - {agent.description}
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3>消息列表:</h3>
        <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
          {currentMessages.map(msg => (
            <div key={msg.id} style={{ marginBottom: '10px', padding: '10px', border: '1px solid #ccc' }}>
              <div><strong>{msg.role}</strong></div>
              <div>{msg.content}</div>
              <div style={{ fontSize: '12px', color: '#666' }}>
                {new Date(msg.timestamp).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <button onClick={handleSendMessage} disabled={!isConnected || isLoading}>
          发送测试消息
        </button>
        <button onClick={handleNewSession} disabled={!isConnected}>
          创建新会话
        </button>
      </div>
    </div>
  );
}

// ==================== 综合示例 ====================

export function CombinedExample() {
  return (
    <div style={{ padding: '20px' }}>
      <h1>Context 使用综合示例</h1>

      <div style={{ marginBottom: '40px' }}>
        <UserExample />
      </div>

      <div style={{ marginBottom: '40px' }}>
        <ChatExample />
      </div>
    </div>
  );
}

export default CombinedExample;
