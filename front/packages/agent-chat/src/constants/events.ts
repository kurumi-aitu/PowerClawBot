/**
 * 后端 WebSocket 事件常量
 * 对应 background/common/enums/enums.go 中的 ChannelMessageType
 */

// ==================== 特殊事件名称常量 ====================
// 对应 ChannelSpecialEvent 事件中的 name 字段
// 来源: background/agents/inner_tools/a2ui/a2ui_library.go
export const SpecialEventNames = {
  /** A2UI 创建 Surface */
  A2UI_CREATE_SURFACE: 'createSurface',
  /** A2UI 更新组件 */
  A2UI_UPDATE_COMPONENTS: 'updateComponents',
  /** A2UI 更新数据模型 */
  A2UI_UPDATE_DATA: 'updateDataModel',
  /** A2UI 删除 Surface */
  A2UI_DELETE_SURFACE: 'deleteSurface',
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

export interface A2UIUpdateComponentsEvent {
  surfaceId: string;
  components: any[];
  timestamp: number;
}

export interface A2UIUpdateDataModelEvent {
  surfaceId: string;
  path: string;
  value: any;
  timestamp: number;
}

export interface A2UICreateSurfaceEvent {
  surfaceId: string;
  catalogId: string;
  timestamp: number;
}

export interface A2UIDeleteSurfaceEvent {
  surfaceId: string;
  timestamp: number;
}

/**
 * A2UI 消息结构
 */
export interface A2UIMessage {
  version: string;
  createSurface?: A2UICreateSurfaceEvent;
  updateComponents?: A2UIUpdateComponentsEvent;
  updateDataModel?: A2UIUpdateDataModelEvent;
  deleteSurface?: A2UIDeleteSurfaceEvent;
}




