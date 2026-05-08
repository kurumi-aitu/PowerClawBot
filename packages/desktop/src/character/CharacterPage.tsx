import React, { useState, useRef, useCallback } from 'react';
import { Live2DModel } from 'pixi-live2d-display/cubism4';
import Live2DCharacter from './Live2DCharacter';
import {
  Play,
  Smile,
  Heart,
  Zap,
  Volume2,
  VolumeX,
  RotateCcw,
  Settings,
  Upload,
  Eye,
  Hand,
  Sparkles,
} from 'lucide-react';

interface MotionGroup {
  name: string;
  count: number;
}

interface Expression {
  name: string;
  index: number;
}

/**
 * Live2D 角色展示页面
 * 独立窗口，用于展示和控制 Live2D 模型
 */
export const CharacterPage: React.FC = () => {
  const [modelUrl, setModelUrl] = useState<string>(
    'https://cdn.jsdelivr.net/gh/guansss/pixi-live2d-display/test/assets/shizuku/shizuku.model.json'
  );
  const [customModelUrl, setCustomModelUrl] = useState('');
  const [model, setModel] = useState<Live2DModel | null>(null);
  const [motionGroups, setMotionGroups] = useState<MotionGroup[]>([]);
  const [expressions, setExpressions] = useState<Expression[]>([]);
  const [currentMotion, setCurrentMotion] = useState<string>('');
  const [isMuted, setIsMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 模型加载完成回调
  const handleModelLoaded = useCallback((loadedModel: Live2DModel) => {
    console.log('Model loaded:', loadedModel);
    setModel(loadedModel);

    // 获取动作组信息
    if (loadedModel.internalModel.motionManager) {
      const motionManager = loadedModel.internalModel.motionManager;
      const groups = motionManager.definitions;

      const groupList: MotionGroup[] = [];
      for (const [groupName, motions] of Object.entries(groups)) {
        if (Array.isArray(motions)) {
          groupList.push({
            name: groupName,
            count: motions.length,
          });
        }
      }
      setMotionGroups(groupList);
    }

    // 获取表情信息
    if (loadedModel.internalModel.motionManager?.expressionManager) {
      const expManager = loadedModel.internalModel.motionManager.expressionManager;
      const expList: Expression[] = [];

      if (expManager.definitions) {
        expManager.definitions.forEach((exp: any, index: number) => {
          expList.push({
            name: exp.name || `Expression ${index}`,
            index,
          });
        });
      }
      setExpressions(expList);
    }
  }, []);

  // 播放动作
  const playMotion = useCallback((group: string, index: number = 0) => {
    if (model) {
      model.motion(group, index);
      setCurrentMotion(`${group} #${index}`);
    }
  }, [model]);

  // 设置表情
  const setExpression = useCallback((index: number) => {
    if (model?.internalModel.motionManager?.expressionManager) {
      model.internalModel.motionManager.expressionManager.setExpression(index);
    }
  }, [model]);

  // 重置表情
  const resetExpression = useCallback(() => {
    if (model?.internalModel.motionManager?.expressionManager) {
      model.internalModel.motionManager.expressionManager.resetExpression();
    }
  }, [model]);

  // 切换音效
  const toggleMute = useCallback(() => {
    setIsMuted(!isMuted);
    // TODO: 实现音效控制
  }, [isMuted]);

  // 加载自定义模型
  const loadCustomModel = useCallback(() => {
    if (customModelUrl.trim()) {
      setModelUrl(customModelUrl.trim());
      setShowSettings(false);
    }
  }, [customModelUrl]);

  // 从本地文件加载模型
  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setModelUrl(url);
      setShowSettings(false);
    }
  }, []);

  // 预设模型列表
  const presetModels = [
    {
      name: 'Shizuku',
      url: 'https://cdn.jsdelivr.net/gh/guansss/pixi-live2d-display/test/assets/shizuku/shizuku.model.json',
      icon: '💧',
    },
    {
      name: 'Haru',
      url: 'https://cdn.jsdelivr.net/gh/guansss/pixi-live2d-display/test/assets/haru/haru_greeter_t03.model3.json',
      icon: '🌸',
    },
  ];

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 text-zinc-100 flex flex-col overflow-hidden">
      {/* 顶部标题栏 */}
      <div className="h-14 flex items-center justify-between px-6 border-b border-zinc-800/50 bg-zinc-950/50 backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-zinc-100">Live2D 角色展示</h1>
            <p className="text-xs text-zinc-500">点击模型播放随机动作</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleMute}
            className="p-2 rounded-lg hover:bg-zinc-800/50 transition-colors"
            title={isMuted ? '开启音效' : '关闭音效'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setShowSettings(!showSettings)}
            className={`p-2 rounded-lg transition-colors ${
              showSettings ? 'bg-indigo-500/20 text-indigo-400' : 'hover:bg-zinc-800/50'
            }`}
            title="设置"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* 主展示区 */}
        <div className="flex-1 flex items-center justify-center p-6 relative">
          <div className="relative">
            <Live2DCharacter
              modelUrl={modelUrl}
              width={800}
              height={600}
              onModelLoaded={handleModelLoaded}
              onMotionStart={(group, index) => {
                setCurrentMotion(`${group} #${index}`);
              }}
              onMotionEnd={() => {
                // 动作结束后的处理
              }}
            />

            {/* 当前动作提示 */}
            {currentMotion && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-zinc-900/80 backdrop-blur-sm border border-zinc-700/50 text-xs text-zinc-300">
                <Play className="w-3 h-3 inline mr-1" />
                {currentMotion}
              </div>
            )}
          </div>
        </div>

        {/* 右侧控制面板 */}
        <div className="w-80 border-l border-zinc-800/50 bg-zinc-950/50 backdrop-blur-xl flex flex-col shrink-0">
          {/* 动作控制 */}
          <div className="flex-1 overflow-y-auto custom-scrollbar">
            <div className="p-4 space-y-4">
              {/* 动作组 */}
              <div>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Play className="w-3 h-3" />
                  动作列表
                </h3>
                <div className="space-y-2">
                  {motionGroups.length > 0 ? (
                    motionGroups.map((group) => (
                      <div key={group.name} className="space-y-1">
                        <div className="text-xs text-zinc-500 px-2 py-1">
                          {group.name} ({group.count})
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {Array.from({ length: group.count }, (_, i) => (
                            <button
                              key={i}
                              onClick={() => playMotion(group.name, i)}
                              className="px-3 py-1.5 rounded-lg bg-zinc-800/50 hover:bg-indigo-500/20 hover:text-indigo-400 border border-zinc-700/50 hover:border-indigo-500/30 transition-all text-xs"
                            >
                              #{i}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-zinc-600 text-center py-4">
                      暂无动作数据
                    </div>
                  )}
                </div>
              </div>

              {/* 表情控制 */}
              {expressions.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Smile className="w-3 h-3" />
                    表情
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {expressions.map((exp) => (
                      <button
                        key={exp.index}
                        onClick={() => setExpression(exp.index)}
                        className="px-3 py-2 rounded-lg bg-zinc-800/50 hover:bg-purple-500/20 hover:text-purple-400 border border-zinc-700/50 hover:border-purple-500/30 transition-all text-xs"
                      >
                        {exp.name}
                      </button>
                    ))}
                    <button
                      onClick={resetExpression}
                      className="px-3 py-2 rounded-lg bg-zinc-800/50 hover:bg-zinc-700 border border-zinc-700/50 transition-all text-xs flex items-center justify-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      重置
                    </button>
                  </div>
                </div>
              )}

              {/* 快捷动作 */}
              <div>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Zap className="w-3 h-3" />
                  快捷操作
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => playMotion('idle', 0)}
                    className="px-3 py-2 rounded-lg bg-zinc-800/50 hover:bg-blue-500/20 hover:text-blue-400 border border-zinc-700/50 hover:border-blue-500/30 transition-all text-xs flex items-center justify-center gap-1"
                  >
                    <Eye className="w-3 h-3" />
                    待机
                  </button>
                  <button
                    onClick={() => playMotion('tap_body', 0)}
                    className="px-3 py-2 rounded-lg bg-zinc-800/50 hover:bg-green-500/20 hover:text-green-400 border border-zinc-700/50 hover:border-green-500/30 transition-all text-xs flex items-center justify-center gap-1"
                  >
                    <Hand className="w-3 h-3" />
                    触摸
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 设置面板 */}
        {showSettings && (
          <div className="absolute inset-0 bg-zinc-950/80 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="w-[500px] bg-zinc-900 rounded-2xl border border-zinc-800/50 shadow-2xl overflow-hidden">
              <div className="p-6 border-b border-zinc-800/50">
                <h2 className="text-lg font-semibold">模型设置</h2>
              </div>

              <div className="p-6 space-y-6">
                {/* 预设模型 */}
                <div>
                  <h3 className="text-sm font-medium text-zinc-400 mb-3">预设模型</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {presetModels.map((preset) => (
                      <button
                        key={preset.url}
                        onClick={() => {
                          setModelUrl(preset.url);
                          setShowSettings(false);
                        }}
                        className="p-4 rounded-xl bg-zinc-800/50 hover:bg-zinc-800 border border-zinc-700/50 hover:border-indigo-500/30 transition-all text-left"
                      >
                        <div className="text-2xl mb-2">{preset.icon}</div>
                        <div className="text-sm font-medium">{preset.name}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 自定义 URL */}
                <div>
                  <h3 className="text-sm font-medium text-zinc-400 mb-3">自定义模型 URL</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customModelUrl}
                      onChange={(e) => setCustomModelUrl(e.target.value)}
                      placeholder="输入模型 JSON 文件的 URL"
                      className="flex-1 px-4 py-2 rounded-lg bg-zinc-800/50 border border-zinc-700/50 focus:border-indigo-500/50 focus:outline-none text-sm"
                    />
                    <button
                      onClick={loadCustomModel}
                      disabled={!customModelUrl.trim()}
                      className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 disabled:bg-zinc-700 disabled:text-zinc-500 transition-colors text-sm font-medium"
                    >
                      加载
                    </button>
                  </div>
                </div>

                {/* 本地文件 */}
                <div>
                  <h3 className="text-sm font-medium text-zinc-400 mb-3">从本地加载</h3>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.model.json,.model3.json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full px-4 py-3 rounded-lg bg-zinc-800/50 hover:bg-zinc-800 border border-zinc-700/50 hover:border-indigo-500/30 transition-all text-sm flex items-center justify-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    选择模型文件
                  </button>
                </div>
              </div>

              <div className="p-4 border-t border-zinc-800/50 flex justify-end">
                <button
                  onClick={() => setShowSettings(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors text-sm"
                >
                  关闭
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <style dangerouslySetInnerHTML={{
        __html: `
          .custom-scrollbar::-webkit-scrollbar { width: 4px; }
          .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
          .custom-scrollbar::-webkit-scrollbar-thumb { background: #3f3f46; border-radius: 4px; }
          .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525b; }
        `,
      }} />
    </div>
  );
};

export default CharacterPage;
