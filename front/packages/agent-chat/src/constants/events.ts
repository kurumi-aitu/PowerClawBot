/**
 * 后端 WebSocket 事件常量
 * 对应 background/common/enums/enums.go 中的 ChannelMessageType
 */

// ==================== 特殊事件名称常量 ====================
// 对应 ChannelSpecialEvent 事件中的 name 字段
// 来源: background/agents/inner_tools/a2ui/a2ui_library.go
export const SpecialEventNames = {
  /** A2UI 创建 Surface */
  A2UI_CREATE_SURFACE: 'a2ui_createSurface',
  /** A2UI 更新组件 */
  A2UI_UPDATE_COMPONENTS: 'a2ui_updateComponents',
  /** A2UI 更新数据模型 */
  A2UI_UPDATE_DATA: 'a2ui_updateData',
  /** A2UI 删除 Surface */
  A2UI_DELETE_SURFACE: 'a2ui_deleteSurface',
} as const;

export type SpecialEventName = typeof SpecialEventNames[keyof typeof SpecialEventNames];

// ==================== 特殊事件数据结构 ====================

/**
 * 特殊事件数据结构
 * 对应后端 ChannelSpecialEvent 事件的数据格式
 */
export interface SpecialEventData {
  /** 事件名称 */
  name: string;
  /** 事件数据 */
  data: any;
}

/**
 * A2UI 消息结构
 */
export interface A2UIMessage {
  version: string;
  createSurface?: {
    surfaceId: string;
    catalogId: string;
  };
  updateComponents?: {
    surfaceId: string;
    components: any[];
  };
  updateDataModel?: {
    surfaceId: string;
    path: string;
    value: any;
  };
  deleteSurface?: {
    surfaceId: string;
  };
}

/**
 * 判断是否为 A2UI 事件
 */
export const isA2UIEvent = (eventName: string): boolean => {
  return eventName.startsWith('a2ui_');
};
