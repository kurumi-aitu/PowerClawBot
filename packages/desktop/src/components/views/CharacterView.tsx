import React, { useState, useCallback, useEffect } from 'react';
import { getCurrentWindow } from '@/background/Window';
import { Sparkles, ExternalLink, Loader2, Settings, X } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

interface CharacterInfo {
  id: string;
  name: string;
  description?: string;
  modelFile: string;
  icon?: string;
}

interface ModelAgentConfig {
  userName: string;
  modelName: string;
  agentName: string;
  isGroup: boolean;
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
  // 配置弹窗状态
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [currentCharacter, setCurrentCharacter] = useState<CharacterInfo | null>(null);
  const [agentName, setAgentName] = useState('');
  const [isGroup, setIsGroup] = useState(false);
  // 当前用户名（TODO: 从实际登录状态获取）
  const [userName] = useState('default_user');
  // 模型配置
  const [modelConfigs, setModelConfigs] = useState<Map<string, ModelAgentConfig>>(new Map());

  // 从后端获取角色列表和配置
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);

        // 加载角色列表
        const characterList = await window.backgroundApi.request<CharacterInfo[]>(
          'live2d/getCharacterList',
          []
        );
        setCharacters(characterList);

        // 加载用户的模型配置
        const configs = await window.backgroundApi.request<ModelAgentConfig[]>(
          'live2d/getUserModelConfigs',
          [userName]
        );
        const configMap = new Map<string, ModelAgentConfig>();
        configs.forEach(config => {
          configMap.set(config.modelName, config);
        });
        setModelConfigs(configMap);
      } catch (error) {
        console.error('[CharacterView] 加载数据失败:', error);
        setCharacters([]);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [userName]);

  // 打开配置弹窗
  const openConfigModal = useCallback((character: CharacterInfo) => {
    setCurrentCharacter(character);
    const config = modelConfigs.get(character.id);
    if (config) {
      setAgentName(config.agentName);
      setIsGroup(config.isGroup);
    } else {
      setAgentName('');
      setIsGroup(false);
    }
    setConfigModalOpen(true);
  }, [modelConfigs]);

  // 保存配置
  const saveConfig = useCallback(async () => {
    if (!currentCharacter || !agentName.trim()) {
      return;
    }

    try {
      await window.backgroundApi.request(
        'live2d/setModelAgentConfig',
        [userName, currentCharacter.id, agentName.trim(), isGroup]
      );

      // 更新本地配置
      const newConfig: ModelAgentConfig = {
        userName,
        modelName: currentCharacter.id,
        agentName: agentName.trim(),
        isGroup
      };
      setModelConfigs(prev => {
        const newMap = new Map(prev);
        newMap.set(currentCharacter.id, newConfig);
        return newMap;
      });

      setConfigModalOpen(false);
    } catch (error) {
      console.error('[CharacterView] 保存配置失败:', error);
    }
  }, [currentCharacter, agentName, isGroup, userName]);

  // 删除配置
  const deleteConfig = useCallback(async () => {
    if (!currentCharacter) {
      return;
    }

    try {
      await window.backgroundApi.request(
        'live2d/deleteModelAgentConfig',
        [userName, currentCharacter.id]
      );

      // 更新本地配置
      setModelConfigs(prev => {
        const newMap = new Map(prev);
        newMap.delete(currentCharacter.id);
        return newMap;
      });

      setConfigModalOpen(false);
    } catch (error) {
      console.error('[CharacterView] 删除配置失败:', error);
    }
  }, [currentCharacter, userName]);

  const openCharacterWindow = useCallback(async (character: CharacterInfo) => {
    const windowTitle = `Live2D - ${character.name}`;

    // 检查窗口是否已存在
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
      const html = import.meta.env.DEV
        ? `${window.location.origin}/character.html?model=${encodeURIComponent(character.modelFile)}`
        : `character.html?model=${encodeURIComponent(character.modelFile)}`;

      // 创建新窗口
      await currentWin.newWindow(html, windowTitle, 500, 700, {
        transparent: true,
        frame: false,
        resizable: true,
        alwaysOnTop: true,
        skipTaskbar: false,
      });

      openedTitles.add(windowTitle);
    } catch (err) {
      console.error('[CharacterView] 打开窗口失败:', err);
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
            {characters.map((character) => {
              const config = modelConfigs.get(character.id);
              return (
            <div
              key={character.id}
              className="group relative bg-white dark:bg-zinc-900/60 rounded-2xl border border-zinc-200 dark:border-zinc-800/50 hover:border-indigo-300 dark:hover:border-indigo-500/30 shadow-sm hover:shadow-md transition-all overflow-hidden"
            >
              {/* 角色预览区 */}
              <div className="h-48 bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-500/5 dark:to-purple-500/5 flex items-center justify-center relative">
                <span className="text-6xl">{character.icon || '🎭'}</span>
                {/* 配置按钮 */}
                <button
                  onClick={() => openConfigModal(character)}
                  className="absolute top-3 right-3 p-2 rounded-lg bg-white/80 dark:bg-zinc-800/80 hover:bg-white dark:hover:bg-zinc-800 backdrop-blur-sm transition-colors"
                  title="配置智能体绑定"
                >
                  <Settings className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
                </button>
              </div>

              {/* 角色信息 */}
              <div className="p-5">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                  {character.name}
                </h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-2 line-clamp-2">
                  {character.description || `Live2D 角色模型 - ${character.id}`}
                </p>

                {/* 显示绑定的智能体 */}
                {config && (
                  <div className="mb-3 px-3 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20">
                    <div className="text-xs text-indigo-600 dark:text-indigo-400">
                      {config.isGroup ? '智能体组' : '智能体'}: {config.agentName}
                    </div>
                  </div>
                )}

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
              );
            })}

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

      {/* 配置弹窗 */}
      {configModalOpen && currentCharacter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-md mx-4 border border-zinc-200 dark:border-zinc-800">
            {/* 弹窗标题 */}
            <div className="flex items-center justify-between p-6 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                配置智能体绑定
              </h3>
              <button
                onClick={() => setConfigModalOpen(false)}
                className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5 text-zinc-500" />
              </button>
            </div>

            {/* 弹窗内容 */}
            <div className="p-6 space-y-4">
              {/* 模型名称 */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  模型名称
                </label>
                <div className="px-4 py-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100">
                  {currentCharacter.name}
                </div>
              </div>

              {/* 智能体名称 */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  智能体/智能体组名称
                </label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  placeholder="输入智能体或智能体组的名称"
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* 类型选择 */}
              <div>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isGroup}
                    onChange={(e) => setIsGroup(e.target.checked)}
                    className="w-5 h-5 rounded border-zinc-300 dark:border-zinc-600 text-indigo-500 focus:ring-2 focus:ring-indigo-500"
                  />
                  <span className="text-sm text-zinc-700 dark:text-zinc-300">
                    这是一个智能体组
                  </span>
                </label>
              </div>
            </div>

            {/* 弹窗底部按钮 */}
            <div className="flex items-center gap-3 p-6 border-t border-zinc-200 dark:border-zinc-800">
              {modelConfigs.has(currentCharacter.id) && (
                <button
                  onClick={deleteConfig}
                  className="px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-medium transition-colors"
                >
                  删除绑定
                </button>
              )}
              <div className="flex-1"></div>
              <button
                onClick={() => setConfigModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-sm font-medium transition-colors"
              >
                取消
              </button>
              <button
                onClick={saveConfig}
                disabled={!agentName.trim()}
                className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:bg-indigo-400 text-white text-sm font-medium transition-colors"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CharacterView;
