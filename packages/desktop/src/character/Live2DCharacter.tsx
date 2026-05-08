import React, { useEffect, useRef } from 'react';
import * as PIXI from 'pixi.js';
// @ts-ignore
import { Live2DModel } from 'pixi-live2d-display/cubism4';

// 确保 pixi-live2d-display 内部可以访问 PIXI
if (typeof window !== 'undefined') {
  (window as any).PIXI = PIXI;
}

interface Live2DCharacterProps {
  /** 模型路径，使用 character:// 协议，如 'character://mao/mao_pro.model3.json' */
  modelPath: string;
}

/**
 * Live2D 角色组件
 * 使用 character:// 协议加载模型，填满整个窗口
 */
const Live2DCharacter: React.FC<Live2DCharacterProps> = ({ modelPath }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const modelRef = useRef<any>(null);

  // 如果 modelPath 为空，显示错误信息
  if (!modelPath) {
    console.error('[Live2D] modelPath 为空，无法加载模型');
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'white',
        fontSize: '20px'
      }}>
        错误：模型路径为空
      </div>
    );
  }

  useEffect(() => {
    let mounted = true;
    const canvas = canvasRef.current;

    if (!canvas) {
      console.error('[Live2D] Canvas ref 为 null，组件无法初始化');
      return;
    }

    const init = async () => {
      try {
        if (!mounted) return;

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

        // 使用 character:// 协议加载模型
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

        // 自动缩放以适应窗口
        let scale: number;
        if (model.width === 0 || model.height === 0) {
          console.warn('[Live2D] 模型尺寸为 0，使用默认缩放 1.0');
          scale = 1.0;
        } else {
          // 计算缩放比例，让模型填充窗口的 80%
          const scaleX = app.screen.width / model.width;
          const scaleY = app.screen.height / model.height;
          scale = Math.min(scaleX, scaleY) * 0.8;
        }

        model.scale.set(scale);
        app.stage.addChild(model);

        // 窗口大小变化时重新调整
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
              if (motions && motions.length > 0) {
                const randomIndex = Math.floor(Math.random() * motions.length);
                model.motion(randomGroup, randomIndex);
              }
            }
          }
        });

        // 启用交互
        model.eventMode = 'static';
        model.cursor = 'pointer';

        console.log('[Live2D] 模型加载成功');
      } catch (err) {
        console.error('[Live2D] 加载失败:', err);
      }
    };

    init();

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
