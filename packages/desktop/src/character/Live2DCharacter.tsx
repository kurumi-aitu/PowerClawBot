import React, { useEffect, useRef, useState } from 'react';
import * as PIXI from 'pixi.js';
import { Live2DModel } from 'pixi-live2d-display';

// 确保 Live2D 可以访问 PIXI
if (typeof window !== 'undefined') {
  (window as any).PIXI = PIXI;
}

interface Live2DCharacterProps {
  modelUrl: string;
  width?: number;
  height?: number;
  onModelLoaded?: (model: Live2DModel) => void;
  onMotionStart?: (group: string, index: number) => void;
  onMotionEnd?: () => void;
}

/**
 * Live2D 角色组件
 * 用于展示和控制 Live2D 模型
 */
export const Live2DCharacter: React.FC<Live2DCharacterProps> = ({
  modelUrl,
  width = 800,
  height = 600,
  onModelLoaded,
  onMotionStart,
  onMotionEnd,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const modelRef = useRef<Live2DModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const initLive2D = async () => {
      if (!canvasRef.current) return;

      try {
        setIsLoading(true);
        setError(null);

        // 创建 PIXI 应用
        const app = new PIXI.Application({
          view: canvasRef.current,
          width,
          height,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: true,
          resolution: window.devicePixelRatio || 1,
        });

        appRef.current = app;

        // 加载 Live2D 模型
        const model = await Live2DModel.from(modelUrl);

        if (!mounted) {
          model.destroy();
          return;
        }

        modelRef.current = model;

        // 设置模型位置和缩放
        model.x = width / 2;
        model.y = height / 2;
        model.anchor.set(0.5, 0.5);

        // 自动调整模型大小以适应画布
        const scale = Math.min(
          width / model.width,
          height / model.height
        ) * 0.8; // 留一些边距
        model.scale.set(scale);

        // 添加模型到舞台
        app.stage.addChild(model);

        // 启用交互
        model.eventMode = 'static';
        model.cursor = 'pointer';

        // 点击时播放随机动作
        model.on('pointerdown', () => {
          if (model.internalModel.motionManager) {
            const motionManager = model.internalModel.motionManager;
            const groups = motionManager.definitions;

            // 获取所有可用的动作组
            const groupNames = Object.keys(groups);
            if (groupNames.length > 0) {
              // 随机选择一个动作组
              const randomGroup = groupNames[Math.floor(Math.random() * groupNames.length)];
              const motionGroup = groups[randomGroup];

              if (motionGroup && motionGroup.length > 0) {
                // 随机选择该组中的一个动作
                const randomIndex = Math.floor(Math.random() * motionGroup.length);
                model.motion(randomGroup, randomIndex);
                onMotionStart?.(randomGroup, randomIndex);
              }
            }
          }
        });

        // 监听动作结束事件
        if (model.internalModel.motionManager) {
          const originalStartMotion = model.internalModel.motionManager.startMotion.bind(
            model.internalModel.motionManager
          );

          model.internalModel.motionManager.startMotion = function(...args: any[]) {
            const motion = originalStartMotion(...args);

            if (motion && motion.onFinish) {
              const originalOnFinish = motion.onFinish;
              motion.onFinish = function() {
                originalOnFinish?.call(this);
                onMotionEnd?.();
              };
            }

            return motion;
          };
        }

        // 启用自动呼吸
        if (model.internalModel.motionManager) {
          model.internalModel.motionManager.expressionManager?.resetExpression();
        }

        setIsLoading(false);
        onModelLoaded?.(model);

      } catch (err) {
        console.error('Failed to load Live2D model:', err);
        if (mounted) {
          setError(err instanceof Error ? err.message : '加载模型失败');
          setIsLoading(false);
        }
      }
    };

    initLive2D();

    // 清理函数
    return () => {
      mounted = false;

      if (modelRef.current) {
        modelRef.current.destroy();
        modelRef.current = null;
      }

      if (appRef.current) {
        appRef.current.destroy(true, { children: true });
        appRef.current = null;
      }
    };
  }, [modelUrl, width, height, onModelLoaded, onMotionStart, onMotionEnd]);

  return (
    <div className="relative" style={{ width, height }}>
      <canvas ref={canvasRef} />

      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/50 backdrop-blur-sm">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500 mx-auto mb-4"></div>
            <div className="text-zinc-300">加载模型中...</div>
          </div>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/80 backdrop-blur-sm">
          <div className="text-center text-red-400 p-6 rounded-lg bg-red-500/10 border border-red-500/20">
            <div className="text-xl mb-2">❌</div>
            <div className="font-medium mb-1">加载失败</div>
            <div className="text-sm text-zinc-400">{error}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Live2DCharacter;
