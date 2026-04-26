# commit_10 消息总线驱动的工作流接口设计文档

## 1. 概述
本设计提供一种基于消息总线（Message Bus）驱动、支持多个 IssueBoard 的 Agent/AgentGroup 工作流接口。
- **消息总线**：作为中心化的消息传递基础设施，负责管理多个 IssueBoard，并将消息可靠地路由到相应的 Agent 或 AgentGroup。
- **IssueBoard**：代表一个看板，包含若干 Issue，是工作流的领域对象容器。
- **Agent/AgentGroup**：处理消息的执行单元，可订阅特定 IssueBoard 的事件并作出反应，从而驱动业务流程流转。
- 所有接口使用 TypeScript 定义，强调类型安全和可扩展性。

## 2. 核心概念

| 概念 | 说明 |
|------|------|
| `IBoardMessage` | 总线上传递的消息，包含类型、负载和时间戳。 |
| `IAgent` | 能够处理消息的独立工作单元，可由人、自动化脚本或外部服务实现。 |
| `IAgentGroup` | 一组 Agent 的集合，支持内部任务分发逻辑。 |
| `IIssueBoard` | 一个具体的任务看板，包含若干 Issue，是工作流的领域对象容器。 |
| `IMessageBus` | 顶层消息总线接口，管理 Board 和订阅关系，负责发布和投递消息。 |

## 3. 接口定义

### 3.1 基础消息结构
```typescript
/**
 * 看板消息类型
 */
export interface BoardMessageType {
    /**
     * Issue 创建事件
     */
    issueCreated: 'issue.created';

    /**
     * Issue 更新事件
     */
    issueUpdated: 'issue.updated';

    /**
     * Issue 删除事件
     */
    issueDeleted: 'issue.deleted';
}
/**
 * 订阅事件
 */
export enum SubscribeEvent {
    subscribe: 'subscribe',
    unsubscribe: 'unsubscribe',
}

/**
 * 看板消息
 */
export interface IBoardMessage {
    id: string;          // 消息唯一标识
    /**
     * IssueBoard ID
     */
    issueBoardId: string;
    type: BoardMessageType;        // 消息类型，例如 'issue.created'
    payload: MessageSession;   // 携带的业务数据
    timestamp: number;   // 消息产生时间（毫秒时间戳）
}

/**
 * IssueBoard
 */
export interface IIssueBoard {

    /**
     * IssueBoard ID
     */
    id: string;          // 看板唯一标识
    /**
     * 看板名称
     */
    name: string;

    /**
     * 看板描述
     */
    description: string;

    /**
     * 看板消息列表
     */
    messages: IBoardMessage[];

    /**
     * 订阅者列表
     */
    subscribers: RunAgentInfo[];

    /**
     * 订阅事件
     */
    events: SubscribeMessage[];
}

/**
 * 订阅消息
 */
export interface SubscribeMessage {
    /**
     * IssueBoard ID
     */
    issueBoardId: string;

    /**
     * 订阅则
     */
    subscriber: RunAgentInfo;

    /**
     * 订阅事件
     */
    event: SubscribeEvent;
}

/**
 * 消息总线
 */
export interface IMessageBus {
    /**
     * 消息会话ID
     */
    sessionId: string;

    /**
     * IssueBoard 列表
     */
    issueBoards: IIssueBoard[];

    /**
     * 处理 IssueBoard 消息
     */
    onBoardMessage: (message: IBoardMessage) => Promise<void>;

    /**
     * 处理订阅者消息
     */
    handleSubscribeBoardMessage: (message: SubscribeMessage) => Promise<void>;
}

```