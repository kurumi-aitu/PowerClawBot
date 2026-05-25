import React, { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  Paperclip, 
  Code2, 
  Monitor, 
  Smartphone, 
  RefreshCw, 
  TerminalSquare, 
  Bot, 
  User, 
  Copy, 
  Check,
  Maximize2,
  MoreVertical,
  Plus,
  Play,
  FileCode,
  Search,
  GitBranch,
  Settings,
  Folder,
  ChevronRight,
  X,
  LayoutTemplate,
  History,
  Save,
  GitCommit,
  Clock,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';

const MOCK_CODE = `import React, { useState } from 'react';

export default function TodoApp() {
  const [todos, setTodos] = useState([
    { id: 1, text: '完成产品需求文档', completed: true },
    { id: 2, text: '与设计团队确认 UI 规范', completed: false },
    { id: 3, text: '开发响应式前端页面', completed: false }
  ]);
  const [newTodo, setNewTodo] = useState('');

  const toggleTodo = (id) => {
    setTodos(todos.map(todo => 
      todo.id === id ? { ...todo, completed: !todo.completed } : todo
    ));
  };

  const addTodo = (e) => {
    e.preventDefault();
    if (!newTodo.trim()) return;
    setTodos([...todos, { id: Date.now(), text: newTodo, completed: false }]);
    setNewTodo('');
  };

  return (
    <div className="max-w-md mx-auto mt-10 p-6 bg-white rounded-xl shadow-sm border">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">我的待办</h1>
      
      <form onSubmit={addTodo} className="mb-6 flex gap-2">
        <input 
          type="text"
          value={newTodo}
          onChange={(e) => setNewTodo(e.target.value)}
          placeholder="添加新任务..."
          className="flex-1 px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
          添加
        </button>
      </form>

      <div className="space-y-3">
        {todos.map(todo => (
          <div key={todo.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
            <input 
              type="checkbox" 
              checked={todo.completed}
              onChange={() => toggleTodo(todo.id)}
              className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <span className={\`flex-1 \${todo.completed ? 'line-through text-gray-400' : 'text-gray-700'}\`}>
              {todo.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}`;

// 模拟轻量级的 VS Code 语法高亮
function highlightCode(line) {
  let html = line
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\b(import|export|default|from|const|return|function|if|else)\b/g, '<span class="text-[#569cd6]">$1</span>')
    .replace(/('.*?'|".*?"|`.*?`)/g, '<span class="text-[#ce9178]">$1</span>')
    .replace(/\b(\d+)\b/g, '<span class="text-[#b5cea8]">$1</span>')
    .replace(/&lt;([a-zA-Z0-9]+)/g, '&lt;<span class="text-[#569cd6]">$1</span>')
    .replace(/&lt;\/([a-zA-Z0-9]+)&gt;/g, '&lt;/<span class="text-[#569cd6]">$1</span>&gt;')
    .replace(/\b(className|onClick|onChange|onSubmit|value|type|placeholder|checked|key)\b=/g, '<span class="text-[#9cdcfe]">$1</span>=')
    .replace(/\b(useState|map|preventDefault|now|trim)\b/g, '<span class="text-[#dcdcaa]">$1</span>');
  return html || ' ';
}

export default function CodingAgent() {
  const [activeTab, setActiveTab] = useState('preview'); 
  const [deviceView, setDeviceView] = useState('desktop');
  const [inputValue, setInputValue] = useState('');
  const [copied, setCopied] = useState(false);
  const chatEndRef = useRef(null);

  // 界面状态控制
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // 版本控制状态
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [versionName, setVersionName] = useState('');
  const [versionDesc, setVersionDesc] = useState('');
  
  const [historyList, setHistoryList] = useState([
    { 
      id: 'v2', 
      name: '优化暗色模式适配', 
      desc: '调整了深色背景下的对比度，修复了部分边框看不清的问题。', 
      time: '11:15 AM', 
      active: true 
    },
    { 
      id: 'v1', 
      name: '初始版本', 
      desc: '生成了基础的 Todo List 界面和 React 逻辑结构。', 
      time: '10:02 AM', 
      active: false 
    }
  ]);

  const codeLines = MOCK_CODE.split('\n');

  // 模拟对话数据
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: 'ai',
      content: '你好！我是你的 AI 编程助手。想让我帮你构建什么应用？',
      time: '10:00 AM'
    },
    {
      id: 2,
      role: 'user',
      content: '帮我设计一个漂亮的待办事项 (Todo List) 网页界面，使用 Tailwind CSS，需要有添加、删除和完成状态的切换功能。',
      time: '10:01 AM'
    },
    {
      id: 3,
      role: 'ai',
      content: '没问题！我已经为您生成了一个现代化的待办事项应用界面。它包含了清晰的视觉层级、响应式设计以及您要求的所有交互功能。\n\n您可以在右侧实时查看预览，或者切换到"代码"标签页查看具体实现。',
      time: '10:02 AM',
      hasArtifact: true,
      artifactTitle: 'TodoApp.jsx'
    }
  ]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    setMessages([...messages, {
      id: Date.now(),
      role: 'user',
      content: inputValue,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }]);
    setInputValue('');
  };

  const copyCode = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveVersion = (e) => {
    e.preventDefault();
    if (!versionName.trim()) return;

    const newVersion = {
      id: `v${historyList.length + 1}`,
      name: versionName,
      desc: versionDesc,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      active: true
    };

    // 将其他版本设为非活跃，并将新版本加入头部
    const updatedHistory = historyList.map(h => ({ ...h, active: false }));
    setHistoryList([newVersion, ...updatedHistory]);
    
    setIsSaveModalOpen(false);
    setVersionName('');
    setVersionDesc('');
    setIsHistoryOpen(true); // 保存后自动打开时间线查看
  };

  const handleOpenInNewWindow = () => {
    // 实际项目中会打开真实的预览 URL
    alert("在真实应用中，这将在新标签页中打开预览地址: http://localhost:3000");
  };

  return (
    <div className="flex h-screen w-full bg-[#0E1117] text-gray-300 font-sans overflow-hidden relative">
      
      {/* ================= 左侧：聊天对话窗口 (支持折叠) ================= */}
      <div 
        className={`h-full border-r border-gray-800 bg-[#0E1117] flex-shrink-0 z-10 transition-all duration-300 ease-in-out ${
          isSidebarOpen ? 'w-full md:w-[400px] lg:w-[450px]' : 'w-0 border-r-0 overflow-hidden opacity-0 md:opacity-100'
        }`}
      >
        <div className="w-[100vw] md:w-[400px] lg:w-[450px] flex flex-col h-full">
          {/* 左侧头部 */}
          <header className="flex items-center justify-between p-4 border-b border-gray-800 bg-[#161B22]">
            <div className="flex items-center space-x-2">
              <div className="bg-blue-600 p-1.5 rounded-md">
                <TerminalSquare size={20} className="text-white" />
              </div>
              <h1 className="text-sm font-semibold text-gray-100">AI 编程助手</h1>
            </div>
            <button className="p-1.5 hover:bg-gray-800 rounded-md text-gray-400 hover:text-gray-100 transition-colors">
              <Plus size={18} />
            </button>
          </header>

          {/* 聊天内容区 */}
          <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`flex items-start max-w-[90%] space-x-3 ${msg.role === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}>
                  
                  {/* 头像 */}
                  <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-1 ${
                    msg.role === 'user' ? 'bg-gray-700' : 'bg-gradient-to-br from-blue-600 to-indigo-600'
                  }`}>
                    {msg.role === 'user' ? <User size={16} className="text-gray-300" /> : <Bot size={16} className="text-white" />}
                  </div>

                  {/* 消息气泡 */}
                  <div className="flex flex-col space-y-2">
                    <div className={`p-3 rounded-2xl text-sm leading-relaxed ${
                      msg.role === 'user' 
                        ? 'bg-blue-600 text-white rounded-tr-sm' 
                        : 'bg-[#161B22] border border-gray-800 text-gray-300 rounded-tl-sm'
                    }`}>
                      {msg.content}
                    </div>

                    {/* 生成的代码/组件卡片 (Artifact) */}
                    {msg.hasArtifact && (
                      <div className="mt-2 border border-gray-700 bg-[#0d1117] rounded-lg p-3 flex items-center justify-between cursor-pointer hover:border-gray-500 transition-colors">
                        <div className="flex items-center space-x-3">
                          <Code2 size={20} className="text-blue-400" />
                          <div>
                            <p className="text-sm font-medium text-gray-200">{msg.artifactTitle}</p>
                            <p className="text-xs text-gray-500">React Component</p>
                          </div>
                        </div>
                        <button className="px-3 py-1 text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-md transition-colors border border-gray-700">
                          查看
                        </button>
                      </div>
                    )}
                    
                    <span className={`text-xs text-gray-600 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
                      {msg.time}
                    </span>
                  </div>
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* 输入框区域 */}
          <div className="p-4 bg-[#161B22] border-t border-gray-800">
            <form 
              onSubmit={handleSendMessage}
              className="flex flex-col bg-[#0d1117] border border-gray-700 rounded-xl overflow-hidden focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-all"
            >
              <textarea
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="描述你想构建的功能或遇到的问题..."
                className="w-full bg-transparent text-sm text-gray-200 p-3 outline-none resize-none min-h-[80px]"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage(e);
                  }
                }}
              />
              <div className="flex items-center justify-between p-2 bg-[#0d1117]">
                <div className="flex items-center space-x-1">
                  <button type="button" className="p-2 text-gray-500 hover:text-gray-300 hover:bg-gray-800 rounded-lg transition-colors">
                    <Paperclip size={18} />
                  </button>
                </div>
                <button 
                  type="submit" 
                  disabled={!inputValue.trim()}
                  className="flex items-center justify-center p-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-800 disabled:text-gray-600 text-white rounded-lg transition-colors"
                >
                  <Send size={18} className={inputValue.trim() ? "translate-x-0.5" : ""} />
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* ================= 右侧：实时预览与代码区 ================= */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#0d1117] relative">
        
        {/* 右侧头部 (标签页和控制栏) */}
        <header className="flex items-center justify-between px-4 h-14 border-b border-gray-800 bg-[#161B22] z-10">
          
          {/* 左侧区域：侧边栏开关 + Tabs */}
          <div className="flex items-center">
            {/* 展开/折叠聊天侧边栏按钮 */}
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1.5 mr-3 text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded-md transition-colors"
              title={isSidebarOpen ? "收起聊天栏 (全屏)" : "展开聊天栏"}
            >
              {isSidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
            </button>

            {/* Tabs */}
            <div className="flex space-x-1 bg-[#0d1117] p-1 rounded-lg border border-gray-800">
              <button 
                onClick={() => setActiveTab('preview')}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'preview' 
                    ? 'bg-gray-800 text-white shadow-sm' 
                    : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
                }`}
              >
                <Play size={16} />
                <span>预览 (Preview)</span>
              </button>
              <button 
                onClick={() => setActiveTab('code')}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'code' 
                    ? 'bg-gray-800 text-white shadow-sm' 
                    : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
                }`}
              >
                <Code2 size={16} />
                <span>代码 (Code)</span>
              </button>
            </div>
          </div>

          {/* 右侧控制按钮 */}
          <div className="flex items-center space-x-1">
            {activeTab === 'preview' && (
              <div className="flex items-center space-x-1 mr-2 border-r border-gray-700 pr-2">
                <button 
                  onClick={() => setDeviceView('desktop')}
                  className={`p-1.5 rounded-md transition-colors ${deviceView === 'desktop' ? 'text-blue-400 bg-blue-900/30' : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'}`}
                  title="桌面视图"
                >
                  <Monitor size={18} />
                </button>
                <button 
                  onClick={() => setDeviceView('mobile')}
                  className={`p-1.5 rounded-md transition-colors ${deviceView === 'mobile' ? 'text-blue-400 bg-blue-900/30' : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'}`}
                  title="移动端视图"
                >
                  <Smartphone size={18} />
                </button>
              </div>
            )}
            
            {/* 版本控制相关按钮 */}
            <div className="flex items-center space-x-1 mr-2 border-r border-gray-700 pr-2">
              <button 
                onClick={() => setIsSaveModalOpen(true)}
                className="flex items-center space-x-1 px-2 py-1.5 text-blue-400 hover:bg-blue-900/30 rounded-md transition-colors text-sm font-medium"
                title="保存当前快照"
              >
                <Save size={16} />
                <span className="hidden lg:inline">保存快照</span>
              </button>
              <button 
                onClick={() => setIsHistoryOpen(!isHistoryOpen)}
                className={`flex items-center space-x-1 px-2 py-1.5 rounded-md transition-colors text-sm font-medium ${isHistoryOpen ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'}`}
                title="查看历史版本"
              >
                <History size={16} />
                <span className="hidden lg:inline">历史</span>
              </button>
            </div>

            {/* 在新标签页中打开 */}
            <button 
              onClick={handleOpenInNewWindow}
              className="p-1.5 text-gray-500 hover:text-gray-300 hover:bg-gray-800 rounded-md transition-colors mr-1" 
              title="在新浏览器标签页中打开"
            >
              <ExternalLink size={18} />
            </button>
            
            <button className="p-1.5 text-gray-500 hover:text-gray-300 hover:bg-gray-800 rounded-md transition-colors" title="全屏">
              <Maximize2 size={18} />
            </button>
          </div>
        </header>

        {/* 内容展示区 */}
        <div className="flex-1 overflow-hidden relative flex">
          
          {/* 主工作区 (Preview or Code) */}
          <div className="flex-1 h-full overflow-hidden relative">
            {/* ----- 预览模式 (Mock Rendered Component) ----- */}
            {activeTab === 'preview' && (
              <div className="w-full h-full bg-[#0E1117] flex items-center justify-center p-4 lg:p-8 overflow-y-auto">
                <div className={`bg-white text-gray-900 rounded-xl shadow-2xl overflow-hidden transition-all duration-300 ${
                  deviceView === 'mobile' ? 'w-[375px] h-[812px]' : 'w-full max-w-4xl h-full'
                }`}>
                  {deviceView === 'desktop' && (
                    <div className="h-10 bg-gray-100 border-b flex items-center px-4 space-x-2">
                      <div className="flex space-x-1.5">
                        <div className="w-3 h-3 rounded-full bg-red-400"></div>
                        <div className="w-3 h-3 rounded-full bg-yellow-400"></div>
                        <div className="w-3 h-3 rounded-full bg-green-400"></div>
                      </div>
                      <div className="flex-1 flex justify-center">
                        <div className="bg-white text-gray-500 text-xs px-24 py-1 rounded-md border shadow-sm flex items-center space-x-2">
                          <span>localhost:3000</span>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  <div className="w-full h-full overflow-y-auto bg-gray-50">
                    <MockTodoApp />
                  </div>
                </div>
              </div>
            )}

            {/* ----- 代码模式 (VS Code 风格模拟) ----- */}
            {activeTab === 'code' && (
              <div className="w-full h-full bg-[#1e1e1e] flex flex-col font-sans overflow-hidden">
                <div className="flex flex-1 overflow-hidden">
                  
                  {/* 1. 活动栏 (Activity Bar) */}
                  <div className="w-12 bg-[#333333] flex flex-col items-center py-3 space-y-5 text-[#858585]">
                    <FileCode size={24} strokeWidth={1.5} className="text-white border-l-2 border-white pl-[-2px]" />
                    <Search size={24} strokeWidth={1.5} className="hover:text-white cursor-pointer transition-colors" />
                    <GitBranch size={24} strokeWidth={1.5} className="hover:text-white cursor-pointer transition-colors" />
                    <LayoutTemplate size={24} strokeWidth={1.5} className="hover:text-white cursor-pointer transition-colors" />
                    <div className="flex-1" />
                    <Settings size={24} strokeWidth={1.5} className="hover:text-white cursor-pointer transition-colors" />
                  </div>

                  {/* 2. 侧边栏 (Explorer) */}
                  <div className="w-56 bg-[#252526] border-r border-[#1e1e1e] flex flex-col hidden md:flex">
                    <div className="px-4 py-3 text-[11px] font-semibold text-[#cccccc] uppercase tracking-wider">
                      Explorer
                    </div>
                    <div className="flex items-center px-1 py-1 cursor-pointer hover:bg-[#2a2d2e] text-[#cccccc]">
                      <ChevronRight size={16} />
                      <Folder size={14} className="mx-1 text-blue-400" fill="currentColor" fillOpacity={0.2} />
                      <span className="text-sm ml-1 font-medium text-[#cccccc]">src</span>
                    </div>
                    <div className="flex items-center px-1 py-1 cursor-pointer bg-[#37373d] text-white">
                      <span className="w-5" />
                      <FileCode size={14} className="mx-1 text-[#519aba]" />
                      <span className="text-sm ml-1 text-blue-300">TodoApp.jsx</span>
                    </div>
                  </div>

                  {/* 3. 编辑器主区域 (Editor Area) */}
                  <div className="flex-1 flex flex-col min-w-0 bg-[#1e1e1e]">
                    
                    {/* 编辑器 Tab 栏 */}
                    <div className="flex h-9 bg-[#2d2d2d] overflow-x-auto">
                      <div className="flex items-center px-3 bg-[#1e1e1e] border-t border-[#007acc] text-[#cccccc] min-w-[140px] cursor-pointer group">
                        <FileCode size={14} className="mr-2 text-[#519aba]" />
                        <span className="text-[13px] text-white">TodoApp.jsx</span>
                      </div>
                      <div className="ml-auto flex items-center pr-3">
                        <button 
                          onClick={copyCode} 
                          className="flex items-center space-x-1.5 px-2 py-1 hover:bg-[#333333] rounded text-[#cccccc] text-xs transition-colors"
                        >
                          {copied ? <Check size={14} className="text-[#89d185]" /> : <Copy size={14} />}
                          <span className={copied ? "text-[#89d185]" : ""}>{copied ? '已复制' : '复制'}</span>
                        </button>
                      </div>
                    </div>

                    {/* 面包屑导航 (Breadcrumbs) */}
                    <div className="flex items-center px-4 h-[22px] text-[12px] text-[#969696] bg-[#1e1e1e] shadow-sm z-10">
                      <span className="hover:text-[#cccccc] cursor-pointer">src</span>
                      <ChevronRight size={14} className="mx-0.5 opacity-70" />
                      <FileCode size={12} className="mx-1 text-[#519aba]" />
                      <span className="hover:text-[#cccccc] cursor-pointer">TodoApp.jsx</span>
                    </div>

                    {/* 代码内容区 (带行号) */}
                    <div className="flex-1 overflow-auto bg-[#1e1e1e] py-2 font-mono text-[13px] leading-[22px] tracking-wide custom-scrollbar">
                      {codeLines.map((line, index) => (
                        <div key={index} className="flex hover:bg-[#2a2d2e] group">
                          <div className="w-12 flex-shrink-0 text-right pr-4 text-[#858585] select-none opacity-60 group-hover:opacity-100 group-hover:text-[#c6c6c6] transition-colors">
                            {index + 1}
                          </div>
                          <div className="flex-1 whitespace-pre pl-2 text-[#d4d4d4]"
                               dangerouslySetInnerHTML={{ __html: highlightCode(line) }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 4. 底部状态栏 (Status Bar) */}
                <div className="h-6 bg-[#007acc] flex items-center justify-between px-3 text-white text-[11px] select-none">
                  <div className="flex items-center space-x-4 cursor-pointer">
                    <span className="flex items-center hover:bg-white/20 px-1 py-0.5 rounded transition-colors">
                      <GitBranch size={12} className="mr-1" /> main*
                    </span>
                    <span className="flex items-center hover:bg-white/20 px-1 py-0.5 rounded transition-colors">
                      <RefreshCw size={12} className="mr-1" /> 0 <span className="ml-1 opacity-80">⚠ 0</span>
                    </span>
                  </div>
                  <div className="flex items-center space-x-4">
                    <span className="hover:bg-white/20 px-1 py-0.5 rounded cursor-pointer transition-colors hidden sm:inline">UTF-8</span>
                    <span className="flex items-center hover:bg-white/20 px-1 py-0.5 rounded cursor-pointer transition-colors">
                      <Code2 size={12} className="mr-1" /> JavaScript React
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ----- 新增：历史记录遮罩层 (点击空白处关闭) ----- */}
          {isHistoryOpen && (
            <div 
              className="absolute inset-0 bg-black/20 z-20 transition-opacity"
              onClick={() => setIsHistoryOpen(false)}
            />
          )}

          {/* ----- 版本历史侧边抽屉面板 (Timeline) 改为绝对定位滑出 ----- */}
          <div className={`absolute top-0 right-0 w-80 h-full bg-[#161B22] border-l border-gray-800 flex flex-col shadow-[-20px_0_50px_rgba(0,0,0,0.5)] z-30 transform transition-transform duration-300 ease-in-out ${isHistoryOpen ? 'translate-x-0' : 'translate-x-full'}`}>
            <div className="p-4 border-b border-gray-800 flex items-center justify-between bg-[#161B22]">
              <div className="flex items-center space-x-2">
                <History size={18} className="text-gray-400" />
                  <h3 className="font-semibold text-gray-200">版本历史</h3>
                </div>
                <button onClick={() => setIsHistoryOpen(false)} className="text-gray-500 hover:text-gray-300">
                  <X size={18} />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                <div className="relative border-l-2 border-gray-700 ml-3 space-y-6 pb-4">
                  {historyList.map((item, index) => (
                    <div key={item.id} className="relative pl-6 group cursor-pointer">
                      {/* Timeline 圆点 */}
                      <div className={`absolute -left-[9px] top-1 w-4 h-4 rounded-full border-4 border-[#161B22] ${item.active ? 'bg-blue-500' : 'bg-gray-600 group-hover:bg-gray-400'} transition-colors`} />
                      
                      {/* 内容卡片 */}
                      <div className={`p-3 rounded-lg border ${item.active ? 'bg-blue-900/20 border-blue-800/50' : 'bg-[#0d1117] border-gray-800 group-hover:border-gray-600'} transition-all`}>
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-sm font-medium ${item.active ? 'text-blue-400' : 'text-gray-300'}`}>
                            {item.name}
                          </span>
                          {item.active && (
                            <span className="text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded">Current</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mb-2 line-clamp-2 leading-relaxed">
                          {item.desc || '没有提供版本描述'}
                        </p>
                        <div className="flex items-center text-[10px] text-gray-600 space-x-3">
                          <span className="flex items-center"><Clock size={10} className="mr-1"/> {item.time}</span>
                          <span className="flex items-center"><GitCommit size={10} className="mr-1"/> {item.id}</span>
                        </div>
                        
                        {/* 操作按钮 (非当前版本显示恢复) */}
                        {!item.active && (
                          <div className="mt-2 pt-2 border-t border-gray-800 hidden group-hover:flex">
                            <button className="text-xs text-blue-400 hover:text-blue-300 flex-1 text-center py-1 bg-blue-900/10 rounded">
                              恢复此版本
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

        </div>
      </div>

      {/* ================= 保存快照模态框 (Modal) ================= */}
      {isSaveModalOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#161B22] border border-gray-700 rounded-xl w-[400px] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-5 py-4 border-b border-gray-800 flex items-center justify-between bg-[#0d1117]">
              <div className="flex items-center space-x-2 text-gray-200">
                <Save size={18} className="text-blue-500" />
                <h2 className="font-semibold">保存当前版本快照</h2>
              </div>
              <button onClick={() => setIsSaveModalOpen(false)} className="text-gray-500 hover:text-gray-300">
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleSaveVersion} className="p-5 flex flex-col space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-400">版本名称 <span className="text-red-500">*</span></label>
                <input 
                  type="text" 
                  autoFocus
                  required
                  value={versionName}
                  onChange={(e) => setVersionName(e.target.value)}
                  placeholder="例如：v1.2 - 新增动画效果"
                  className="w-full bg-[#0d1117] border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                />
              </div>
              
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-400">版本描述 (可选)</label>
                <textarea 
                  value={versionDesc}
                  onChange={(e) => setVersionDesc(e.target.value)}
                  placeholder="简要描述此版本修改了哪些内容..."
                  rows={3}
                  className="w-full bg-[#0d1117] border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all resize-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 mt-4 pt-2">
                <button 
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-gray-200 hover:bg-gray-800 transition-colors"
                >
                  取消
                </button>
                <button 
                  type="submit"
                  disabled={!versionName.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  保存快照
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

// ================= 辅助组件：用于预览的 Mock App =================
function MockTodoApp() {
  const [todos, setTodos] = useState([
    { id: 1, text: '完善用户登录注册流程', completed: true },
    { id: 2, text: '实现暗色模式切换功能', completed: false },
    { id: 3, text: '优化首页加载速度 (LCP < 2.5s)', completed: false },
    { id: 4, text: '撰写 API 接口文档', completed: false }
  ]);
  const [newTodo, setNewTodo] = useState('');

  const toggleTodo = (id) => {
    setTodos(todos.map(todo => 
      todo.id === id ? { ...todo, completed: !todo.completed } : todo
    ));
  };

  return (
    <div className="min-h-full p-6 lg:p-10 flex flex-col items-center">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-gray-800">任务清单</h1>
          <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">
            {todos.filter(t => !t.completed).length} 未完成
          </span>
        </div>
        
        <div className="flex gap-2 mb-8">
          <input 
            type="text"
            value={newTodo}
            onChange={(e) => setNewTodo(e.target.value)}
            placeholder="添加新任务..."
            className="flex-1 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
          />
          <button className="px-5 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 transition-colors shadow-sm">
            添加
          </button>
        </div>

        <div className="space-y-3">
          {todos.map(todo => (
            <div 
              key={todo.id} 
              className="flex items-center gap-3 p-3.5 bg-white border border-gray-100 rounded-xl hover:shadow-sm transition-all cursor-pointer group"
              onClick={() => toggleTodo(todo.id)}
            >
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                todo.completed ? 'bg-blue-500 border-blue-500' : 'border-gray-300 group-hover:border-blue-400'
              }`}>
                {todo.completed && <Check size={12} className="text-white" />}
              </div>
              <span className={`flex-1 text-sm transition-all ${
                todo.completed ? 'line-through text-gray-400' : 'text-gray-700'
              }`}>
                {todo.text}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}