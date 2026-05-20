import React, { useEffect, useRef, useState } from 'react';
import * as PIXI from 'pixi.js';
// @ts-ignore
import { Live2DModel } from 'pixi-live2d-display/cubism4';
import { getCurrentWindow } from '@/background/Window';
import { useT } from '@/context/LanguageContext';
import ContextMenu, { MenuItem } from './ContextMenu';
import InputDialog from './InputDialog';
import ChatBubble, { ChatBubbleMessage } from './ChatBubble';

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
 * 使用 character:// 自定义协议加载模型，窗口最大化后固定不变
 */
const Live2DCharacter: React.FC<Live2DCharacterProps> = ({ modelPath }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const modelRef = useRef<any>(null);
  const t = useT();

  // 右键菜单状态
  const contextMenuVisibleRef = useRef(false);
  const [contextMenu, _setContextMenu] = useState({
    visible: false,
    position: { x: 0, y: 0 },
    items: [] as MenuItem[],
  });
  const setContextMenu = (value: { visible: boolean; position: { x: number; y: number }; items: MenuItem[] } | ((prev: { visible: boolean; position: { x: number; y: number }; items: MenuItem[] }) => { visible: boolean; position: { x: number; y: number }; items: MenuItem[] })) => {
    if (typeof value === 'function') {
      _setContextMenu((prev) => {
        const next = value(prev);
        contextMenuVisibleRef.current = next.visible;
        return next;
      });
    } else {
      contextMenuVisibleRef.current = value.visible;
      _setContextMenu(value);
    }
  };

  // 缩放模式状态
  const [isScaleMode, setIsScaleMode] = useState(false);
  const [scaleValue, setScaleValue] = useState(1);
  const scaleModeRef = useRef(false);
  const scaleValueRef = useRef(1); // 用于在事件处理函数中访问最新的缩放值

  // 聊天气泡状态
  const chatBubbleVisibleRef = useRef(false);
  const [chatMessages, setChatMessages] = useState<ChatBubbleMessage[]>([]);
  const [bubbleAnchor, setBubbleAnchor] = useState({ modelX: 0, headY: 0, feetY: 0 });
  const bubbleAnchorRef = useRef({ modelX: 0, headY: 0, feetY: 0 });

  // 输入对话框状态
  const inputDialogVisibleRef = useRef(false);
  const [showInputDialog, _setShowInputDialog] = useState(false);
  const setShowInputDialog = (value: boolean) => {
    inputDialogVisibleRef.current = value;
    _setShowInputDialog(value);
  };

  // 拖拽状态（用于拖动模型位置）
  const dragStateRef = useRef({
    isDragging: false,
    longPressTimer: null as number | null,
    startMouseX: 0,
    startMouseY: 0,
    startModelX: 0,
    startModelY: 0,
  });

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

  // 保存窗口配置（缩放比例和模型偏移）
  const saveWindowConfig = async () => {
    try {
      if (!modelRef.current || !appRef.current) return;

      const win = await getCurrentWindow();

      await win.request('live2d/saveWindowConfig', [{
        scale: scaleValueRef.current,
        modelOffsetX: modelRef.current.x - appRef.current.screen.width / 2,
        modelOffsetY: modelRef.current.y - appRef.current.screen.height / 2,
      }]);

      console.log('[Live2D] 配置已保存, 缩放:', scaleValueRef.current);
    } catch (err) {
      console.error('[Live2D] 保存配置失败:', err);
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
      onContextMenu: null as ((e: MouseEvent) => void) | null,
      onWheel: null as ((e: WheelEvent) => void) | null,
      onMouseDownForScale: null as ((e: MouseEvent) => void) | null,
      onMouseMoveForDrag: null as ((e: MouseEvent) => void) | null,
      onMouseUpForDrag: null as ((e: MouseEvent) => void) | null,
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

        // 加载保存的配置
        let savedConfig = { scale: 1.0, modelOffsetX: 0, modelOffsetY: 0 };
        try {
          const win = await getCurrentWindow();
          savedConfig = await win.request<any>('live2d/getWindowConfig', []);
          console.log('[Live2D] 加载保存的配置:', savedConfig);
        } catch (err) {
          console.warn('[Live2D] 加载配置失败，使用默认值');
        }

        // 禁用自动交互
        model.autoInteract = false;

        // 居中显示并应用保存的偏移
        model.anchor.set(0.5);
        model.x = app.screen.width / 2 + (savedConfig.modelOffsetX || 0);
        model.y = app.screen.height / 2 + (savedConfig.modelOffsetY || 0);

        // 先添加到舞台（让模型开始渲染）
        app.stage.addChild(model);

        // 更新模型头部/脚部 Y 坐标（用于气泡定位）
        const updateModelTopY = () => {
          if (!model) return;
          const halfH = model.height * model.scale.y * 0.5;
          setBubbleAnchor({
            modelX: model.x,
            headY: model.y - halfH,
            feetY: model.y + halfH,
          });
        };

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

          // 计算初始气泡位置
          updateModelTopY();
        });

        // 获取当前窗口对象
        let currentWindow = await getCurrentWindow();
        const windowId = currentWindow.getId();

        // 确保窗口始终置顶
        try {
          await currentWindow.request('window/setAlwaysOnTop', [windowId, true]);
          console.log('[Live2D] 窗口置顶已启用');
        } catch (err) {
          console.error(`[Live2D] ${t('character.window.setAlwaysOnTopFailed')}:`, err);
        }

        // 注册显示输入对话框的处理器（供后端通过 transport 调用）
        currentWindow.registerMethod('showInputDialog', () => {
          setShowInputDialog(true);
        });

        // 注册接收聊天消息的处理器
        currentWindow.registerMethod('live2d/onChatMessage', (msg: ChatBubbleMessage) => {
          setChatMessages(prev => {
            const idx = prev.findIndex(m => m.id === msg.id);
            if (idx >= 0) {
              // 流式更新：替换已有消息
              const next = [...prev];
              next[idx] = msg;
              return next;
            }
            // 新消息：追加并限制数量
            const next = [...prev, msg];
            if (next.length > 20) next.shift();
            return next;
          });
        });

        // 鼠标移动时检测是否在模型或气泡上，控制窗口穿透
        eventHandlers.onMouseMoveForHitTest = (e: MouseEvent) => {
          // 添加安全检查，防止组件卸载后仍然调用
          if (!mounted || !model || !currentWindow || !app || !app.renderer) return;

          // 拖拽中不切换穿透状态，避免拖拽中断
          if (dragStateRef.current.isDragging) return;

          // 右键菜单/输入框可见时完全禁用穿透
          if (contextMenuVisibleRef.current || inputDialogVisibleRef.current) {
            currentWindow.request('window/setIgnoreMouseEvents', [currentWindow.getId(), false]);
            return;
          }

          const mx = e.clientX;
          const my = e.clientY;

          // 检测鼠标是否在聊天气泡区域内（CSS 坐标）
          let isOnBubble = false;
          if (chatBubbleVisibleRef.current) {
            const anchor = bubbleAnchorRef.current;
            const bubbleW = 360;
            const bubbleX = anchor.modelX - bubbleW / 2;
            const screenCenterY = window.innerHeight / 2;
            const modelCenterY = (anchor.headY + anchor.feetY) / 2;
            if (modelCenterY > screenCenterY) {
              // 气泡在头上方
              const bubbleBottom = anchor.headY;
              const bubbleTop = bubbleBottom - 300;
              isOnBubble = mx >= bubbleX && mx <= bubbleX + bubbleW && my >= bubbleTop && my <= bubbleBottom;
            } else {
              // 气泡在脚下
              const bubbleTop = anchor.feetY;
              const bubbleBottom = bubbleTop + 300;
              isOnBubble = mx >= bubbleX && mx <= bubbleX + bubbleW && my >= bubbleTop && my <= bubbleBottom;
            }
          }

          // 检测鼠标是否在模型上
          const rect = canvas.getBoundingClientRect();
          const point = new PIXI.Point(
            (mx - rect.left) * app.renderer.resolution,
            (my - rect.top) * app.renderer.resolution
          );
          const isOnModel = model.containsPoint(point);

          // 只有鼠标在模型或气泡上时禁用穿透，其他区域保持穿透
          const shouldBlock = isOnModel || isOnBubble;
          currentWindow.request('window/setIgnoreMouseEvents', [currentWindow.getId(), !shouldBlock]);
        };

        window.addEventListener('mousemove', eventHandlers.onMouseMoveForHitTest);

        // PIXI 事件：点击播放动作 / 长按拖拽模型
        const onPointerDown = (e: any) => {
          // 右键点击不触发
          if (e.data?.button === 2) return;

          const drag = dragStateRef.current;
          drag.startMouseX = e.data.global.x;
          drag.startMouseY = e.data.global.y;
          drag.startModelX = model.x;
          drag.startModelY = model.y;
          drag.isDragging = false;

          // 启动长按计时器（2秒后进入拖拽模式）
          drag.longPressTimer = window.setTimeout(() => {
            drag.isDragging = true;
            if (canvas) canvas.style.cursor = 'move';
            console.log('[Live2D] 长按触发，进入拖拽模式');
          }, 1000);
        };

        // 全局鼠标移动：未拖拽时检测移动取消长按，拖拽中移动模型
        eventHandlers.onMouseMoveForDrag = (e: MouseEvent) => {
          const drag = dragStateRef.current;
          if (!drag.longPressTimer && !drag.isDragging) return;

          const rect = canvas.getBoundingClientRect();
          // 转换为 PIXI 坐标（与 pointerdown 的 e.data.global 一致）
          const x = (e.clientX - rect.left) * (app.renderer.resolution || 1);
          const y = (e.clientY - rect.top) * (app.renderer.resolution || 1);

          if (!drag.isDragging && drag.longPressTimer) {
            // 还在等待长按，移动超过 5px 则取消
            const dx = x - drag.startMouseX;
            const dy = y - drag.startMouseY;
            if (dx * dx + dy * dy > 25) {
              clearTimeout(drag.longPressTimer);
              drag.longPressTimer = null;
            }
          } else if (drag.isDragging) {
            // 拖拽中，更新模型位置
            model.x = drag.startModelX + (x - drag.startMouseX);
            model.y = drag.startModelY + (y - drag.startMouseY);
            updateModelTopY();
          }
        };

        // 全局鼠标松开：结束拖拽或播放动作
        eventHandlers.onMouseUpForDrag = () => {
          const drag = dragStateRef.current;

          if (drag.isDragging) {
            // 结束拖拽，保存配置
            drag.isDragging = false;
            if (canvas) canvas.style.cursor = 'pointer';
            saveWindowConfig();
            console.log('[Live2D] 拖拽结束，模型位置:', model.x, model.y);
          } else if (drag.longPressTimer) {
            // 未进入拖拽，清除计时器，播放随机动作
            clearTimeout(drag.longPressTimer);
            drag.longPressTimer = null;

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
        };

        // 绑定事件
        model.on('pointerdown', onPointerDown);
        window.addEventListener('mousemove', eventHandlers.onMouseMoveForDrag);
        window.addEventListener('mouseup', eventHandlers.onMouseUpForDrag);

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

          // 构建完整菜单
          const menuItems: MenuItem[] = [
            {
              id: 'motions',
              label: t('character.menu.motions'),
              icon: '🎭', // 动作图标
              submenu: motionMenuItems,
            },
            scaleMenuItem,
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

          // 更新气泡位置
          updateModelTopY();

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

      // 清除长按计时器
      if (dragStateRef.current.longPressTimer) {
        clearTimeout(dragStateRef.current.longPressTimer);
        dragStateRef.current.longPressTimer = null;
      }

      // 移除所有事件监听器
      if (eventHandlers.onMouseMoveForHitTest) {
        window.removeEventListener('mousemove', eventHandlers.onMouseMoveForHitTest);
      }
      if (eventHandlers.onMouseMoveForDrag) {
        window.removeEventListener('mousemove', eventHandlers.onMouseMoveForDrag);
      }
      if (eventHandlers.onMouseUpForDrag) {
        window.removeEventListener('mouseup', eventHandlers.onMouseUpForDrag);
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

  // 同步聊天气泡可见状态和锚点到 ref
  useEffect(() => {
    chatBubbleVisibleRef.current = chatMessages.length > 0;
  }, [chatMessages]);

  useEffect(() => {
    bubbleAnchorRef.current = bubbleAnchor;
  }, [bubbleAnchor]);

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
      {/* 聊天气泡 */}
      <ChatBubble messages={chatMessages} modelX={bubbleAnchor.modelX} headY={bubbleAnchor.headY} feetY={bubbleAnchor.feetY} onClose={() => setChatMessages([])} />
      {/* 输入对话框 */}
      <InputDialog
        visible={showInputDialog}
        onClose={() => setShowInputDialog(false)}
      />
    </>
  );
};

export default Live2DCharacter;
