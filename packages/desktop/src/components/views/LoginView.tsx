import React, { useState } from 'react';
import { Sparkles, User, Lock } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useT } from '@/context/LanguageContext';

export default function LoginView() {
  const { login } = useAuth();
  const t = useT();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await login(username, password);
    } catch (err: any) {
      setError(err.message || t('auth.loginFailed'));
    } finally {
      setIsLoading(false);
    }
  };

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

        <form onSubmit={handleLogin} className="space-y-5">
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
              type="password"
              placeholder={t('auth.password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-zinc-950/60 border border-zinc-800/80 rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all text-zinc-200"
            />
          </div>

          {error && (
            <div className="text-red-400 text-sm text-center bg-red-500/10 border border-red-500/20 rounded-lg py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || !username || !password}
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-xl transition-all shadow-lg shadow-indigo-900/20 mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? t('auth.loggingIn') : t('auth.loginButton')}
          </button>
        </form>
      </div>
    </div>
  );
}
