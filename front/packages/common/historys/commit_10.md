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

## 4. MessageRunType 路由与运行策略

`MessageRunType` 决定一条 `MessageSession` 在被发布到总线后，应当以何种方式被分发与执行。每种类型对应一种独立的运行策略（Strategy），由消息总线在 `onBoardMessage` 中根据 `payload.runMessageAsType` 选择执行。

```typescript
/**
 * 消息运行类型（已存在于 MessageSession.ts）
 */
export enum MessageRunType {
    /**
     * 路由到一个具体的智能体或群智能体
     * - 必须配合 MessageSession.runAgent 使用
     */
    ToAgentOrGroup = "toAgentOrGroup",

    /**
     * 通过消息总线广播至 IssueBoard 的所有订阅者
     * - 由 IssueBoard.subscribers 决定投递范围
     */
    MessageBus = "messageBus",
}
```

### 4.1 运行策略接口

为每种 `MessageRunType` 定义一个独立的策略实现，便于扩展未来的运行模式（如定时调度、人工审批等）。

```typescript
/**
 * 消息运行策略上下文
 */
export interface IMessageRunContext {
    /**
     * 消息总线引用，便于策略内部继续派发消息
     */
    bus: IMessageBus;

    /**
     * 触发该次运行的 IssueBoard
     */
    board: IIssueBoard;

    /**
     * 触发该次运行的总线消息
     */
    message: IBoardMessage;
}

/**
 * 消息运行策略
 *
 * 不同的 MessageRunType 通过实现此接口接入消息总线
 */
export interface IMessageRunStrategy {
    /**
     * 当前策略匹配的消息运行类型
     */
    readonly runType: MessageRunType;

    /**
     * 在消息抵达 IssueBoard 后被调用
     */
    dispatch(context: IMessageRunContext): Promise<void>;
}
```

### 4.2 ToAgentOrGroup —— 单点投递

适用于 **一对一** 或 **一对群** 的明确路由场景，通常用于由用户、上游 Agent 或编排器明确指定下一步执行者。

- 路由依据：`MessageSession.runAgent`（`RunAgentInfo`）
- 执行者匹配：根据 `runAgent.type` 区分 `Agent` 与 `Group`
- 适合场景：流水线中固定下一节点、@某个 Agent 回复、人机对话回话

```typescript
/**
 * 处理 MessageRunType.ToAgentOrGroup
 */
export interface IToAgentOrGroupStrategy extends IMessageRunStrategy {
    /**
     * 解析目标 Agent 或 AgentGroup
     */
    resolveTarget(session: MessageSession): Promise<IAgent | IAgentGroup>;

    /**
     * 将消息投递到指定目标
     * - 单 Agent：直接调用其 IAgentRuntime.run(session)
     * - AgentGroup：由组内的分发逻辑（轮询 / 负载 / 角色匹配）决定具体 Agent
     */
    deliver(target: IAgent | IAgentGroup, session: MessageSession): Promise<void>;
}
```

执行流程：

1. `IMessageBus.onBoardMessage` 收到 `IBoardMessage`，识别 `payload.runMessageAsType === ToAgentOrGroup`。
2. 通过 `runAgent.name` 与 `runAgent.type` 在注册表中查找目标。
3. 命中 Agent：调用 `IAgentRuntime.run(session)`。
4. 命中 AgentGroup：交由 `IAgentGroup.dispatch(session)` 进行内部分发。
5. 投递失败时按 §7 的错误策略处理。

### 4.3 MessageBus —— 订阅广播

适用于 **一对多 / 事件驱动** 场景，消息进入 IssueBoard 后由所有订阅者各自做出反应。

- 路由依据：`IIssueBoard.subscribers`（`RunAgentInfo[]`）
- 过滤条件：可结合 `IBoardMessage.type`（如 `issue.created` / `issue.updated`）
- 适合场景：状态变更通知、看板事件订阅、跨 Agent 协作

```typescript
/**
 * 处理 MessageRunType.MessageBus
 */
export interface IMessageBusStrategy extends IMessageRunStrategy {
    /**
     * 根据消息类型筛选合格订阅者
     */
    filterSubscribers(
        board: IIssueBoard,
        message: IBoardMessage,
    ): Promise<RunAgentInfo[]>;

    /**
     * 将消息广播到所有订阅者
     * - 默认并行投递，单个失败不影响其它订阅者
     */
    broadcast(
        subscribers: RunAgentInfo[],
        message: IBoardMessage,
    ): Promise<void>;
}
```

执行流程：

1. `IMessageBus.onBoardMessage` 识别 `payload.runMessageAsType === MessageBus`。
2. 通过 `issueBoardId` 找到目标 `IIssueBoard`。
3. 调用 `filterSubscribers` 得到符合条件的订阅者列表。
4. 通过 `broadcast` 并行将消息派发到每个订阅者对应的 `IAgentRuntime`。
5. 持久化消息至 `IIssueBoard.messages`，便于回放与审计。

### 4.4 策略选择伪代码

```typescript
async function onBoardMessage(message: IBoardMessage): Promise<void> {
    const board = this.issueBoards.find(b => b.id === message.issueBoardId);
    if (!board) throw new Error(`IssueBoard ${message.issueBoardId} not found`);

    const runType = message.payload.runMessageAsType ?? MessageRunType.MessageBus;
    const strategy = this.strategies.get(runType);
    if (!strategy) throw new Error(`No strategy for runType=${runType}`);

    await strategy.dispatch({ bus: this, board, message });
    board.messages.push(message);
}
```

## 5. 消息生命周期

```
 producer ──► IMessageBus.onBoardMessage
                      │
                      ▼
            ┌─────────────────────┐
            │  resolve IssueBoard │
            └──────────┬──────────┘
                       ▼
            ┌─────────────────────────┐
            │ select IMessageRunStrategy │
            │   by runMessageAsType   │
            └──────────┬──────────────┘
                       ▼
        ┌──────────────────────────────────┐
        │  ToAgentOrGroup ─► single deliver │
        │  MessageBus      ─► fan-out       │
        └──────────────────────────────────┘
                       ▼
                 persist & ack
```

| 阶段 | 关键行为 | 关联接口 |
|------|----------|----------|
| 接入 | 校验 `IBoardMessage` 格式与 `issueBoardId` 存在性 | `IMessageBus.onBoardMessage` |
| 路由 | 根据 `MessageRunType` 选择策略 | `IMessageRunStrategy` |
| 投递 | 单点 / 广播两种模式 | `IToAgentOrGroupStrategy`、`IMessageBusStrategy` |
| 执行 | Agent 进入 `IAgentRuntime.run` | `IAgentRuntime` |
| 持久 | 写入 `IIssueBoard.messages` | `IIssueBoard` |
| 反馈 | Agent 处理结果以新的 `IBoardMessage` 回写 | 同上 |

## 6. 订阅机制

`SubscribeMessage` 用于动态维护 `IIssueBoard.subscribers`，由 `handleSubscribeBoardMessage` 处理。

| 事件 | 行为 |
|------|------|
| `SubscribeEvent.subscribe` | 校验后将 `subscriber` 添加到 `IIssueBoard.subscribers`，并写入 `IIssueBoard.events` 留痕 |
| `SubscribeEvent.unsubscribe` | 将匹配的 `RunAgentInfo` 从 `subscribers` 中移除 |

建议约束：

- 同一 `RunAgentInfo`（`name` + `type`）在一个 IssueBoard 内幂等，重复订阅不应产生重复投递。
- 订阅变更应作为事件审计（`events`）保留，便于排查"为什么这个 Agent 没收到消息"。

## 7. 错误处理与可靠性

| 问题 | 推荐策略 |
|------|----------|
| 找不到 `IssueBoard` / 目标 Agent | 直接抛出错误并记录到 `events`，不进入重试 |
| Agent 运行时异常 | 由 `IAgentRuntime.run` 内部捕获，向总线回送错误类型的 `IBoardMessage` |
| 广播中部分订阅者失败 | 不影响其它订阅者；失败列表汇总后以独立消息回写 |
| 消息重复 | 以 `IBoardMessage.id` 作为幂等键，由策略内部去重 |
| 订阅竞态 | 订阅 / 取消订阅以串行方式处理，确保 `subscribers` 一致性 |

## 8. 与现有运行时的衔接

- `IAgentRuntime.run(session: MessageSession)` 是所有策略最终落地的执行入口。
- `MessageSession` 同时承担 **消息载体** 与 **运行指令** 两个角色，`runMessageAsType` 决定其在总线侧的分发方式，`runAgent` 决定其在单点模式下的目标。
- `IIssueBoard.messages` 与 `IWorkflowPromptContext` 中的会话语境互补：前者是面向看板视角的事件流，后者是面向单次会话的上下文树。

## 9. 扩展点

未来若需要引入新的运行模式，只需：

1. 在 `MessageRunType` 中新增一个枚举值（例如 `Scheduled`、`HumanApproval`）。
2. 实现一个新的 `IMessageRunStrategy`。
3. 通过 `IMessageBus` 的策略注册接口（例如 `registerStrategy(strategy)`）注入即可，无需改动核心分发逻辑。

这样消息总线本身保持稳定，运行模式呈插件式演进。
