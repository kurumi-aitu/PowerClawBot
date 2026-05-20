# PowerClawBot Desktop

基于 React + TypeScript + Electron 的桌面端应用

## 技术栈

- **前端框架**: React 18
- **样式**: Tailwind CSS + shadcn/ui
- **桌面端**: Electron
- **构建工具**: Vite
- **语言**: TypeScript

## 开发

```bash
# 安装依赖
pnpm install

# 启动开发服务器
pnpm run dev

# 在另一个终端启动 Electron
pnpm run electron:dev

# 或者使用并发启动（需要安装 concurrently）
# pnpm run electron:dev
```

## 构建

```bash
# 构建前端
pnpm run build

# 构建 Electron 应用
pnpm run electron:build
```

## 功能特性

### 已实现
- ✅ 登录界面
- ✅ 主界面布局（顶部状态栏、左侧导航、主内容区）
- ✅ 无边框窗口 + 自定义标题栏
- ✅ 黑色极客主题 + 浅色主题切换
- ✅ 主控枢纽（Chat）
- ✅ 数据总览（Dashboard）
- ✅ 系统设置（Settings）
- ✅ 聊天抽屉（Chat Drawer）
- ✅ 认证系统（JWT）
- ✅ 状态管理（Context API）
- ✅ 国际化支持（中文/英文）

### 待完善
- 🔄 任务详情界面（完整版）
- 🔄 系统日志界面（完整版）
- 🔄 团队管理、智能体库、技能引擎、MCP 工具（完整版）
- 🔄 WebSocket 实时通信
- 🔄 Gateway 服务集成

## 项目结构

```
packages/desktop/
├── electron/           # Electron 主进程和预加载脚本
├── src/
│   ├── components/    # React 组件
│   │   ├── layout/   # 布局组件
│   │   ├── chat/     # 聊天组件
│   │   ├── views/    # 视图组件
│   │   └── ui/       # shadcn/ui 组件
│   ├── context/      # React Context
│   ├── hooks/        # 自定义 Hooks
│   ├── services/     # API 服务层
│   ├── styles/       # 全局样式
│   ├── types/        # TypeScript 类型
│   ├── lib/          # 工具函数
│   ├── App.tsx       # 根组件
│   └── main.tsx      # 应用入口
├── index.html
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── tsconfig.json
```

## API 集成

应用通过 `src/services/api.ts` 与 gateway 后端通信。默认 API 地址为 `http://localhost:3000/api`。

可通过 `.env` 文件配置：

```env
VITE_API_BASE_URL=http://localhost:3000/api
VITE_WS_BASE_URL=ws://localhost:3000/ws
```

## 主题与语言

### 主题
应用支持两种主题：
- **黑色极客主题**（默认）：深色背景 + indigo 主色调
- **浅色主题**：白色背景 + 浅色系

### 语言
应用支持两种语言：
- **简体中文**（默认）
- **English**

主题和语言都可以在设置界面实时切换，切换后立即生效。

## 国际化

国际化基于轻量级的自定义实现，不依赖外部库。

### 添加新语言

1. 在 `src/locales/` 目录下创建新的语言文件，例如 `ja-JP.json`
2. 复制 `zh-CN.json` 的结构并翻译内容
3. 在 `src/locales/index.ts` 中注册新语言：

```typescript
import jaJP from './ja-JP.json';

export const translations = {
  'zh-CN': zhCN,
  'en-US': enUS,
  'ja-JP': jaJP,  // 新增
} as const;

export const languages = [
  { code: 'zh-CN', name: '简体中文', nativeName: '简体中文' },
  { code: 'en-US', name: 'English', nativeName: 'English' },
  { code: 'ja-JP', name: '日本語', nativeName: '日本語' },  // 新增
];
```

### 使用翻译

在组件中使用 `useT` Hook：

```tsx
import { useT } from '@/context/LanguageContext';

function MyComponent() {
  const t = useT();
  
  return (
    <div>
      <h1>{t('common.loading')}</h1>
      <p>{t('chat.welcomeMessage')}</p>
      {/* 支持参数替换 */}
      <p>{t('chat.workflowGenerated', { count: 3 })}</p>
    </div>
  );
}
```

## License

MIT
