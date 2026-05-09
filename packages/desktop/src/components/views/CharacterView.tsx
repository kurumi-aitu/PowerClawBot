import React, { useState, useCallback, useEffect, useRef } from 'react';
import { getCurrentWindow } from '@/background/Window';
import { Sparkles, ExternalLink, Loader2, Settings, X, Bot, Users, Search } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { agentsApi, agentGroupsApi } from '@/services';
import type { IAgent } from '@xyxandwxx/common';
import type { AgentGroup } from '@xyxandwxx/common';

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
  // 跟踪当前是否有打开的 Live2D 窗口（从后端获取）
  const [hasOpenWindow, setHasOpenWindow] = useState(false);
  // 角色列表状态
  const [characters, setCharacters] = useState<CharacterInfo[]>([]);
  const [loading, setLoading] = useState(true);
  // 配置弹窗状态
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [currentCharacter, setCurrentCharacter] = useState<CharacterInfo | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<{ type: 'agent' | 'group'; name: string } | null>(null);
  // 当前用户名（TODO: 从实际登录状态获取）
  const [userName] = useState('default_user');
  // 模型配置
  const [modelConfigs, setModelConfigs] = useState<Map<string, ModelAgentConfig>>(new Map());
  // 智能体和智能体组列表
  const [agents, setAgents] = useState<IAgent[]>([]);
  const [groups, setGroups] = useState<AgentGroup[]>([]);
  // 搜索下拉框状态
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [selectedSearchIndex, setSelectedSearchIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchDropdownRef = useRef<HTMLDivElement>(null);
  const selectedSearchItemRef = useRef<HTMLButtonElement>(null);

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

        // 加载智能体和智能体组列表
        const [agentsRes, groupsRes] = await Promise.all([
          agentsApi.getAll(),
          agentGroupsApi.getAll(),
        ]);
        if (agentsRes.success && agentsRes.data) {
          setAgents(agentsRes.data);
        }
        if (groupsRes.success && groupsRes.data) {
          setGroups(groupsRes.data);
        }

        // 检查是否已有窗口打开
        const hasWindow = await window.backgroundApi.request<boolean>(
          'live2d/hasOpenWindow',
          []
        );
        setHasOpenWindow(hasWindow);
      } catch (error) {
        console.error('[CharacterView] 加载数据失败:', error);
        setCharacters([]);
      } finally {
        setLoading(false);
      }
    };

    loadData();

    // 定期检查窗口状态
    const checkInterval = setInterval(async () => {
      try {
        const hasWindow = await window.backgroundApi.request<boolean>(
          'live2d/hasOpenWindow',
          []
        );
        setHasOpenWindow(hasWindow);
      } catch (error) {
        console.error('[CharacterView] 检查窗口状态失败:', error);
      }
    }, 2000); // 每2秒检查一次

    return () => clearInterval(checkInterval);
  }, [userName]);

  // 打开配置弹窗
  const openConfigModal = useCallback((character: CharacterInfo) => {
    setCurrentCharacter(character);
    const config = modelConfigs.get(character.id);
    if (config) {
      setSelectedAgent({ type: config.isGroup ? 'group' : 'agent', name: config.agentName });
    } else {
      setSelectedAgent(null);
    }
    setSearchQuery('');
    setShowSearchDropdown(false);
    setConfigModalOpen(true);
  }, [modelConfigs]);

  // 过滤搜索结果
  const filteredSearchItems = (() => {
    const query = searchQuery.toLowerCase();
    const filteredAgents = agents
      .filter(
        (a) =>
          a.name.toLowerCase().includes(query) ||
          (a.describe && a.describe.toLowerCase().includes(query))
      )
      .map((a) => ({ type: 'agent' as const, name: a.name, describe: a.describe }));
    const filteredGroups = groups
      .filter(
        (g) =>
          g.name.toLowerCase().includes(query) ||
          (g.describe && g.describe.toLowerCase().includes(query))
      )
      .map((g) => ({ type: 'group' as const, name: g.name, describe: g.describe }));
    return [...filteredAgents, ...filteredGroups];
  })();

  // 选择智能体/智能体组
  const selectSearchItem = (item: { type: 'agent' | 'group'; name: string }) => {
    setSelectedAgent(item);
    setSearchQuery('');
    setShowSearchDropdown(false);
  };

  // 处理搜索输入
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setShowSearchDropdown(true);
    setSelectedSearchIndex(0);
  };

  // 搜索框键盘导航
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSearchDropdown && filteredSearchItems.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSearchIndex((prev) => (prev + 1) % filteredSearchItems.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSearchIndex((prev) => (prev - 1 + filteredSearchItems.length) % filteredSearchItems.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        selectSearchItem(filteredSearchItems[selectedSearchIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setShowSearchDropdown(false);
        return;
      }
    }
  };

  // 自动滚动到选中的搜索项
  useEffect(() => {
    if (selectedSearchItemRef.current && showSearchDropdown) {
      selectedSearchItemRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [selectedSearchIndex, showSearchDropdown]);

  // 点击外部关闭搜索下拉框
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchDropdownRef.current &&
        !searchDropdownRef.current.contains(e.target as Node) &&
        searchInputRef.current !== e.target
      ) {
        setShowSearchDropdown(false);
      }
    };
    if (configModalOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [configModalOpen]);

  // 保存配置
  const saveConfig = useCallback(async () => {
    if (!currentCharacter || !selectedAgent) {
      return;
    }

    try {
      await window.backgroundApi.request(
        'live2d/setModelAgentConfig',
        [userName, currentCharacter.id, selectedAgent.name, selectedAgent.type === 'group']
      );

      // 更新本地配置
      const newConfig: ModelAgentConfig = {
        userName,
        modelName: currentCharacter.id,
        agentName: selectedAgent.name,
        isGroup: selectedAgent.type === 'group'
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
  }, [currentCharacter, selectedAgent, userName]);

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
    setOpeningId(character.id);

    try {
      // 先检查后端是否允许打开窗口
      const checkResult = await window.backgroundApi.request<boolean>(
        'live2d/hasOpenWindow',
        []
      );

      if (checkResult) {
        console.log('[CharacterView] 已有 Live2D 窗口打开，请先关闭现有窗口');
        setHasOpenWindow(true);
        return;
      }

      const currentWin = await getCurrentWindow();
      const windowTitle = `Live2D - ${character.name}`;

      // 从配置获取基准窗口大小
      const winConfig = await currentWin.request<{ windowWidth: number; windowHeight: number }>(
        'live2d/getWindowConfig', []
      );
      const baseWidth = winConfig?.windowWidth || 500;
      const baseHeight = winConfig?.windowHeight || 700;

      // 构建窗口 URL
      const html = import.meta.env.DEV
        ? `${window.location.origin}/character.html?model=${encodeURIComponent(character.modelFile)}`
        : `character.html?model=${encodeURIComponent(character.modelFile)}`;

      // 创建新窗口（使用基准窗口大小）
      const newWin = await currentWin.newWindow(html, windowTitle, baseWidth, baseHeight, {
        transparent: true,
        frame: false,
        resizable: true,
        alwaysOnTop: true,
        skipTaskbar: true,
      });

      // 注册窗口到后端
      if (newWin && newWin.getId) {
        const winId = newWin.getId();
        const registerResult = await window.backgroundApi.request<{ success: boolean; message?: string }>(
          'live2d/registerWindow',
          [winId]
        );

        if (registerResult.success) {
          setHasOpenWindow(true);
          console.log('[CharacterView] Live2D 窗口已注册');
        } else {
          console.error('[CharacterView] 注册窗口失败:', registerResult.message);
          // 关闭刚创建的窗口
          newWin.close();
        }
      }
    } catch (err) {
      console.error('[CharacterView] 打开窗口失败:', err);
    } finally {
      setOpeningId(null);
    }
  }, []);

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
              {t('character.title')}
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {t('character.subtitle')}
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
              <p className="text-sm text-zinc-500 dark:text-zinc-400">{t('character.loading')}</p>
            </div>
          </div>
        ) : characters.length === 0 ? (
          // 空状态
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <Sparkles className="w-12 h-12 mx-auto mb-4 text-zinc-300 dark:text-zinc-700" />
              <p className="text-base font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                {t('character.noCharacters')}
              </p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {t('character.noCharactersHint')}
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
                  title={t('character.configBinding')}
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
                      {config.isGroup ? t('character.boundGroup') : t('character.boundAgent')}: {config.agentName}
                    </div>
                  </div>
                )}

                {/* 未绑定提示 */}
                {!config && (
                  <div className="mb-3 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20">
                    <div className="text-xs text-amber-600 dark:text-amber-400">
                      {t('character.bindingRequired')}
                    </div>
                  </div>
                )}

                {/* 召唤按钮 */}
                <button
                  onClick={() => openCharacterWindow(character)}
                  disabled={openingId === character.id || !config || hasOpenWindow}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:bg-zinc-400 dark:disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors"
                  title={
                    !config
                      ? t('character.bindingRequired')
                      : hasOpenWindow
                        ? '已有 Live2D 窗口打开，请先关闭'
                        : t('character.summon')
                  }
                >
                  {openingId === character.id ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t('character.summoning')}
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      {t('character.summon')}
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
              <p className="text-sm">{t('character.addMore')}</p>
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
                {t('character.configModal.title')}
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
                  {t('character.configModal.modelName')}
                </label>
                <div className="px-4 py-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100">
                  {currentCharacter.name}
                </div>
              </div>

              {/* 已选择的智能体/智能体组 */}
              {selectedAgent && (
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                    {t('character.configModal.selected')}
                  </label>
                  <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700">
                    {selectedAgent.type === 'agent' ? (
                      <Bot className="w-5 h-5 text-indigo-500" />
                    ) : (
                      <Users className="w-5 h-5 text-emerald-500" />
                    )}
                    <span className="flex-1 text-zinc-900 dark:text-zinc-100">{selectedAgent.name}</span>
                    <span className={`text-xs px-2 py-1 rounded-lg ${
                      selectedAgent.type === 'agent'
                        ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    }`}>
                      {selectedAgent.type === 'agent' ? t('character.configModal.agent') : t('character.configModal.group')}
                    </span>
                    <button
                      onClick={() => setSelectedAgent(null)}
                      className="p-1 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                    >
                      <X className="w-4 h-4 text-zinc-500" />
                    </button>
                  </div>
                </div>
              )}

              {/* 搜索选择智能体/智能体组 */}
              <div className="relative">
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  {selectedAgent ? t('character.configModal.changeBinding') : t('character.configModal.selectAgent')}
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={handleSearchChange}
                    onKeyDown={handleSearchKeyDown}
                    onFocus={() => setShowSearchDropdown(true)}
                    placeholder={t('character.configModal.searchPlaceholder')}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* 搜索下拉框 */}
                {showSearchDropdown && (
                  <div
                    ref={searchDropdownRef}
                    className="absolute top-full left-0 right-0 mt-2 max-h-64 overflow-y-auto bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-2xl z-50 custom-scrollbar"
                  >
                    {filteredSearchItems.length === 0 ? (
                      <div className="px-4 py-3 text-sm text-zinc-500 dark:text-zinc-400">
                        {searchQuery ? t('character.configModal.notFound') : t('character.configModal.typeToSearch')}
                      </div>
                    ) : (
                      <div className="py-1">
                        {filteredSearchItems.map((item, index) => (
                          <button
                            key={`${item.type}-${item.name}`}
                            ref={index === selectedSearchIndex ? selectedSearchItemRef : null}
                            onClick={() => selectSearchItem(item)}
                            className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${
                              index === selectedSearchIndex
                                ? 'bg-indigo-50 dark:bg-indigo-500/10'
                                : 'hover:bg-zinc-50 dark:hover:bg-zinc-700/50'
                            }`}
                          >
                            {item.type === 'agent' ? (
                              <Bot className="w-5 h-5 text-indigo-500 shrink-0" />
                            ) : (
                              <Users className="w-5 h-5 text-emerald-500 shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                {item.name}
                              </div>
                              {item.describe && (
                                <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                  {item.describe}
                                </div>
                              )}
                            </div>
                            <span className={`text-xs px-2 py-1 rounded-lg shrink-0 ${
                              item.type === 'agent'
                                ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            }`}>
                              {item.type === 'agent' ? t('character.configModal.agent') : t('character.configModal.group')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 弹窗底部按钮 */}
            <div className="flex items-center gap-3 p-6 border-t border-zinc-200 dark:border-zinc-800">
              {modelConfigs.has(currentCharacter.id) && (
                <button
                  onClick={deleteConfig}
                  className="px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-medium transition-colors"
                >
                  {t('character.configModal.deleteBinding')}
                </button>
              )}
              <div className="flex-1"></div>
              <button
                onClick={() => setConfigModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-sm font-medium transition-colors"
              >
                {t('character.configModal.cancel')}
              </button>
              <button
                onClick={saveConfig}
                disabled={!selectedAgent}
                className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:bg-indigo-400 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors"
              >
                {t('character.configModal.save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CharacterView;
