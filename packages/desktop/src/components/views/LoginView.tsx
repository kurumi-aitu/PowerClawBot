import React, { useState, useEffect } from 'react';
import { Sparkles, User, Lock, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useUser } from '@/context';
import { useT } from '@/context/LanguageContext';
import { healthApi } from '@/services';

export default function LoginView() {
  const { login, register, isLoading: userLoading, getLastUsername, getRememberMe, initFromStorage } = useUser();
  const t = useT();
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isWaitingBackend, setIsWaitingBackend] = useState(true);
  const [backendCheckRetries, setBackendCheckRetries] = useState(0);

  // 检查后端服务是否启动
  useEffect(() => {
    let pollInterval: NodeJS.Timeout | null = null;
    let isMounted = true;

    const checkBackendHealth = async () => {
      console.log('[LoginView] 检查后端服务健康状态...');
      const result = await healthApi.check();

      if (!isMounted) return;

      if (result.success) {
        console.log('[LoginView] 后端服务已启动，时间:', result.timestamp);
        setIsWaitingBackend(false);

        // 后端启动成功，尝试使用现有token自动登录
        try {
          await initFromStorage();
        } catch (error) {
          console.error('[LoginView] 自动登录失败:', error);
        }

        // 加载上次登录的用户名和记住状态
        const lastUsername = getLastUsername();
        const rememberMeValue = getRememberMe();
        console.log('[LoginView] 初始化登录视图，上次登录用户名:', lastUsername, '记住状态:', rememberMeValue);

        if (lastUsername) {
          setUsername(lastUsername);
        }
        setRememberMe(rememberMeValue);

        // 清除轮询
        if (pollInterval) {
          clearInterval(pollInterval);
        }
      } else {
        console.log('[LoginView] 后端服务未响应，等待启动...');
        setBackendCheckRetries(prev => prev + 1);
      }
    };

    // 首次检查
    checkBackendHealth();

    // 设置轮询（每2秒检查一次）
    pollInterval = setInterval(checkBackendHealth, 2000);

    return () => {
      isMounted = false;
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }, [getLastUsername, getRememberMe, initFromStorage]);

  const resetForm = () => {
    setError('');
    setSuccess('');
    setPassword('');
    setConfirmPassword('');
  };

  const handleSwitchMode = () => {
    setIsRegister(!isRegister);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsLoading(true);

    try {
      if (isRegister) {
        if (password !== confirmPassword) {
          throw new Error(t('auth.passwordMismatch'));
        }
        await register({
          username,
          password,
        });
        setSuccess(t('auth.registerSuccess'));
        // 注册成功后切换到登录模式
        setTimeout(() => {
          setIsRegister(false);
          setSuccess('');
        }, 1500);
      } else {
        await login({
          username,
          password,
        }, rememberMe);
        // 登录成功，UserContext 会自动处理状态更新
      }
    } catch (err: any) {
      setError(err.message || (isRegister ? t('auth.registerFailed') : t('auth.loginFailed')));
    } finally {
      setIsLoading(false);
    }
  };

  const canSubmit = username && password && (!isRegister || confirmPassword);

  // 等待后端启动的加载界面
  if (isWaitingBackend) {
    return (
      <div
        className="flex h-screen w-full items-center justify-center bg-[#09090b] text-zinc-300 font-sans selection:bg-indigo-500/30"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div
          className="w-full max-w-sm p-10 bg-zinc-900/40 backdrop-blur-xl border border-zinc-800/80 rounded-[2rem] shadow-2xl"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <div className="flex flex-col items-center justify-center space-y-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-7 h-7 text-white" />
            </div>

            <div className="flex items-center space-x-3">
              <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
              <span className="text-zinc-300 text-base font-medium">等待后端服务启动...</span>
            </div>

            <div className="text-center space-y-2">
              <p className="text-sm text-zinc-500">
                正在连接后端服务，请稍候
              </p>
              <p className="text-xs text-zinc-600">
                重试次数: {backendCheckRetries}
              </p>
            </div>

            <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 animate-pulse" style={{ width: '100%' }}></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex h-screen w-full items-center justify-center bg-[#09090b] text-zinc-300 font-sans selection:bg-indigo-500/30"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      <div
        className="w-full max-w-sm p-10 bg-zinc-900/40 backdrop-blur-xl border border-zinc-800/80 rounded-[2rem] shadow-2xl"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div className="flex justify-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Sparkles className="w-7 h-7 text-white" />
          </div>
        </div>

        <h1 className="text-2xl font-semibold text-center text-zinc-100 mb-2">
          {t('auth.welcomeTitle')}
        </h1>
        <p className="text-center text-zinc-500 text-sm mb-10">
          {t('auth.welcomeSubtitle')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="relative flex items-center">
            <User className="absolute left-4 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder={t('auth.username')}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-zinc-950/60 border border-zinc-800/80 rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all text-zinc-200"
            />
          </div>

          <div className="relative flex items-center">
            <Lock className="absolute left-4 w-4 h-4 text-zinc-500" />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder={t('auth.password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-zinc-950/60 border border-zinc-800/80 rounded-xl py-3 pl-12 pr-10 text-sm focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all text-zinc-200"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {isRegister && (
            <div className="relative flex items-center">
              <Lock className="absolute left-4 w-4 h-4 text-zinc-500" />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder={t('auth.confirmPassword')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-zinc-950/60 border border-zinc-800/80 rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all text-zinc-200"
              />
            </div>
          )}

          {!isRegister && (
            <div className="flex items-center">
              <label className="flex items-center cursor-pointer group">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-zinc-700 bg-zinc-950/60 text-indigo-600 focus:ring-2 focus:ring-indigo-500/20 focus:ring-offset-0 cursor-pointer"
                />
                <span className="ml-2 text-sm text-zinc-400 group-hover:text-zinc-300 transition-colors">
                  {t('auth.rememberMe')}
                </span>
              </label>
            </div>
          )}

          {error && (
            <div className="text-red-400 text-sm text-center bg-red-500/10 border border-red-500/20 rounded-lg py-2">
              {error}
            </div>
          )}

          {success && (
            <div className="text-emerald-400 text-sm text-center bg-emerald-500/10 border border-emerald-500/20 rounded-lg py-2">
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || userLoading || !canSubmit}
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-xl transition-all shadow-lg shadow-indigo-900/20 mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {(isLoading || userLoading)
              ? isRegister
                ? t('auth.registering')
                : t('auth.loggingIn')
              : isRegister
                ? t('auth.registerButton')
                : t('auth.loginButton')}
          </button>

          <div className="text-center">
            <button
              type="button"
              onClick={handleSwitchMode}
              className="text-sm text-zinc-500 hover:text-indigo-400 transition-colors"
            >
              {isRegister ? t('auth.switchToLogin') : t('auth.switchToRegister')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
