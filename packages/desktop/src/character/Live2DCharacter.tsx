import React, { useEffect, useRef, useState } from 'react';
import * as PIXI from 'pixi.js';
import { Live2DModel } from 'pixi-live2d-display/cubism4';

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
 * 用于展示和控制 Live2D 模型，填满整个父容器
 */
export const Live2DCharacter: React.FC<Live2DCharacterProps> = ({
  modelUrl,
  width,
  height,
  onModelLoaded,
  onMotionStart,
  onMotionEnd,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const modelRef = useRef<Live2DModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    // 使用容器实际尺寸，或使用传入的宽高
    const w = width || container.clientWidth || 800;
    const h = height || container.clientHeight || 600;

    const initLive2D = async () => {
      try {
        setIsLoading(true);
        setError(null);

        // 创建 PIXI 应用
        const app = new PIXI.Application({
          view: canvas,
          width: w,
          height: h,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: true,
          resolution: window.devicePixelRatio || 1,
          hello: false,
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
        model.x = w / 2;
        model.y = h / 2;
        model.anchor.set(0.5, 0.5);

        // 自动调整模型大小以适应画布
        const scale = Math.min(w / model.width, h / model.height) * 0.8;
        model.scale.set(scale);

        // 添加模型到舞台
        app.stage.addChild(model);

        // 启用交互
        model.eventMode = 'static';
        model.cursor = 'pointer';

        // 点击时播放随机动作
        model.on('pointerdown', () => {
          if (model.internalModel.motionManager) {
            const groups = model.internalModel.motionManager.definitions;
            const groupNames = Object.keys(groups);
            if (groupNames.length > 0) {
              const randomGroup = groupNames[Math.floor(Math.random() * groupNames.length)];
              const motionGroup = groups[randomGroup];
              if (motionGroup && motionGroup.length > 0) {
                const randomIndex = Math.floor(Math.random() * motionGroup.length);
                model.motion(randomGroup, randomIndex);
                onMotionStart?.(randomGroup, randomIndex);
              }
            }
          }
        });

        // 启用自动呼吸
        model.internalModel.motionManager?.expressionManager?.resetExpression();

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
  }, [modelUrl]);

  return (
    <div ref={containerRef} className="relative w-full h-full">
      <canvas ref={canvasRef} className="w-full h-full" />

      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-sm text-red-400 bg-red-500/10 px-4 py-2 rounded-lg border border-red-500/20">
            {error}
          </div>
        </div>
      )}
    </div>
  );
};

export default Live2DCharacter;
