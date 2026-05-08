import React, { useState, useCallback, useEffect } from 'react';
import { getCurrentWindow } from '@/background/Window';
import { Sparkles, ExternalLink, Loader2 } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

interface CharacterInfo {
  id: string;
  name: string;
  description?: string;
  modelFile: string;
  icon?: string;
}

/**
 * 角色展示管理页面
 * 展示可用角色列表，点击打开独立窗口展示 Live2D 模型
 */
export const CharacterView: React.FC = () => {
  const t = useT();
  const [openingId, setOpeningId] = useState<string | null>(null);
  // 跟踪已打开的窗口标题，避免重复打开
  const [openedTitles] = useState<Set<string>>(new Set());
  // 角色列表状态
  const [characters, setCharacters] = useState<CharacterInfo[]>([]);
  const [loading, setLoading] = useState(true);

  // 从后端获取角色列表
  useEffect(() => {
    const loadCharacters = async () => {
      try {
        setLoading(true);
        // 调用后端 live2d/getCharacterList 接口
        const characterList = await window.backgroundApi.request<CharacterInfo[]>(
          'live2d/getCharacterList',
          []
        );
        console.log('[CharacterView] 获取到角色列表:', characterList);
        setCharacters(characterList);
      } catch (error) {
        console.error('[CharacterView] 获取角色列表失败:', error);
        // 如果获取失败，使用空数组
        setCharacters([]);
      } finally {
        setLoading(false);
      }
    };

    loadCharacters();
  }, []);

  const openCharacterWindow = useCallback(async (character: CharacterInfo) => {
    const windowTitle = `Live2D - ${character.name}`;

    // 检查是否已经打开了该角色窗口
    try {
      const currentWin = await getCurrentWindow();
      const existingWin = await currentWin.getWindowByTitle(windowTitle);
      if (existingWin) {
        await existingWin.show();
        return;
      }
    } catch {
      // 窗口不存在，继续创建
    }

    setOpeningId(character.id);

    try {
      const currentWin = await getCurrentWindow();

      // 构建窗口 URL
      // character.modelFile 已经是 character:// 协议格式，如：character://mao/mao_pro.model3.json
      let html: string;
      if (import.meta.env.DEV) {
        // 开发模式：加载开发服务器 URL
        html = `${window.location.origin}/character.html?model=${encodeURIComponent(character.modelFile)}`;
      } else {
        // 生产模式：加载打包后的文件
        html = `character.html?model=${encodeURIComponent(character.modelFile)}`;
      }

      // 创建新窗口：透明背景、无边框、可调整大小
      await currentWin.newWindow(html, windowTitle, 500, 700, {
        transparent: true,
        frame: false,
        resizable: true,
        alwaysOnTop: true,
        skipTaskbar: false,
      }, {
        contextIsolation: true,
        nodeIntegration: true,
        webSecurity: false,
      });

      openedTitles.add(windowTitle);
    } catch (err) {
      console.error('打开角色窗口失败:', err);
    } finally {
      setOpeningId(null);
    }
  }, [openedTitles]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-zinc-50 dark:bg-[#09090b]">
      {/* 顶部标题 */}
      <div className="px-8 py-6 border-b border-zinc-200 dark:border-zinc-800/50 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {t('nav.character')}
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              管理和展示 Live2D 角色模型
            </p>
          </div>
        </div>
      </div>

      {/* 角色列表 */}
      <div className="flex-1 overflow-y-auto p-8">
        {loading ? (
          // 加载中状态
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <Loader2 className="w-8 h-8 mx-auto mb-4 animate-spin text-indigo-500" />
              <p className="text-sm text-zinc-500 dark:text-zinc-400">加载角色列表中...</p>
            </div>
          </div>
        ) : characters.length === 0 ? (
          // 空状态
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <Sparkles className="w-12 h-12 mx-auto mb-4 text-zinc-300 dark:text-zinc-700" />
              <p className="text-base font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                暂无可用角色
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                请在 public/character 目录下添加 Live2D 模型
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {characters.map((character) => (
            <div
              key={character.id}
              className="group relative bg-white dark:bg-zinc-900/60 rounded-2xl border border-zinc-200 dark:border-zinc-800/50 hover:border-indigo-300 dark:hover:border-indigo-500/30 shadow-sm hover:shadow-md transition-all overflow-hidden"
            >
              {/* 角色预览区 */}
              <div className="h-48 bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-500/5 dark:to-purple-500/5 flex items-center justify-center">
                <span className="text-6xl">{character.icon || '🎭'}</span>
              </div>

              {/* 角色信息 */}
              <div className="p-5">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                  {character.name}
                </h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4 line-clamp-2">
                  {character.description || `Live2D 角色模型 - ${character.id}`}
                </p>

                {/* 打开按钮 */}
                <button
                  onClick={() => openCharacterWindow(character)}
                  disabled={openingId === character.id}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:bg-indigo-400 text-white text-sm font-medium transition-colors"
                >
                  {openingId === character.id ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      打开中...
                    </>
                  ) : (
                    <>
                      <ExternalLink className="w-4 h-4" />
                      打开展示
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}

          {/* 添加更多角色提示 */}
          <div className="flex items-center justify-center h-[300px] rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-600">
            <div className="text-center">
              <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">添加更多模型到 character 目录</p>
            </div>
          </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CharacterView;
