import React, { useState, useEffect } from 'react';
import { Sparkles, User, Lock, Eye, EyeOff } from 'lucide-react';
import { useUser } from '@/context';
import { useT } from '@/context/LanguageContext';
import { authService } from '@/services/auth';

export default function LoginView() {
  const { login, register, isLoading: userLoading } = useUser();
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

  // 初始化：加载上次登录的用户名和记住状态
  useEffect(() => {
    const lastUsername = authService.getLastUsername();
    const rememberMeValue = authService.getRememberMe();
    console.log('[LoginView] 初始化登录视图，上次登录用户名:', lastUsername, '记住状态:', rememberMeValue);

    if (lastUsername) {
      setUsername(lastUsername);
    }
    setRememberMe(rememberMeValue);
  }, []);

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
