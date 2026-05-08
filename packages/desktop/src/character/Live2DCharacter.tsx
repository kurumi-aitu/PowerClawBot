import React, { useEffect, useRef } from 'react';
import * as PIXI from 'pixi.js';
// @ts-ignore
import { Live2DModel } from 'pixi-live2d-display/cubism4';

// 确保 pixi-live2d-display 可以访问 PIXI
if (typeof window !== 'undefined') {
  (window as any).PIXI = PIXI;
}

interface Live2DCharacterProps {
  /** 模型路径，使用 character:// 协议，如 'character://mao/mao_pro.model3.json' */
  modelPath: string;
}

/**
 * Live2D 角色组件
 * 使用 character:// 自定义协议加载模型，自动适应窗口大小
 */
const Live2DCharacter: React.FC<Live2DCharacterProps> = ({ modelPath }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const modelRef = useRef<any>(null);

  if (!modelPath) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'red',
        fontSize: '16px'
      }}>
        错误：模型路径为空
      </div>
    );
  }

  useEffect(() => {
    let mounted = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const init = async () => {
      try {
        // 创建 PIXI 应用
        const app = new PIXI.Application({
          view: canvas,
          resizeTo: window,
          transparent: true,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: true,
          resolution: window.devicePixelRatio || 1,
        });

        if (!mounted) {
          app.destroy();
          return;
        }
        appRef.current = app;

        // 加载 Live2D 模型
        const model = await Live2DModel.from(modelPath);
        if (!mounted) {
          model.destroy();
          return;
        }
        modelRef.current = model;

        // 禁用自动交互
        model.autoInteract = false;

        // 居中显示
        model.anchor.set(0.5);
        model.x = app.screen.width / 2;
        model.y = app.screen.height / 2;

        // 自动缩放以适应窗口（填充 80%）
        const scale = model.width && model.height
          ? Math.min(app.screen.width / model.width, app.screen.height / model.height) * 0.8
          : 1.0;
        model.scale.set(scale);

        app.stage.addChild(model);

        // 窗口大小变化时重新调整位置
        const onResize = () => {
          if (model && app) {
            model.x = app.screen.width / 2;
            model.y = app.screen.height / 2;
          }
        };
        window.addEventListener('resize', onResize);

        // 点击播放随机动作
        model.on('pointerdown', () => {
          const groups = model.internalModel?.motionManager?.definitions;
          if (groups) {
            const groupNames = Object.keys(groups);
            if (groupNames.length > 0) {
              const randomGroup = groupNames[Math.floor(Math.random() * groupNames.length)];
              const motions = groups[randomGroup];
              if (motions?.length > 0) {
                const randomIndex = Math.floor(Math.random() * motions.length);
                model.motion(randomGroup, randomIndex);
              }
            }
          }
        });

        // 启用交互
        model.eventMode = 'static';
        model.cursor = 'pointer';
      } catch (err) {
        console.error('[Live2D] 加载失败:', err);
      }
    };

    init();

    // 清理
    return () => {
      mounted = false;
      modelRef.current?.destroy();
      modelRef.current = null;
      appRef.current?.destroy(true, { children: true });
      appRef.current = null;
    };
  }, [modelPath]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        position: 'absolute',
        top: 0,
        left: 0,
      }}
    />
  );
};

export default Live2DCharacter;
