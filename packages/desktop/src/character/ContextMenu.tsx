import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export interface MenuItem {
  id: string;
  label: string;
  icon?: string; // 图标（emoji 或字符）
  onClick?: () => void;
  submenu?: MenuItem[];
  disabled?: boolean;
}

interface ContextMenuProps {
  /** 菜单项列表 */
  items: MenuItem[];
  /** 是否显示菜单 */
  visible: boolean;
  /** 菜单位置 */
  position: { x: number; y: number };
  /** 关闭菜单的回调 */
  onClose: () => void;
}

interface MenuItemComponentProps {
  item: MenuItem;
  onClose: () => void;
  depth?: number;
}

/**
 * 菜单项组件（支持递归渲染子菜单）
 */
const MenuItemComponent: React.FC<MenuItemComponentProps> = ({ item, onClose, depth = 0 }) => {
  const [showSubmenu, setShowSubmenu] = useState(false);
  const itemRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const [submenuPosition, setSubmenuPosition] = useState({ x: 0, y: 0 });
  const closeTimerRef = useRef<number | null>(null);

  // 当子菜单显示时，计算并设置位置（包含边界检测）
  useEffect(() => {
    if (showSubmenu && item.submenu && itemRef.current) {
      const rect = itemRef.current.getBoundingClientRect();
      let x = rect.right - 2;
      let y = rect.top;

      // 边界检测：确保子菜单不超出窗口
      const menuWidth = 160; // 最小宽度
      const menuHeight = item.submenu.length * 40; // 估算高度（每项约40px）

      // 右侧边界检测
      if (x + menuWidth > window.innerWidth) {
        // 如果右侧放不下，放在左侧
        x = rect.left - menuWidth + 2;
      }

      // 底部边界检测
      if (y + menuHeight > window.innerHeight) {
        // 如果底部放不下，向上调整
        y = Math.max(0, window.innerHeight - menuHeight - 10);
      }

      // 顶部边界检测
      if (y < 0) {
        y = 0;
      }

      const newPosition = { x, y };
      setSubmenuPosition(newPosition);
    }
  }, [showSubmenu, item.submenu, item.label]);

  // 处理点击
  const handleClick = () => {
    if (item.disabled) return;

    if (item.submenu) {
      // 有子菜单，切换展开状态
      setShowSubmenu(!showSubmenu);
      return;
    }

    // 执行点击回调
    item.onClick?.();
    onClose();
  };

  // 处理鼠标进入
  const handleMouseEnter = () => {
    // 取消任何待执行的关闭定时器
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (item.submenu) {
      setShowSubmenu(true);
    }
  };

  // 处理鼠标离开
  const handleMouseLeave = () => {
    if (item.submenu) {
      // 延迟关闭子菜单，给用户时间移动到子菜单
      closeTimerRef.current = window.setTimeout(() => {
        setShowSubmenu(false);
        closeTimerRef.current = null;
      }, 800); // 增加到800ms，给用户更多时间
    }
  };

  // 清理定时器
  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div
        ref={itemRef}
        className={`context-menu-item ${item.disabled ? 'disabled' : ''}`}
        onClick={handleClick}
        style={{
          padding: '8px 12px',
          cursor: item.disabled ? 'not-allowed' : 'pointer',
          color: item.disabled ? 'rgba(255, 255, 255, 0.3)' : 'rgba(255, 255, 255, 0.9)',
          fontSize: '13px',
          borderRadius: '4px',
          transition: 'background-color 0.15s',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          userSelect: 'none',
          backgroundColor: showSubmenu ? 'rgba(99, 102, 241, 0.2)' : 'transparent',
          whiteSpace: 'nowrap', // 防止文本换行
          overflow: 'hidden',
          textOverflow: 'ellipsis', // 超出显示省略号
        }}
        onMouseOver={(e) => {
          if (!item.disabled && e.currentTarget === e.target) {
            e.currentTarget.style.backgroundColor = 'rgba(99, 102, 241, 0.2)';
          }
        }}
        onMouseOut={(e) => {
          if (!showSubmenu && e.currentTarget === e.target) {
            e.currentTarget.style.backgroundColor = 'transparent';
          }
        }}
        title={item.label} // 鼠标悬停显示完整文本
      >
        {item.icon && (
          <span style={{ marginRight: '8px', fontSize: '16px' }}>{item.icon}</span>
        )}
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {item.label}
        </span>
        {item.submenu && (
          <span style={{ marginLeft: '8px', opacity: 0.6, flexShrink: 0 }}>▶</span>
        )}
      </div>

      {/* 渲染子菜单 - 使用 Portal 渲染到 body */}
      {(() => {
        const shouldShow = showSubmenu && item.submenu;
        return shouldShow && item.submenu ? createPortal(
          <div
            ref={submenuRef}
            className="context-submenu custom-scrollbar"
            onMouseEnter={() => {
              if (closeTimerRef.current) {
                clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
              setShowSubmenu(true);
            }}
            onMouseLeave={handleMouseLeave}
            style={{
              position: 'fixed',
              left: `${submenuPosition.x}px`,
              top: `${submenuPosition.y}px`,
              minWidth: '160px',
              maxWidth: '300px',
              maxHeight: '80vh', // 最大高度为视口的80%
              overflowY: 'auto', // 超出时显示滚动条
              backgroundColor: 'rgba(30, 30, 30, 0.95)',
              backdropFilter: 'blur(10px)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '6px',
              padding: '4px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
              zIndex: 10001 + depth,
              pointerEvents: 'auto', // 确保可以接收鼠标事件
            }}
          >
            {item.submenu.map((subitem) => (
              <MenuItemComponent
                key={subitem.id}
                item={subitem}
                onClose={onClose}
                depth={depth + 1}
              />
            ))}
          </div>,
          document.body // 渲染到 body 下，避免被父容器影响
        ) : null;
      })()}
    </div>
  );
};

/**
 * 右键上下文菜单组件
 * 支持多层嵌套子菜单（递归渲染）
 * 一级菜单以图标模式显示（无背景）
 */
const ContextMenu: React.FC<ContextMenuProps> = ({ items, visible, position, onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);

  // 点击外部关闭菜单
  useEffect(() => {
    if (!visible) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    // 延迟绑定，避免立即触发
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 0);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [visible, onClose]);

  // 按 ESC 键关闭菜单
  useEffect(() => {
    if (!visible) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('keydown', handleEsc);
    };
  }, [visible, onClose]);

  if (!visible) return null;

  return (
    <div
      ref={menuRef}
      className="context-menu"
      style={{
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        display: 'flex',
        flexDirection: 'column', // 垂直排列图标
        gap: '4px',
        backgroundColor: 'rgba(30, 30, 30, 0.95)', // 恢复背景
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: '8px',
        padding: '6px',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
        zIndex: 10000,
        pointerEvents: 'auto',
      }}
    >
      {items.map((item) => {
        const isHovered = hoveredItemId === item.id;
        return (
          <div key={item.id}>
            <div
              onMouseEnter={() => setHoveredItemId(item.id)}
              onMouseLeave={() => {
                // 不要立即清除，让子菜单自己管理
              }}
              onClick={() => {
                // 如果没有子菜单，执行点击事件
                if (!item.submenu && item.onClick) {
                  item.onClick();
                  onClose();
                }
              }}
              style={{
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                cursor: 'pointer',
                borderRadius: '6px',
                backgroundColor: isHovered ? 'rgba(99, 102, 241, 0.3)' : 'transparent',
                transition: 'background-color 0.15s',
                userSelect: 'none',
              }}
              title={item.label} // 悬停显示名称
            >
              {item.icon || '📋'}
            </div>
            {/* 渲染子菜单 */}
            {isHovered && item.submenu && (
              <IconMenuSubmenu
                item={item}
                parentPosition={position}
                onClose={onClose}
                onHoverChange={(hovering) => {
                  // 当子菜单失去悬停时，也清除父菜单的悬停状态
                  if (!hovering) {
                    setHoveredItemId(null);
                  }
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

/**
 * 图标菜单的子菜单组件
 */
interface IconMenuSubmenuProps {
  item: MenuItem;
  parentPosition: { x: number; y: number };
  onClose: () => void;
  onHoverChange?: (hovering: boolean) => void;
}

const IconMenuSubmenu: React.FC<IconMenuSubmenuProps> = ({ item, parentPosition, onClose, onHoverChange }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const leaveTimerRef = useRef<number | null>(null);

  if (!item.submenu) return null;

  // 计算子菜单位置（在图标右侧）
  const position = {
    x: parentPosition.x + 48, // 图标宽度 + 间距
    y: parentPosition.y,
  };

  const handleMouseEnter = () => {
    // 取消离开定时器
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    onHoverChange?.(true);
  };

  const handleMouseLeave = () => {
    // 延迟关闭，给用户时间重新进入
    leaveTimerRef.current = window.setTimeout(() => {
      onHoverChange?.(false);
      leaveTimerRef.current = null;
    }, 500);
  };

  // 清理定时器
  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) {
        clearTimeout(leaveTimerRef.current);
      }
    };
  }, []);

  return createPortal(
    <div
      ref={menuRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        minWidth: '160px',
        maxWidth: '300px',
        maxHeight: '80vh',
        overflowY: 'auto',
        backgroundColor: 'rgba(30, 30, 30, 0.95)',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: '6px',
        padding: '4px',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
        zIndex: 10001,
        pointerEvents: 'auto',
      }}
      className="custom-scrollbar"
    >
      {item.submenu.map((subitem) => (
        <MenuItemComponent
          key={subitem.id}
          item={subitem}
          onClose={onClose}
          depth={1}
        />
      ))}
    </div>,
    document.body
  );
};

export default ContextMenu;
