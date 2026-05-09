import React, { useEffect, useRef, useState } from 'react';
import * as PIXI from 'pixi.js';
// @ts-ignore
import { Live2DModel } from 'pixi-live2d-display/cubism4';
import { getCurrentWindow } from '@/background/Window';
import { useT } from '@/context/LanguageContext';
import ContextMenu, { MenuItem } from './ContextMenu';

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
  const t = useT();

  // 拖拽状态（用于拖动窗口）
  const dragStateRef = useRef({
    isDragging: false,
    startTime: 0,
    startScreenX: 0,  // 鼠标在屏幕上的位置
    startScreenY: 0,
    windowStartX: 0,  // 窗口的初始位置
    windowStartY: 0,
  });

  // 右键菜单状态
  const [contextMenu, setContextMenu] = useState<{
    visible: boolean;
    position: { x: number; y: number };
    items: MenuItem[];
  }>({
    visible: false,
    position: { x: 0, y: 0 },
    items: [],
  });

  // 缩放模式状态
  const [isScaleMode, setIsScaleMode] = useState(false);
  const [scaleValue, setScaleValue] = useState(1);
  const scaleModeRef = useRef(false);
  const scaleValueRef = useRef(1); // 用于在事件处理函数中访问最新的缩放值

  // 窗口置顶状态
  const [isAlwaysOnTop, setIsAlwaysOnTop] = useState(true);

  // 进入缩放模式
  const enterScaleMode = () => {
    console.log('[Live2D] enterScaleMode 被调用');
    scaleModeRef.current = true;
    setIsScaleMode(true);
    // 重置缩放值为当前实际缩放比例
    if (modelRef.current && appRef.current) {
      const baseScale = Math.min(
        appRef.current.screen.width / (modelRef.current.width || 1),
        appRef.current.screen.height / (modelRef.current.height || 1)
      ) * 0.99;
      const currentScale = modelRef.current.scale.x / baseScale;
      setScaleValue(currentScale);
      scaleValueRef.current = currentScale; // 同步更新 ref
    }
  };

  // 退出缩放模式并保存配置
  const exitScaleMode = async () => {
    console.log('[Live2D] exitScaleMode 被调用');
    scaleModeRef.current = false;
    setIsScaleMode(false);

    // 保存当前配置
    await saveWindowConfig();
  };

  // 保存窗口配置
  const saveWindowConfig = async () => {
    try {
      if (!modelRef.current || !appRef.current) return;

      // 获取当前窗口位置和大小
      const currentWindow = await getCurrentWindow();
      const windowId = currentWindow.getId();
      const bounds = await window.backgroundApi.request<any>('window/getBounds', [windowId]);

      // 使用 ref 的值保存（确保是最新的）
      await window.backgroundApi.request('live2d/saveWindowConfig', [{
        scale: scaleValueRef.current,
        windowX: bounds.x,
        windowY: bounds.y,
        windowWidth: bounds.width,
        windowHeight: bounds.height,
      }]);

      console.log('[Live2D] 窗口配置已保存, 缩放:', scaleValueRef.current);
    } catch (err) {
      console.error('[Live2D] 保存窗口配置失败:', err);
    }
  };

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
        {t('character.window.error')}
      </div>
    );
  }

  useEffect(() => {
    let mounted = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    // 保存模型原始尺寸
    let originalWidth = 0;
    let originalHeight = 0;

    // 保存事件处理器引用，用于清理
    const eventHandlers = {
      onMouseMoveForHitTest: null as ((e: MouseEvent) => void) | null,
      onResize: null as (() => void) | null,
      onMouseDown: null as ((e: MouseEvent) => Promise<void>) | null,
      onMouseMove: null as ((e: MouseEvent) => Promise<void>) | null,
      onMouseUp: null as (() => void) | null,
      onContextMenu: null as ((e: MouseEvent) => void) | null,
      onWheel: null as ((e: WheelEvent) => void) | null,
      onMouseDownForScale: null as ((e: MouseEvent) => void) | null,
    };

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

        // 加载保存的窗口配置
        let savedConfig = { scale: 1.0, windowX: -1, windowY: -1, windowWidth: 400, windowHeight: 500 };
        try {
          savedConfig = await window.backgroundApi.request<any>('live2d/getWindowConfig', []);
          console.log('[Live2D] 加载保存的窗口配置:', savedConfig);
        } catch (err) {
          console.warn('[Live2D] 加载窗口配置失败，使用默认值');
        }

        // 禁用自动交互
        model.autoInteract = false;

        // 居中显示
        model.anchor.set(0.5);
        model.x = app.screen.width / 2;
        model.y = app.screen.height / 2;

        // 先添加到舞台（让模型开始渲染）
        app.stage.addChild(model);

        // 在下一帧计算并设置缩放（确保模型尺寸已正确计算）
        requestAnimationFrame(() => {
          if (!mounted || !model) return;

          // 获取模型的原始尺寸
          originalWidth = model.width;
          originalHeight = model.height;

          // 计算基础缩放以适应窗口（填充 99%）
          if (originalWidth && originalHeight) {
            const baseScale = Math.min(
              app.screen.width / originalWidth,
              app.screen.height / originalHeight
            ) * 0.99;

            // 应用保存的缩放比例
            const finalScale = baseScale * savedConfig.scale;
            model.scale.set(finalScale);
            setScaleValue(savedConfig.scale);
            scaleValueRef.current = savedConfig.scale; // 同步更新 ref

            console.log(`[Live2D] 应用保存的缩放: ${savedConfig.scale} (base: ${baseScale}, final: ${finalScale})`);
          }
        });

        // 获取当前窗口对象
        let currentWindow: any = null;
        const win = await getCurrentWindow();
        currentWindow = win;
        const windowId = win.getId();

        // 确保窗口始终置顶（先置顶，再恢复位置）
        try {
          await window.backgroundApi.request('window/setAlwaysOnTop', [windowId, true]);
          console.log('[Live2D] 窗口置顶已启用');
        } catch (err) {
          console.error(`[Live2D] ${t('character.window.setAlwaysOnTopFailed')}:`, err);
        }

        // 恢复窗口位置（如果已保存）
        if (savedConfig.windowX >= 0 && savedConfig.windowY >= 0) {
          try {
            await window.backgroundApi.request('window/setBounds', [
              windowId,
              {
                x: savedConfig.windowX,
                y: savedConfig.windowY,
                width: savedConfig.windowWidth,
                height: savedConfig.windowHeight,
              }
            ]);
            console.log(`[Live2D] 恢复窗口位置: (${savedConfig.windowX}, ${savedConfig.windowY})`);
          } catch (err) {
            console.warn('[Live2D] 恢复窗口位置失败:', err);
          }
        }

        // 切换窗口置顶状态
        const toggleAlwaysOnTop = async () => {
          if (!currentWindow) return;

          const newState = !isAlwaysOnTop;
          try {
            await window.backgroundApi.request('window/setAlwaysOnTop', [
              currentWindow.getId(),
              newState
            ]);
            setIsAlwaysOnTop(newState);
            console.log(`[Live2D] 窗口置顶: ${newState ? '启用' : '禁用'}`);
          } catch (err) {
            console.error('[Live2D] 切换置顶状态失败:', err);
          }
        };

        // 鼠标移动时检测是否在模型上，控制窗口穿透
        eventHandlers.onMouseMoveForHitTest = (e: MouseEvent) => {
          // 添加安全检查，防止组件卸载后仍然调用
          if (!mounted || !model || !currentWindow || !app || !app.renderer) return;

          // 获取鼠标在 canvas 上的位置
          const rect = canvas.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;

          // 转换为 PIXI 坐标（考虑设备像素比）
          const point = new PIXI.Point(x * app.renderer.resolution, y * app.renderer.resolution);

          // 检测鼠标是否在模型上
          const isOnModel = model.containsPoint(point);

          // 设置窗口穿透状态（在模型上时不穿透，不在模型上时穿透）
          window.backgroundApi.request('window/setIgnoreMouseEvents', [
            currentWindow.getId(),
            !isOnModel
          ]);
        };

        window.addEventListener('mousemove', eventHandlers.onMouseMoveForHitTest);

        // 窗口大小变化时重新调整位置和缩放（使用防抖避免频繁计算）
        let resizeTimer: number | null = null;
        const onResize = () => {
          if (!model || !app) return;

          // 清除之前的定时器
          if (resizeTimer) {
            clearTimeout(resizeTimer);
          }

          // 立即更新位置（避免模型偏移）
          model.x = app.screen.width / 2;
          model.y = app.screen.height / 2;

          // 延迟更新缩放（防抖）
          resizeTimer = window.setTimeout(() => {
            if (model && app && originalWidth && originalHeight) {
              const scale = Math.min(
                app.screen.width / originalWidth,
                app.screen.height / originalHeight
              ) * 0.99;
              model.scale.set(scale);
            }
            resizeTimer = null;
          }, 100);
        };
        window.addEventListener('resize', onResize);

        // 长按拖拽窗口逻辑（2秒长按）
        const dragState = dragStateRef.current;
        let longPressTimer: number | null = null;

        // 使用原生鼠标事件监听器来获取屏幕坐标
        const onMouseDown = async (e: MouseEvent) => {
          dragState.startTime = Date.now();

          // 使用屏幕绝对坐标
          dragState.startScreenX = e.screenX;
          dragState.startScreenY = e.screenY;

          console.log('[Live2D] 鼠标按下，屏幕坐标:', e.screenX, e.screenY);

          // 获取窗口当前位置
          if (currentWindow) {
            try {
              const bounds = await window.backgroundApi.request<any>(
                'window/getBounds',
                [currentWindow.getId()]
              );
              dragState.windowStartX = bounds.x;
              dragState.windowStartY = bounds.y;
              console.log('[Live2D] 窗口初始位置:', bounds.x, bounds.y);
            } catch (err) {
              console.error('[Live2D] 获取窗口位置失败:', err);
            }
          }

          // 设置长按定时器（2000ms = 2秒）
          longPressTimer = window.setTimeout(() => {
            dragState.isDragging = true;
            console.log('[Live2D] 进入窗口拖拽模式');

            // 修改光标为抓取状态
            if (canvas) {
              canvas.style.cursor = 'grabbing';
            }
          }, 2000);
        };

        // 鼠标移动 - 拖动窗口（使用屏幕绝对坐标）
        const onMouseMove = async (e: MouseEvent) => {
          if (dragState.isDragging && currentWindow) {
            // 使用屏幕坐标计算偏移量
            const dx = e.screenX - dragState.startScreenX;
            const dy = e.screenY - dragState.startScreenY;

            const newX = dragState.windowStartX + dx;
            const newY = dragState.windowStartY + dy;

            // 移动窗口
            try {
              await currentWindow.setPosition(Math.round(newX), Math.round(newY));
            } catch (err) {
              console.error('[Live2D] 移动窗口失败:', err);
            }
          }
        };

        // 鼠标释放
        const onMouseUp = () => {
          // 清除长按定时器
          if (longPressTimer) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
          }

          const pressDuration = Date.now() - dragState.startTime;

          // 如果之前是拖拽状态，保存窗口位置
          if (dragState.isDragging) {
            saveWindowConfig();
          }

          // 重置拖拽状态和光标
          dragState.isDragging = false;
          if (canvas) {
            canvas.style.cursor = 'pointer';
          }
        };

        // 绑定原生鼠标事件
        canvas.addEventListener('mousedown', onMouseDown);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);

        // PIXI 事件：点击播放动作
        const onPointerDown = (e: any) => {
          // 右键点击不触发动作播放
          if (e.data?.button === 2) {
            return;
          }

          const startTime = Date.now();
          let clicked = false;

          const onUp = () => {
            const pressDuration = Date.now() - startTime;
            // 如果是短按（< 2秒）且没有进入拖拽模式，播放动作
            if (pressDuration < 2000 && !dragState.isDragging) {
              clicked = true;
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
            }
            model.off('pointerup', onUp);
            model.off('pointerupoutside', onUp);
          };

          model.once('pointerup', onUp);
          model.once('pointerupoutside', onUp);
        };

        // 绑定 PIXI 事件（用于播放动作）
        model.on('pointerdown', onPointerDown);

        // 右键点击处理 - 显示上下文菜单
        eventHandlers.onContextMenu = (e: MouseEvent) => {
          e.preventDefault(); // 阻止默认右键菜单

          // 获取所有动作组
          const motionGroups = model.internalModel?.motionManager?.definitions;

          if (!motionGroups) {
            console.warn('[Live2D] 无法获取模型动作列表');
            return;
          }

          // 构建动作菜单项
          const motionMenuItems: MenuItem[] = [];
          Object.keys(motionGroups).forEach((groupName) => {
            const motions = motionGroups[groupName];

            if (motions && motions.length > 0) {
              // 创建子菜单项（动作列表）
              const submenuItems: MenuItem[] = motions.map((motion: any, index: number) => {
                const fileName = motion.File || motion.file || `${t('character.motion.action')} ${index + 1}`;
                // 提取文件名（去掉路径和扩展名）
                const displayName = fileName.split('/').pop()?.replace('.motion3.json', '') || fileName;

                return {
                  id: `${groupName}-${index}`,
                  label: displayName,
                  onClick: () => {
                    console.log(`[Live2D] 点击菜单动作: 组=${groupName}, 索引=${index}`);
                    console.log(`[Live2D] modelRef.current 存在:`, !!modelRef.current);
                    console.log(`[Live2D] model 存在:`, !!model);
                    console.log(`[Live2D] motionManager:`, modelRef.current?.internalModel?.motionManager);

                    // 立即尝试播放
                    try {
                      const currentModel = modelRef.current;
                      if (currentModel) {
                        console.log(`[Live2D] 调用 model.motion(${groupName}, ${index})`);
                        const result = currentModel.motion(groupName, index);
                        console.log(`[Live2D] motion 返回结果:`, result);
                      } else {
                        console.error('[Live2D] modelRef.current 为空');
                      }
                    } catch (err) {
                      console.error('[Live2D] 播放动作失败:', err);
                    }
                  },
                };
              });

              // 使用友好的组名
              const groupLabel = groupName || t('character.motion.default');

              // 添加动作组菜单项
              motionMenuItems.push({
                id: groupName || 'default',
                label: groupLabel,
                submenu: submenuItems,
              });
            }
          });

          // 缩放菜单项
          const scaleMenuItem: MenuItem = {
            id: 'scale',
            label: scaleModeRef.current ? t('character.menu.exitScale') : t('character.menu.scale'),
            icon: '🔍',
            onClick: () => {
              console.log('[Live2D] 点击缩放菜单项，当前状态:', scaleModeRef.current);
              // 关闭菜单
              setContextMenu(prev => ({ ...prev, visible: false }));

              if (scaleModeRef.current) {
                exitScaleMode();
              } else {
                // 延迟进入缩放模式，确保菜单关闭
                setTimeout(() => {
                  enterScaleMode();
                  console.log('[Live2D] 进入缩放模式');
                }, 100);
              }
            },
          };

          // 置顶菜单项
          const alwaysOnTopMenuItem: MenuItem = {
            id: 'alwaysOnTop',
            label: isAlwaysOnTop ? t('character.menu.disableAlwaysOnTop') : t('character.menu.enableAlwaysOnTop'),
            icon: '📌',
            onClick: () => {
              // 关闭菜单
              setContextMenu(prev => ({ ...prev, visible: false }));
              // 切换置顶状态
              toggleAlwaysOnTop();
            },
          };

          // 构建完整菜单
          const menuItems: MenuItem[] = [
            {
              id: 'motions',
              label: t('character.menu.motions'),
              icon: '🎭', // 动作图标
              submenu: motionMenuItems,
            },
            scaleMenuItem,
            alwaysOnTopMenuItem,
          ];

          // 显示菜单
          setContextMenu({
            visible: true,
            position: { x: e.clientX, y: e.clientY },
            items: menuItems,
          });
        };

        canvas.addEventListener('contextmenu', eventHandlers.onContextMenu);

        // 滚轮缩放功能
        eventHandlers.onWheel = (e: WheelEvent) => {
          if (!scaleModeRef.current || !model || !app) return;

          e.preventDefault();
          e.stopPropagation();

          // 缩放范围限制（20% - 200%）
          const MIN_SCALE = 0.2;
          const MAX_SCALE = 2.0;
          const SCALE_STEP = 0.05;

          // 计算基础缩放比例（基于窗口大小和原始尺寸）
          const baseScale = Math.min(
            app.screen.width / (originalWidth || 1),
            app.screen.height / (originalHeight || 1)
          ) * 0.99;

          // 使用 ref 获取最新的缩放值（避免闭包问题）
          const delta = e.deltaY > 0 ? -SCALE_STEP : SCALE_STEP;
          let newScale = scaleValueRef.current + delta;
          newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, newScale));

          // 应用缩放
          const finalScale = baseScale * newScale;
          model.scale.set(finalScale);

          // 同时更新 state 和 ref
          setScaleValue(newScale);
          scaleValueRef.current = newScale;

          console.log(`[Live2D] 缩放: ${newScale.toFixed(2)}, 最终缩放: ${finalScale.toFixed(2)}`);
        };

        // 鼠标按下时退出缩放模式
        eventHandlers.onMouseDownForScale = (e: MouseEvent) => {
          console.log('[Live2D] onMouseDownForScale, scaleModeRef.current:', scaleModeRef.current);
          if (scaleModeRef.current) {
            // 如果是滚轮按钮（中键），不退出
            if (e.button === 1) return;
            exitScaleMode();
          }
        };

        // 在 canvas 和 window 上都监听滚轮事件
        canvas.addEventListener('wheel', eventHandlers.onWheel, { passive: false });
        window.addEventListener('wheel', eventHandlers.onWheel, { passive: false });
        canvas.addEventListener('mousedown', eventHandlers.onMouseDownForScale);
        window.addEventListener('mousedown', eventHandlers.onMouseDownForScale);

        // 启用交互
        model.eventMode = 'static';
        model.interactive = true;

        // 设置初始光标
        if (canvas) {
          canvas.style.cursor = 'pointer';
        }
      } catch (err) {
        console.error(`[Live2D] ${t('character.window.loadFailed')}:`, err);
      }
    };

    init();

    // 清理
    return () => {
      mounted = false;

      // 移除所有事件监听器
      if (eventHandlers.onMouseMoveForHitTest) {
        window.removeEventListener('mousemove', eventHandlers.onMouseMoveForHitTest);
      }
      if (eventHandlers.onContextMenu && canvas) {
        canvas.removeEventListener('contextmenu', eventHandlers.onContextMenu);
      }
      if (eventHandlers.onWheel) {
        canvas.removeEventListener('wheel', eventHandlers.onWheel);
        window.removeEventListener('wheel', eventHandlers.onWheel);
      }
      if (eventHandlers.onMouseDownForScale) {
        canvas.removeEventListener('mousedown', eventHandlers.onMouseDownForScale);
        window.removeEventListener('mousedown', eventHandlers.onMouseDownForScale);
      }

      modelRef.current?.destroy();
      modelRef.current = null;
      appRef.current?.destroy(true, { children: true });
      appRef.current = null;
    };
  }, [modelPath]);

  // 组件卸载时保存配置
  useEffect(() => {
    return () => {
      // 组件卸载时保存当前配置
      saveWindowConfig();
    };
  }, []);

  return (
    <>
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
      <ContextMenu
        visible={contextMenu.visible}
        position={contextMenu.position}
        items={contextMenu.items}
        onClose={() => setContextMenu({ ...contextMenu, visible: false })}
      />
      {/* 缩放模式提示 */}
      {isScaleMode && (
        <div
          style={{
            position: 'fixed',
            bottom: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            color: 'white',
            padding: '12px 24px',
            borderRadius: '8px',
            fontSize: '14px',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            pointerEvents: 'none', // 不阻止鼠标事件
          }}
        >
          <span>🔍 {t('character.scale.mode')}</span>
          <span style={{ opacity: 0.7, fontSize: '12px' }}>
            {t('character.scale.hint')}
          </span>
          <span style={{ fontWeight: 'bold' }}>
            {Math.round(scaleValue * 100)}%
          </span>
        </div>
      )}
    </>
  );
};

export default Live2DCharacter;
