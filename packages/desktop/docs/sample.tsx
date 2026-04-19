import React, { useState, useEffect } from 'react';
import { 
  Terminal, 
  Play, 
  Copy, 
  Paperclip,
  Send,
  Sparkles,
  CheckCircle2,
  Clock,
  MessageSquare,
  Activity,
  ChevronRight,
  Loader2,
  Box,
  Layers,
  Code2,
  PanelRightClose,
  PanelRightOpen,
  Database,
  BarChart2,
  Settings,
  LogOut,
  Menu,
  Minus,
  Maximize2,
  X,
  Lock,
  User,
  LayoutDashboard,
  Cpu,
  Globe,
  FileText,
  Filter,
  AlertTriangle,
  Info,
  Bot,
  Users,
  Wrench,
  PlugZap,
  Star,
  Plus,
  ShieldCheck,
  Network,
  Sun,
  Moon
} from 'lucide-react';

// ==========================================
// API 层: Gemini API Integration
// ==========================================
const apiKey = ""; 

const fetchWithRetry = async (url, options, retries = 5) => {
  const delays = [1000, 2000, 4000, 8000, 16000];
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error?.message || `HTTP error! status: ${response.status}`);
      }
      return await response.json();
    } catch (e) {
      if (i === retries - 1) throw e;
      await new Promise(res => setTimeout(res, delays[i]));
    }
  }
};

const callGeminiText = async (prompt) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
  const payload = { contents: [{ parts: [{ text: prompt }] }] };
  const data = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return data.candidates?.[0]?.content?.parts?.[0]?.text || "抱歉，API 没有返回内容。";
};

const callGeminiJSON = async (prompt, schema) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: schema }
  };
  const data = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("API failed to return JSON text.");
  return JSON.parse(text);
};

// ==========================================
// Mock Data
// ==========================================
const INITIAL_JOBS = [
  {
    id: 'job_1',
    agent: '需求分析师 (Analyst)',
    iconName: 'Activity',
    title: '解析用户需求与意图拆解',
    status: 'completed',
    time: '10:00 AM',
    color: 'text-purple-600 dark:text-purple-400',
    bgColor: 'bg-purple-100 dark:bg-purple-500/10',
    borderColor: 'border-purple-200 dark:border-purple-500/20',
    steps: [
      { id: 's1', desc: '读取用户输入："帮我写一个贪吃蛇游戏"', status: 'done', log: '[INFO] 识别核心实体: 贪吃蛇, 游戏' },
      { id: 's2', desc: '提取约束条件', status: 'done', log: '[INFO] 平台: Web, 技术栈: HTML5 Canvas + JS' },
      { id: 's3', desc: '生成任务拓扑图', status: 'done', log: '[SUCCESS] 已拆解为 3 个子任务并分发给工程师。' }
    ]
  },
  {
    id: 'job_2',
    agent: '前端工程师 (Coder)',
    iconName: 'Code2',
    title: '编写游戏核心逻辑与界面',
    status: 'in-progress',
    time: '10:02 AM',
    color: 'text-indigo-600 dark:text-indigo-400',
    bgColor: 'bg-indigo-100 dark:bg-indigo-500/10',
    borderColor: 'border-indigo-200 dark:border-indigo-500/20',
    steps: [
      { id: 's4', desc: '初始化 Canvas 上下文', status: 'done', log: 'const canvas = document.getElementById("game");\nconst ctx = canvas.getContext("2d");' },
      { id: 's5', desc: '编写蛇的移动与碰撞检测', status: 'in-progress', log: '正在计算网格坐标映射...\n生成 checkCollision() 函数...' },
      { id: 's6', desc: '实现键盘事件监听', status: 'pending', log: '等待核心逻辑完成...' }
    ]
  }
];

// ==========================================
// 主应用组件 & 路由架构
// ==========================================
export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentView, setCurrentView] = useState('chat');
  const [isNavOpen, setIsNavOpen] = useState(true);
  const [isChatDrawerOpen, setIsChatDrawerOpen] = useState(false);
  const [theme, setTheme] = useState('dark'); 
  
  const [inputText, setInputText] = useState('');
  const [jobs, setJobs] = useState(INITIAL_JOBS);
  const [messages, setMessages] = useState([
    { id: 1, role: 'assistant', text: '你好！我是 PowerClawBot (力器) 智能助理。你可以直接跟我聊天，或者输入一个项目想法并点击 ✨ 生成智能体工作流。', time: 'Just now' }
  ]);

  const [isChatting, setIsChatting] = useState(false);
  const [isGeneratingTask, setIsGeneratingTask] = useState(false);
  const [diagnosingStep, setDiagnosingStep] = useState(null);

  // 动态注入 Tailwind dark 模式类以适配系统层级
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // ---------- 事件处理逻辑 ----------
  const handleSend = async () => {
    if (!inputText.trim() || isChatting) return;
    const currentInput = inputText;
    setInputText('');
    setMessages(prev => [...prev, { id: Date.now(), role: 'user', text: currentInput, time: 'Now' }]);
    setIsChatting(true);

    try {
      const prompt = `你是一个名叫 PowerClawBot (力器) 的极简Vibe风格AI代码助理。请简短、有温度地回答用户。用户说：${currentInput}`;
      const reply = await callGeminiText(prompt);
      setMessages(prev => [...prev, { id: Date.now(), role: 'assistant', text: reply, time: 'Now' }]);
    } catch (error) {
      setMessages(prev => [...prev, { id: Date.now(), role: 'assistant', text: `[系统连接错误] ${error.message}`, time: 'Now' }]);
    } finally {
      setIsChatting(false);
    }
  };

  const handleGenerateWorkflow = async () => {
    if (!inputText.trim() || isGeneratingTask) return;
    const currentInput = inputText;
    setInputText('');
    setIsGeneratingTask(true);
    setMessages(prev => [...prev, { id: Date.now(), role: 'user', text: currentInput, time: 'Now' }]);

    const schema = {
      type: "OBJECT",
      properties: {
        jobs: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              id: { type: "STRING" },
              agent: { type: "STRING" },
              iconName: { type: "STRING" },
              title: { type: "STRING" },
              status: { type: "STRING" },
              time: { type: "STRING" },
              color: { type: "STRING" },
              bgColor: { type: "STRING" },
              borderColor: { type: "STRING" },
              steps: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    id: { type: "STRING" },
                    desc: { type: "STRING" },
                    status: { type: "STRING" },
                    log: { type: "STRING" }
                  }
                }
              }
            }
          }
        }
      }
    };

    const prompt = `你是一个资深的研发架构师。请将用户的项目意图：“${currentInput}” 拆解为多个智能体(Agent)协同工作流。
    要求：
    1. 包含 3-4 个连续的 Job。
    2. 每个 Job 分配 2-4 个执行步骤(steps)。
    3. 合理分配状态：第一个任务设为 in-progress，其余设为 pending。`;

    try {
      const data = await callGeminiJSON(prompt, schema);
      if (data && data.jobs) {
        const newJobs = data.jobs.map((job, jIdx) => ({
          ...job,
          id: `gen_job_${jIdx}_${Date.now()}`,
          steps: job.steps.map((s, sIdx) => ({ ...s, id: `gen_step_${jIdx}_${sIdx}` }))
        }));
        setJobs(newJobs);
        setMessages(prev => [...prev, { id: Date.now(), role: 'assistant', text: `✨ 我已经深度理解了您的需求，并将项目拆解为 ${newJobs.length} 个智能体协同任务。请在右侧时间线查看详情。`, time: 'Now' }]);
        setCurrentView('jobs');
        setIsChatDrawerOpen(true);
      }
    } catch (error) {
      setMessages(prev => [...prev, { id: Date.now(), role: 'assistant', text: `✨ 拆解工作流失败：${error.message}。请稍后再试。`, time: 'Now' }]);
    } finally {
      setIsGeneratingTask(false);
    }
  };

  const handleDiagnoseStep = async (jobId, stepId, logText) => {
    setDiagnosingStep(stepId);
    try {
      const prompt = `作为高级研发专家，请分析以下来自开发者界面的终端日志或代码。指出关键问题、解释含义或给出后续步骤的建议。保持简短精炼，不超过80个字。\n\n日志内容：\n${logText}`;
      const analysis = await callGeminiText(prompt);
      setJobs(prev => prev.map(job => 
        job.id === jobId ? { ...job, steps: job.steps.map(s => s.id === stepId ? { ...s, log: s.log + `\n\n[✨ AI 智能诊断]\n${analysis}` } : s) } : job
      ));
    } catch (error) {
       setJobs(prev => prev.map(job => 
        job.id === jobId ? { ...job, steps: job.steps.map(s => s.id === stepId ? { ...s, log: s.log + `\n\n[✨ 分析失败: ${error.message}]` } : s) } : job
      ));
    } finally {
      setDiagnosingStep(null);
    }
  };

  if (!isLoggedIn) {
    return <LoginView onLogin={() => setIsLoggedIn(true)} theme={theme} />;
  }

  // ---------- 核心桌面端架构 ----------
  return (
    <div className={`${theme} flex flex-col h-screen w-full bg-slate-50 dark:bg-[#09090b] text-slate-800 dark:text-zinc-300 font-sans overflow-hidden selection:bg-indigo-500/30 transition-colors duration-300`}>
      
      <TopStatusBar 
        toggleNav={() => setIsNavOpen(!isNavOpen)} 
        currentView={currentView}
        toggleChatDrawer={() => setIsChatDrawerOpen(!isChatDrawerOpen)}
        isChatDrawerOpen={isChatDrawerOpen}
        theme={theme}
        setTheme={setTheme}
      />

      <div className="flex flex-1 overflow-hidden relative">
        <SideNavigation 
          isOpen={isNavOpen} 
          currentView={currentView} 
          setCurrentView={setCurrentView} 
          onLogout={() => setIsLoggedIn(false)} 
        />

        <main className="flex-1 flex overflow-hidden relative bg-slate-50 dark:bg-[#09090b] transition-colors duration-300">
           
           {currentView === 'chat' && (
             <div className="flex-1 flex flex-col items-center justify-center max-w-4xl mx-auto w-full px-6 pt-10 pb-10">
                <div className="flex-1 w-full flex flex-col justify-end pb-8 overflow-y-auto custom-scrollbar">
                   {messages.map((msg) => (
                      <div key={msg.id} className={`flex flex-col mb-6 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                        <div className={`
                          max-w-[85%] p-4 rounded-2xl text-base leading-relaxed shadow-sm
                          ${msg.role === 'user' 
                            ? 'bg-indigo-500/10 dark:bg-indigo-600/20 text-indigo-800 dark:text-indigo-100 border border-indigo-200 dark:border-indigo-500/20 rounded-br-sm' 
                            : 'bg-white dark:bg-transparent border border-slate-200 dark:border-transparent text-slate-700 dark:text-zinc-300'}
                        `}>
                          {msg.text}
                        </div>
                      </div>
                    ))}
                </div>
                <ChatInput 
                  inputText={inputText} 
                  setInputText={setInputText} 
                  handleSend={handleSend}
                  handleGenerateWorkflow={handleGenerateWorkflow}
                  isGeneratingTask={isGeneratingTask}
                  isChatting={isChatting}
                  size="large" 
                />
             </div>
           )}

           {currentView === 'jobs' && (
             <div className="flex-1 flex pt-6 px-8 pb-8 gap-8">
               <JobTimelineView jobs={jobs} diagnosingStep={diagnosingStep} onDiagnose={handleDiagnoseStep} />
             </div>
           )}

           {currentView === 'teams' && <TeamsView />}
           {currentView === 'agents' && <AgentsView />}
           {currentView === 'skills' && <SkillsView />}
           {currentView === 'mcp' && <MCPToolsView />}
           {currentView === 'dashboard' && <DashboardView />}
           {currentView === 'logs' && <LogsView />}
           {currentView === 'settings' && <SettingsView theme={theme} setTheme={setTheme} />}
        </main>

        <div className={`absolute top-0 right-0 h-full w-[400px] bg-white/95 dark:bg-zinc-950/95 backdrop-blur-3xl border-l border-slate-200 dark:border-zinc-800/50 shadow-2xl transition-transform duration-300 ease-in-out z-50 flex flex-col ${isChatDrawerOpen && currentView !== 'chat' ? 'translate-x-0' : 'translate-x-full'}`}>
          <div className="h-14 flex items-center px-6 border-b border-slate-200 dark:border-zinc-800/50 justify-between shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.8)] animate-pulse"></div>
              <span className="font-medium text-slate-800 dark:text-zinc-100 text-sm">Vibe Chat</span>
            </div>
            <button onClick={() => setIsChatDrawerOpen(false)} className="text-slate-500 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300 p-1 rounded hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors">
               <PanelRightClose className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-6 custom-scrollbar">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`
                  max-w-[95%] p-3.5 rounded-2xl text-sm leading-relaxed shadow-sm
                  ${msg.role === 'user' 
                    ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-800 dark:text-indigo-100 border border-indigo-100 dark:border-indigo-500/20 rounded-tr-sm' 
                    : 'bg-slate-100 dark:bg-zinc-900/60 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-800/50 rounded-tl-sm'}
                `}>
                  {msg.text}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-slate-200 dark:border-zinc-800/50 bg-slate-50 dark:bg-zinc-950 shrink-0">
            <ChatInput 
              inputText={inputText} setInputText={setInputText} handleSend={handleSend}
              handleGenerateWorkflow={handleGenerateWorkflow} isGeneratingTask={isGeneratingTask} isChatting={isChatting} size="small" 
            />
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb { background: #3f3f46; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525b; }
      `}} />
    </div>
  );
}

// ==========================================
// 子组件：界面区域划分
// ==========================================

const LoginView = ({ onLogin, theme }) => (
  <div className={`${theme} flex h-screen w-full items-center justify-center bg-slate-50 dark:bg-[#09090b] text-slate-800 dark:text-zinc-300 font-sans selection:bg-indigo-500/30 transition-colors`} style={{ WebkitAppRegion: 'drag' }}>
    <div className="w-full max-w-sm p-10 bg-white/80 dark:bg-zinc-900/40 backdrop-blur-xl border border-slate-200 dark:border-zinc-800/80 rounded-[2rem] shadow-2xl" style={{ WebkitAppRegion: 'no-drag' }}>
      <div className="flex justify-center mb-8">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
          <Sparkles className="w-7 h-7 text-white" />
        </div>
      </div>
      <h1 className="text-2xl font-semibold text-center text-slate-900 dark:text-zinc-100 mb-2">欢迎使用 力器 (PowerClawBot)</h1>
      <p className="text-center text-slate-500 dark:text-zinc-500 text-sm mb-10">你的专属 AI 个人工作站</p>
      
      <div className="space-y-5">
        <div className="relative flex items-center">
          <User className="absolute left-4 w-4 h-4 text-slate-400 dark:text-zinc-500" />
          <input type="text" placeholder="用户名" className="w-full bg-slate-50 dark:bg-zinc-950/60 border border-slate-200 dark:border-zinc-800/80 rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all text-slate-800 dark:text-zinc-200" defaultValue="admin" />
        </div>
        <div className="relative flex items-center">
          <Lock className="absolute left-4 w-4 h-4 text-slate-400 dark:text-zinc-500" />
          <input type="password" placeholder="密码" className="w-full bg-slate-50 dark:bg-zinc-950/60 border border-slate-200 dark:border-zinc-800/80 rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all text-slate-800 dark:text-zinc-200" defaultValue="password" />
        </div>
        <button 
          onClick={onLogin}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-xl transition-all shadow-lg shadow-indigo-900/20 mt-4"
        >
          进 入 工 作 站
        </button>
      </div>
    </div>
  </div>
);

const TopStatusBar = ({ toggleNav, currentView, toggleChatDrawer, isChatDrawerOpen, theme, setTheme }) => (
  <div className="h-12 bg-white dark:bg-zinc-950 border-b border-slate-200 dark:border-zinc-800/60 flex items-center justify-between px-4 select-none shrink-0 transition-colors" style={{ WebkitAppRegion: 'drag' }}>
    <div className="flex items-center gap-4" style={{ WebkitAppRegion: 'no-drag' }}>
      <div className="flex gap-2 mr-3 opacity-80 hover:opacity-100 transition-opacity">
        <div className="w-3 h-3 rounded-full bg-red-500 hover:bg-red-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)]"></div>
        <div className="w-3 h-3 rounded-full bg-amber-500 hover:bg-amber-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)]"></div>
        <div className="w-3 h-3 rounded-full bg-emerald-500 hover:bg-emerald-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)]"></div>
      </div>
      
      <button onClick={toggleNav} className="text-slate-500 dark:text-zinc-500 hover:text-slate-800 dark:hover:text-zinc-300 p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors">
        <Menu className="w-4 h-4" />
      </button>
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-300 tracking-wide uppercase">
        <Sparkles className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
        PowerClawBot
      </div>
    </div>
    
    <div className="flex items-center gap-5 text-xs text-slate-600 dark:text-zinc-500" style={{ WebkitAppRegion: 'no-drag' }}>
      <div className="hidden md:flex items-center gap-4 border-r border-slate-200 dark:border-zinc-800/80 pr-5">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-zinc-900/50 px-2 py-1 rounded-md border border-slate-200 dark:border-zinc-800/50">
          <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)] animate-pulse"></div>
          <span className="text-slate-700 dark:text-zinc-300">在线</span>
        </div>
        
        <div className="flex items-center gap-1.5 px-2 py-1" title="当前系统版本">
          <Box className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-600" />
          <span className="text-slate-500 dark:text-zinc-400 font-mono">v1.2.4-beta</span>
        </div>

        {/* 快捷主题切换 */}
        <button 
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} 
          className="hover:bg-slate-100 dark:hover:bg-zinc-800/50 p-1.5 rounded-md cursor-pointer transition-colors"
          title="切换主题"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-zinc-400" /> : <Moon className="w-4 h-4 text-slate-500" />}
        </button>

        <div className="flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-zinc-800/50 px-2 py-1 rounded-md cursor-pointer transition-colors" title="账户设置">
          <div className="w-5 h-5 rounded-full bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center">
            <User className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
          </div>
          <span className="text-slate-800 dark:text-zinc-300 font-medium">Admin</span>
        </div>
      </div>
      
      {currentView !== 'chat' && (
        <button 
          onClick={toggleChatDrawer}
          className={`flex items-center gap-2 px-3 py-1.5 border rounded-full transition-all shadow-sm ${isChatDrawerOpen ? 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-300' : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'}`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span className="font-medium">Vibe Chat</span>
          {isChatDrawerOpen ? <PanelRightClose className="w-3.5 h-3.5 ml-1 opacity-70" /> : <PanelRightOpen className="w-3.5 h-3.5 ml-1 opacity-70" />}
        </button>
      )}
    </div>
  </div>
);

const SideNavigation = ({ isOpen, currentView, setCurrentView, onLogout }) => {
  const navGroups = [
    {
      title: '工作流',
      items: [
        { id: 'chat', icon: MessageSquare, label: '主控枢纽 (Chat)' },
        { id: 'jobs', icon: Layers, label: '任务详情 (Timeline)' },
      ]
    },
    {
      title: '资源管理',
      items: [
        { id: 'teams', icon: Users, label: '团队编排 (Teams)' },
        { id: 'agents', icon: Bot, label: '智能体库 (Agents)' },
        { id: 'skills', icon: Wrench, label: '技能引擎 (Skills)' },
        { id: 'mcp', icon: PlugZap, label: 'MCP 工具 (Tools)' },
      ]
    },
    {
      title: '系统监控',
      items: [
        { id: 'dashboard', icon: LayoutDashboard, label: '数据总览 (Stats)' },
        { id: 'logs', icon: FileText, label: '系统日志 (Logs)' },
        { id: 'settings', icon: Settings, label: '系统设置 (Settings)' },
      ]
    }
  ];

  return (
    <div className={`flex flex-col h-full bg-white/80 dark:bg-zinc-950/80 border-r border-slate-200 dark:border-zinc-800/50 transition-all duration-300 ease-in-out shrink-0 ${isOpen ? 'w-64' : 'w-0 opacity-0 overflow-hidden border-r-0'}`}>
      <div className="flex-1 py-4 px-3 flex flex-col gap-6 overflow-y-auto custom-scrollbar">
        {navGroups.map((group, gIdx) => (
          <div key={gIdx} className="flex flex-col gap-1">
            <span className="px-3 text-[10px] font-semibold text-slate-400 dark:text-zinc-500 uppercase tracking-wider mb-1">{group.title}</span>
            {group.items.map(item => (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${currentView === item.id ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-500/20 shadow-sm' : 'text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-slate-800 dark:hover:text-zinc-200 border border-transparent'}`}
              >
                <item.icon className="w-[16px] h-[16px] shrink-0" />
                <span className="text-sm font-medium whitespace-nowrap">{item.label}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="p-4 border-t border-slate-200 dark:border-zinc-800/50 bg-slate-50/50 dark:bg-zinc-950/50">
        <button onClick={onLogout} className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-slate-500 dark:text-zinc-500 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 border border-transparent w-full transition-all">
          <LogOut className="w-4 h-4 shrink-0" />
          <span className="text-sm font-medium whitespace-nowrap">注销并锁定</span>
        </button>
      </div>
    </div>
  );
};

const TeamsView = () => {
  const mockTeams = [
    {
      id: 't1',
      name: '全栈敏捷研发小队',
      status: 'active',
      desc: '负责从需求到最终代码生成的完整链路闭环。',
      orchestrator: { name: '力器主脑 (Prime)', role: '架构师 / 对外网关', color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-100 dark:bg-indigo-500/10' },
      members: ['前端工程师 (React)', '后端工程师 (Node)', '测试专员 (QA)']
    },
    {
      id: 't2',
      name: '数据情报分析组',
      status: 'idle',
      desc: '负责处理复杂表格数据并生成可视化报告。',
      orchestrator: { name: 'Data Lead', role: '数据架构师', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-100 dark:bg-emerald-500/10' },
      members: ['爬虫工程师', 'Python 数据分析师']
    }
  ];

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-[#050505]">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-3">
          <Users className="w-6 h-6 text-indigo-500 dark:text-indigo-400" /> 团队编排
        </h2>
        <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm transition-all shadow-md shadow-indigo-900/10">
          <Plus className="w-4 h-4" /> 组建新团队
        </button>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {mockTeams.map(team => (
          <div key={team.id} className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-6 hover:border-slate-300 dark:hover:border-zinc-700/80 transition-colors shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-lg font-medium text-slate-900 dark:text-zinc-100">{team.name}</h3>
                <p className="text-sm text-slate-500 dark:text-zinc-500 mt-1">{team.desc}</p>
              </div>
              <span className={`px-2 py-1 text-[10px] uppercase font-bold rounded-md ${team.status === 'active' ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20' : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700'}`}>
                {team.status}
              </span>
            </div>

            <div className="mt-6 p-4 bg-slate-50 dark:bg-zinc-950/80 border border-indigo-100 dark:border-indigo-500/30 rounded-xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2"></div>
              <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 tracking-wider">
                <Star className="w-3.5 h-3.5 fill-indigo-400" /> 对外网关 (Orchestrator Agent)
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-500 mb-3">负责接收外部指令、上下文记忆及任务拆解分发</p>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg ${team.orchestrator.bg} flex items-center justify-center border border-slate-200 dark:border-zinc-800`}>
                  <Bot className={`w-5 h-5 ${team.orchestrator.color}`} />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-800 dark:text-zinc-200">{team.orchestrator.name}</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-500">{team.orchestrator.role}</div>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="text-xs font-medium text-slate-400 dark:text-zinc-500 mb-2">执行节点 (Team Members)</div>
              <div className="flex flex-wrap gap-2">
                {team.members.map((member, idx) => (
                  <span key={idx} className="px-3 py-1.5 bg-slate-100 dark:bg-zinc-800/50 border border-slate-200 dark:border-zinc-700/50 text-slate-600 dark:text-zinc-300 text-xs rounded-lg flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" /> {member}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const AgentsView = () => {
  const mockAgents = [
    { id: 'a1', name: '力器 Coder', type: '专家', role: '全栈开发', desc: '精通前端框架及 Node.js，擅长生成高质量 UI 组件。', color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-100 dark:bg-blue-500/10' },
    { id: 'a2', name: 'UI/UX Critic', type: '评审', role: '视觉专家', desc: '负责对生成的界面进行审美打分及改进建议。', color: 'text-pink-600 dark:text-pink-400', bg: 'bg-pink-100 dark:bg-pink-500/10' },
    { id: 'a3', name: 'Terminal Operator', type: '工具', role: '运维执行', desc: '具备执行本地 Shell 命令及 Docker 管理权限。', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-100 dark:bg-amber-500/10' },
  ];

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-[#050505]">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-3">
          <Bot className="w-6 h-6 text-indigo-500 dark:text-indigo-400" /> 智能体库
        </h2>
        <button className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 rounded-lg text-sm transition-all border border-slate-300 dark:border-zinc-700/50 shadow-sm">
          <Plus className="w-4 h-4" /> 实例化新智能体
        </button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {mockAgents.map(agent => (
          <div key={agent.id} className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-5 flex flex-col hover:shadow-md dark:hover:bg-zinc-900/60 transition-all shadow-sm">
            <div className="flex items-center gap-4 mb-4">
              <div className={`w-12 h-12 rounded-xl ${agent.bg} flex items-center justify-center border border-slate-200 dark:border-zinc-800 shrink-0`}>
                <Bot className={`w-6 h-6 ${agent.color}`} />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-medium text-slate-900 dark:text-zinc-100 truncate">{agent.name}</h3>
                <div className="text-xs text-slate-500 dark:text-zinc-500 mt-0.5">{agent.role}</div>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-zinc-400 mb-6 flex-1">{agent.desc}</p>
            <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-zinc-800/50">
              <span className="text-xs text-slate-500 dark:text-zinc-500 px-2 py-1 bg-slate-50 dark:bg-zinc-950 rounded-md border border-slate-200 dark:border-zinc-800/50">Type: {agent.type}</span>
              <button className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 text-sm font-medium transition-colors">配置</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const SkillsView = () => {
  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-[#050505]">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-3">
          <Wrench className="w-6 h-6 text-indigo-500 dark:text-indigo-400" /> 技能引擎
        </h2>
        <button className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 rounded-lg text-sm transition-all border border-slate-300 dark:border-zinc-700/50 shadow-sm">
          <Plus className="w-4 h-4" /> 录入新技能
        </button>
      </div>

      <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-left text-sm text-slate-600 dark:text-zinc-400">
          <thead className="bg-slate-50 dark:bg-zinc-950/80 border-b border-slate-200 dark:border-zinc-800/50 text-xs uppercase text-slate-500 dark:text-zinc-500 font-semibold">
            <tr>
              <th className="px-6 py-4">技能集名称</th>
              <th className="px-6 py-4">调用类别</th>
              <th className="px-6 py-4">挂载智能体数</th>
              <th className="px-6 py-4 text-right">状态</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/50">
            {[
              { name: 'Web 搜索与信息摘要', type: 'Function Call', count: 3, status: true },
              { name: '代码静态安全分析', type: 'Prompt Pipeline', count: 1, status: true },
              { name: 'GitHub Issue 读取', type: 'Integration', count: 2, status: false },
            ].map((skill, i) => (
              <tr key={i} className="hover:bg-slate-50 dark:hover:bg-zinc-800/20 transition-colors">
                <td className="px-6 py-4 font-medium text-slate-800 dark:text-zinc-200">{skill.name}</td>
                <td className="px-6 py-4"><span className="px-2 py-1 bg-slate-100 dark:bg-zinc-800 rounded text-xs">{skill.type}</span></td>
                <td className="px-6 py-4">{skill.count} 个</td>
                <td className="px-6 py-4 text-right">
                  <div className={`inline-flex w-10 h-5 rounded-full p-0.5 cursor-pointer ${skill.status ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-zinc-700'}`}>
                    <div className={`w-4 h-4 bg-white rounded-full transition-transform ${skill.status ? 'translate-x-5' : 'translate-x-0'}`}></div>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const MCPToolsView = () => {
  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-[#050505]">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-3">
            <PlugZap className="w-6 h-6 text-indigo-500 dark:text-indigo-400" /> MCP 工具链
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-500 mt-2">Model Context Protocol 外部服务桥接层</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 rounded-lg text-sm transition-all border border-slate-300 dark:border-zinc-700/50 shadow-sm">
          <Network className="w-4 h-4" /> 连接外部服务器
        </button>
      </div>

      <div className="space-y-4">
        {[
          { name: 'Local File System (本地文件系统)', url: 'stdio://local-fs', status: 'connected', desc: '允许智能体读取和写入当前工作区目录的文件。' },
          { name: 'Figma Design Tokens', url: 'https://mcp.figma.com/v1', status: 'connected', desc: '读取设计稿颜色、排版等设计令牌数据。' },
          { name: 'PostgreSQL Database', url: 'tcp://localhost:5432/mcp', status: 'error', desc: '执行只读 SQL 查询进行数据验证。' },
        ].map((tool, i) => (
          <div key={i} className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-5 flex items-center gap-6 shadow-sm">
            <div className={`w-2 h-2 rounded-full shadow-sm shrink-0 ${tool.status === 'connected' ? 'bg-emerald-500 shadow-emerald-500/50' : 'bg-red-500 shadow-red-500/50'}`}></div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 mb-1">
                <h3 className="text-base font-medium text-slate-800 dark:text-zinc-200">{tool.name}</h3>
                <span className="text-xs text-slate-500 dark:text-zinc-500 font-mono bg-slate-100 dark:bg-zinc-950 px-2 py-0.5 rounded border border-slate-200 dark:border-zinc-800">{tool.url}</span>
              </div>
              <p className="text-sm text-slate-500 dark:text-zinc-500">{tool.desc}</p>
            </div>
            <div className="shrink-0 flex gap-2">
              {tool.status === 'error' && (
                <button className="px-3 py-1.5 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 rounded-lg transition-colors border border-red-200 dark:border-red-500/20">
                  重连
                </button>
              )}
              <button className="px-3 py-1.5 text-xs text-slate-600 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 rounded-lg transition-colors border border-slate-200 dark:border-zinc-700">
                管理权限
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const DashboardView = () => (
  <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-[#050505]">
    <h2 className="text-2xl font-semibold text-slate-800 dark:text-zinc-100 mb-8 flex items-center gap-3">
      <LayoutDashboard className="w-6 h-6 text-indigo-500 dark:text-indigo-400" /> 数据总览与统计
    </h2>
    
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      <StatCard title="总运行时长" value="124h 45m" icon={Clock} color="text-blue-600 dark:text-blue-400" bg="bg-blue-100 dark:bg-blue-500/10" />
      <StatCard title="工具调用总数" value="8,432" icon={Terminal} color="text-emerald-600 dark:text-emerald-400" bg="bg-emerald-100 dark:bg-emerald-500/10" />
      <StatCard title="总 Tokens 消耗" value="2.4M" icon={Database} color="text-purple-600 dark:text-purple-400" bg="bg-purple-100 dark:bg-purple-500/10" />
    </div>

    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-6 shadow-sm">
        <h3 className="text-sm font-medium text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-6 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-slate-400 dark:text-zinc-500" /> 模型消耗排行
        </h3>
        <div className="space-y-5">
          <ProgressBar label="Gemini 2.5 Flash" value="1,240,000 Tokens" percent={65} color="bg-indigo-500" />
          <ProgressBar label="Claude 3.5 Sonnet" value="850,000 Tokens" percent={25} color="bg-amber-500" />
          <ProgressBar label="GPT-4o" value="310,000 Tokens" percent={10} color="bg-emerald-500" />
        </div>
      </div>

      <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-6 shadow-sm">
        <h3 className="text-sm font-medium text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-6 flex items-center gap-2">
          <Activity className="w-4 h-4 text-slate-400 dark:text-zinc-500" /> 智能体算力占比
        </h3>
        <div className="space-y-5">
          <ProgressBar label="前端架构师 (Coder)" value="1,500,000 Tokens" percent={70} color="bg-blue-500" />
          <ProgressBar label="需求分析师 (Analyst)" value="600,000 Tokens" percent={20} color="bg-purple-500" />
          <ProgressBar label="测试与 QA (Tester)" value="300,000 Tokens" percent={10} color="bg-rose-500" />
        </div>
      </div>
    </div>
  </div>
);

const StatCard = ({ title, value, icon: Icon, color, bg }) => (
  <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-6 flex items-center gap-5 shadow-sm hover:shadow-md dark:hover:bg-zinc-900/60 transition-all cursor-default">
    <div className={`p-4 rounded-xl ${bg}`}>
      <Icon className={`w-7 h-7 ${color}`} />
    </div>
    <div>
      <div className="text-slate-500 dark:text-zinc-500 text-sm font-medium mb-1">{title}</div>
      <div className="text-3xl font-bold text-slate-800 dark:text-zinc-100">{value}</div>
    </div>
  </div>
);

const ProgressBar = ({ label, value, percent, color }) => (
  <div className="group">
    <div className="flex justify-between text-sm mb-2.5">
      <span className="text-slate-700 dark:text-zinc-200 font-medium">{label}</span>
      <span className="text-slate-500 dark:text-zinc-500 font-mono text-xs">{value}</span>
    </div>
    <div className="h-2.5 w-full bg-slate-100 dark:bg-zinc-800/60 rounded-full overflow-hidden shadow-inner">
      <div className={`h-full ${color} rounded-full relative group-hover:brightness-110 transition-all`} style={{ width: `${percent}%` }}>
        <div className="absolute top-0 right-0 bottom-0 w-10 bg-white/20 skew-x-[-20deg] translate-x-12 group-hover:-translate-x-full transition-transform duration-1000 ease-in-out"></div>
      </div>
    </div>
  </div>
);

const SettingsView = ({ theme, setTheme }) => (
  <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-[#050505]">
    <h2 className="text-2xl font-semibold text-slate-800 dark:text-zinc-100 mb-8 flex items-center gap-3">
      <Settings className="w-6 h-6 text-indigo-500 dark:text-indigo-400" /> 系统偏好设置
    </h2>
    
    <div className="max-w-3xl space-y-8">
      {/* 界面与主题设置 */}
      <div className="space-y-4">
        <h3 className="text-sm font-medium text-slate-500 dark:text-zinc-400 uppercase tracking-wider">外观与界面</h3>
        <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-zinc-200">系统颜色主题</div>
              <div className="text-xs text-slate-500 dark:text-zinc-500 mt-1">随时在明亮极简风和暗夜极客风之间切换</div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setTheme('light')} className={`px-4 py-2 rounded-xl text-sm transition-all border ${theme === 'light' ? 'bg-indigo-50 border-indigo-200 text-indigo-600 shadow-sm' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}>
                浅色模式
              </button>
              <button onClick={() => setTheme('dark')} className={`px-4 py-2 rounded-xl text-sm transition-all border ${theme === 'dark' ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400 shadow-sm' : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:bg-zinc-800'} dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300`}>
                深色模式
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-sm font-medium text-slate-500 dark:text-zinc-400 uppercase tracking-wider">大语言模型 API 配置</h3>
        <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-6 space-y-6 shadow-sm">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-2">Gemini API Key</label>
            <div className="flex gap-3">
              <input type="password" defaultValue="AIzaSyA***********" className="flex-1 bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-indigo-500/50 text-slate-800 dark:text-zinc-300 transition-all" />
              <button className="px-5 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 rounded-xl text-sm transition-colors border border-slate-200 dark:border-zinc-700/50 font-medium">验证密钥</button>
            </div>
          </div>
          <div className="w-full h-px bg-slate-100 dark:bg-zinc-800/40"></div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400 mb-2">默认推理核心 (Engine)</label>
            <select className="w-full bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-indigo-500/50 text-slate-800 dark:text-zinc-300 appearance-none outline-none">
              <option>Gemini 2.5 Flash Preview</option>
              <option>Gemini 1.5 Pro</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-sm font-medium text-slate-500 dark:text-zinc-400 uppercase tracking-wider">UI 与行为习惯</h3>
        <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/50 rounded-2xl p-6 space-y-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-zinc-200">系统级桌面通知</div>
              <div className="text-xs text-slate-500 dark:text-zinc-500 mt-1">智能体完成任务或需要确认时通过 OS 弹窗提醒</div>
            </div>
            <div className="w-11 h-6 bg-indigo-600 rounded-full flex items-center p-1 cursor-pointer">
              <div className="w-4 h-4 bg-white rounded-full translate-x-5 shadow-sm transition-transform"></div>
            </div>
          </div>
          <div className="w-full h-px bg-slate-100 dark:bg-zinc-800/40"></div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-zinc-200">性能日志上报</div>
              <div className="text-xs text-slate-500 dark:text-zinc-500 mt-1">收集运行时错误以优化 PowerClawBot 的上下文窗口</div>
            </div>
            <div className="w-11 h-6 bg-slate-200 dark:bg-zinc-700 rounded-full flex items-center p-1 cursor-pointer border border-slate-300 dark:border-zinc-600">
              <div className="w-4 h-4 bg-white dark:bg-zinc-400 rounded-full translate-x-0 shadow-sm transition-transform"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const LogsView = () => {
  const [filter, setFilter] = useState('all');

  const mockLogs = [
    { id: 1, type: 'info', source: 'System', time: '10:00:01', message: 'PowerClawBot 核心服务启动完成。' },
    { id: 2, type: 'success', source: 'Auth', time: '10:00:05', message: '管理员 admin 登录成功。' },
    { id: 3, type: 'info', source: 'Agent: Analyst', time: '10:01:20', message: '接收到新的用户指令，开始意图拆解。' },
    { id: 4, type: 'warn', source: 'Network', time: '10:01:25', message: 'API 响应延迟过高 (800ms)，已触发重试机制。' },
    { id: 5, type: 'success', source: 'Agent: Coder', time: '10:02:10', message: 'Canvas 上下文初始化代码生成完毕。' },
    { id: 6, type: 'info', source: 'Agent: Tester', time: '10:04:00', message: '正在拉起无头浏览器进行沙盒测试...' },
    { id: 7, type: 'error', source: 'Agent: Tester', time: '10:05:00', message: '沙盒环境启动失败：端口 3000 已被占用，请检查本地环境。' },
    { id: 8, type: 'info', source: 'System', time: '10:06:12', message: '已自动释放僵尸进程，尝试重新分配端口。' },
  ];

  const filteredLogs = mockLogs.filter(log => {
    if (filter === 'all') return true;
    if (filter === 'error') return log.type === 'error';
    if (filter === 'warn') return log.type === 'warn';
    if (filter === 'info') return log.type === 'info' || log.type === 'success';
    return true;
  });

  const getLogIcon = (type) => {
    switch (type) {
      case 'info': return <Info className="w-4 h-4 text-blue-500 dark:text-blue-400" />;
      case 'success': return <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />;
      case 'warn': return <AlertTriangle className="w-4 h-4 text-amber-500 dark:text-amber-400" />;
      case 'error': return <X className="w-4 h-4 text-rose-500 dark:text-rose-500" />;
      default: return <Terminal className="w-4 h-4 text-slate-400 dark:text-zinc-400" />;
    }
  };

  const getLogColor = (type) => {
    switch (type) {
      case 'info': return 'text-slate-700 dark:text-zinc-300';
      case 'success': return 'text-emerald-700 dark:text-emerald-300';
      case 'warn': return 'text-amber-700 dark:text-amber-300';
      case 'error': return 'text-rose-600 dark:text-rose-400 font-medium';
      default: return 'text-slate-700 dark:text-zinc-300';
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full p-8 overflow-hidden bg-slate-50/50 dark:bg-[#050505]">
      <div className="flex items-center justify-between mb-8 shrink-0">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-3">
          <FileText className="w-6 h-6 text-indigo-500 dark:text-indigo-400" /> 系统运行日志
        </h2>
        
        <div className="flex items-center gap-2 bg-white dark:bg-zinc-900/50 p-1 rounded-xl border border-slate-200 dark:border-zinc-800/50 shadow-sm">
          <button onClick={() => setFilter('all')} className={`px-4 py-1.5 rounded-lg text-sm transition-all ${filter === 'all' ? 'bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-100 shadow-sm' : 'text-slate-500 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300'}`}>全部</button>
          <button onClick={() => setFilter('info')} className={`px-4 py-1.5 rounded-lg text-sm transition-all ${filter === 'info' ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300'}`}>信息</button>
          <button onClick={() => setFilter('warn')} className={`px-4 py-1.5 rounded-lg text-sm transition-all ${filter === 'warn' ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 shadow-sm' : 'text-slate-500 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300'}`}>警告</button>
          <button onClick={() => setFilter('error')} className={`px-4 py-1.5 rounded-lg text-sm transition-all ${filter === 'error' ? 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 shadow-sm' : 'text-slate-500 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300'}`}>错误</button>
        </div>
      </div>
      
      <div className="flex-1 bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-zinc-800/80 rounded-2xl overflow-hidden flex flex-col shadow-inner backdrop-blur-sm relative">
        <div className="h-10 bg-slate-100/80 dark:bg-zinc-900/80 border-b border-slate-200 dark:border-zinc-800/60 flex items-center px-4 gap-2 shrink-0">
          <Terminal className="w-4 h-4 text-slate-400 dark:text-zinc-500" />
          <span className="text-xs font-mono text-slate-500 dark:text-zinc-500">powerclawbot.log</span>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar font-mono text-xs space-y-1">
          {filteredLogs.map(log => (
            <div key={log.id} className="flex gap-4 py-1.5 px-2 hover:bg-white dark:hover:bg-zinc-900/50 rounded transition-colors group">
              <div className="w-20 text-slate-400 dark:text-zinc-600 shrink-0 select-none">{log.time}</div>
              <div className="w-32 shrink-0 flex items-center gap-1.5 truncate">
                {getLogIcon(log.type)}
                <span className={`truncate ${log.type === 'error' ? 'text-rose-500/80' : log.type === 'warn' ? 'text-amber-600/80 dark:text-amber-500/80' : 'text-slate-400 dark:text-zinc-500'}`}>
                  [{log.source}]
                </span>
              </div>
              <div className={`flex-1 ${getLogColor(log.type)}`}>
                {log.message}
              </div>
              <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                 <Copy className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 hover:text-slate-600 dark:hover:text-zinc-300 cursor-pointer" />
              </div>
            </div>
          ))}
          {filteredLogs.length === 0 && (
            <div className="text-slate-400 dark:text-zinc-500 text-center py-10 flex flex-col items-center gap-2">
              <Filter className="w-8 h-8 opacity-20" />
              当前过滤条件下没有日志记录
            </div>
          )}
          <div className="text-slate-400 dark:text-zinc-600 mt-4 animate-pulse">_ 正在监听新的日志...</div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 复用子组件：ChatInput & Timeline
// ==========================================
const ChatInput = ({ inputText, setInputText, handleSend, handleGenerateWorkflow, isGeneratingTask, isChatting, size = "large" }) => (
  <div className="flex flex-col gap-2 w-full">
    <div className={`relative w-full ${size === 'large' ? 'bg-white/60 dark:bg-zinc-900/50' : 'bg-white dark:bg-zinc-900'} border border-slate-200 dark:border-zinc-800/80 rounded-2xl p-2 focus-within:border-indigo-400/50 focus-within:ring-1 focus-within:ring-indigo-400/20 transition-all shadow-lg dark:shadow-xl dark:shadow-black/20 backdrop-blur-md`}>
      <div className="flex items-end gap-2">
        <button className="p-3 text-slate-400 dark:text-zinc-500 hover:text-slate-600 dark:hover:text-zinc-300 transition-colors shrink-0">
          <Paperclip className="w-5 h-5" />
        </button>
        <textarea 
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if(e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="告诉智能体你想做什么... (@ 引用文件或智能体)"
          className={`flex-1 bg-transparent border-none focus:outline-none resize-none custom-scrollbar py-3 text-slate-800 dark:text-zinc-200 placeholder-slate-400 dark:placeholder-zinc-600 ${size === 'large' ? 'text-lg min-h-[60px] max-h-48' : 'text-sm min-h-[44px] max-h-32'}`}
          rows={1}
        />
        <button 
          onClick={handleSend}
          disabled={isChatting || !inputText.trim()}
          className={`p-3 rounded-xl shrink-0 transition-all duration-300 ${inputText.trim() ? 'bg-indigo-600 text-white shadow-md dark:shadow-lg dark:shadow-indigo-900/50 scale-100' : 'bg-slate-100 dark:bg-zinc-800/50 text-slate-400 dark:text-zinc-600 scale-95'} disabled:opacity-50`}
        >
          {isChatting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
        </button>
      </div>
    </div>
    
    <div className="flex gap-2 px-2 mt-1">
      <button 
        onClick={handleGenerateWorkflow}
        disabled={isGeneratingTask || !inputText.trim()}
        className="text-xs font-medium text-indigo-600 dark:text-indigo-300 flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-1.5 rounded-lg border border-indigo-100 dark:border-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 hover:text-indigo-700 dark:hover:text-indigo-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
      >
        {isGeneratingTask ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
        ✨ 智能拆解为工作流
      </button>
    </div>
  </div>
);

const JobTimelineView = ({ jobs, diagnosingStep, onDiagnose }) => {
  const [selectedJobId, setSelectedJobId] = useState(jobs[0]?.id || null); 
  
  useEffect(() => {
    if (jobs.length > 0 && !jobs.find(j => j.id === selectedJobId)) {
      setSelectedJobId(jobs[0].id);
    }
  }, [jobs, selectedJobId]);

  const activeJob = jobs.find(j => j.id === selectedJobId) || jobs[0];

  const getIcon = (name) => {
    switch(name) {
      case 'Activity': return <Activity className="w-4 h-4" />;
      case 'Code2': return <Code2 className="w-4 h-4" />;
      case 'Box': return <Box className="w-4 h-4" />;
      case 'Server': return <Terminal className="w-4 h-4" />;
      case 'Database': return <Database className="w-4 h-4" />;
      default: return <Sparkles className="w-4 h-4" />;
    }
  };

  if (!activeJob) return <div className="text-slate-400 dark:text-zinc-500 p-8">暂无工作流数据，请在首页生成。</div>;

  return (
    <>
      <div className="w-1/3 min-w-[300px] flex flex-col h-full bg-white/60 dark:bg-zinc-900/30 border border-slate-200 dark:border-zinc-800/50 rounded-3xl p-6 overflow-hidden shadow-sm">
        <h2 className="text-lg font-medium text-slate-800 dark:text-zinc-200 mb-8 flex items-center gap-2">
          <Layers className="w-5 h-5 text-indigo-500 dark:text-indigo-400" />
          工作流时间线
        </h2>
        
        <div className="flex-1 overflow-y-auto custom-scrollbar pr-4 relative">
          <div className="absolute left-6 top-4 bottom-4 w-[2px] bg-slate-200 dark:bg-zinc-800/50 z-0"></div>

          <div className="space-y-6 relative z-10">
            {jobs.map((job) => {
              const isSelected = job.id === selectedJobId;
              return (
                <div 
                  key={job.id} 
                  onClick={() => setSelectedJobId(job.id)}
                  className={`relative flex gap-4 cursor-pointer group p-3 -ml-3 rounded-2xl transition-all duration-300 ${isSelected ? 'bg-slate-100 dark:bg-zinc-800/40' : 'hover:bg-slate-50 dark:hover:bg-zinc-800/20'}`}
                >
                  <div className={`mt-1 w-8 h-8 shrink-0 rounded-full flex items-center justify-center border-2 transition-colors ${isSelected ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 shadow-[0_0_15px_rgba(99,102,241,0.2)] dark:shadow-[0_0_15px_rgba(99,102,241,0.3)]' : job.status === 'completed' ? 'border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 group-hover:border-slate-400 dark:group-hover:border-zinc-500' : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950'}`}>
                     {job.status === 'completed' ? <CheckCircle2 className="w-4 h-4 text-slate-400 dark:text-zinc-500" /> : 
                      job.status === 'in-progress' ? <Loader2 className="w-4 h-4 text-indigo-500 dark:text-indigo-400 animate-spin" /> :
                      <div className="w-2 h-2 rounded-full bg-slate-300 dark:bg-zinc-700" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${job.bgColor} ${job.color} border ${job.borderColor} flex items-center gap-1.5 w-fit truncate`}>
                        {getIcon(job.iconName)} {job.agent}
                      </span>
                      <span className="text-xs text-slate-400 dark:text-zinc-600 font-mono ml-2 shrink-0">{job.time || 'N/A'}</span>
                    </div>
                    <h3 className={`text-sm font-medium ${isSelected ? 'text-slate-900 dark:text-zinc-100' : 'text-slate-500 dark:text-zinc-400 group-hover:text-slate-700 dark:group-hover:text-zinc-300'} transition-colors truncate`}>
                      {job.title}
                    </h3>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex-1 h-full bg-white dark:bg-[#0c0c0e] border border-slate-200 dark:border-zinc-800/50 rounded-3xl overflow-hidden flex flex-col shadow-lg">
        <div className="px-8 py-6 border-b border-slate-200 dark:border-zinc-800/50 bg-slate-50/80 dark:bg-zinc-900/20 flex items-center justify-between">
          <div>
            <div className={`text-sm font-medium ${activeJob.color} mb-1 flex items-center gap-2`}>
              {getIcon(activeJob.iconName)} {activeJob.agent}
            </div>
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-zinc-100">{activeJob.title}</h2>
          </div>
          <div className="flex gap-2">
            <button className="px-3 py-1.5 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 rounded-lg text-sm transition-colors border border-slate-200 dark:border-zinc-700/50 flex items-center gap-2 shadow-sm">
              <Terminal className="w-4 h-4" /> 终端视图
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-8 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] bg-repeat opacity-[0.99] custom-scrollbar">
           <div className="max-w-3xl mx-auto space-y-6">
              {activeJob.steps.map((step, index) => (
                <div key={step.id} className="bg-white/90 dark:bg-zinc-950/80 backdrop-blur-sm border border-slate-200 dark:border-zinc-800/60 rounded-xl overflow-hidden shadow-sm">
                  <div className="px-5 py-3 border-b border-slate-100 dark:border-zinc-800/50 bg-slate-50/50 dark:bg-zinc-900/40 flex items-center gap-3">
                    {step.status === 'done' || step.status === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    ) : step.status === 'in-progress' ? (
                      <Loader2 className="w-5 h-5 text-indigo-500 animate-spin shrink-0" />
                    ) : (
                      <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-zinc-700 shrink-0" />
                    )}
                    <span className={`text-sm font-medium ${step.status === 'pending' ? 'text-slate-400 dark:text-zinc-500' : 'text-slate-800 dark:text-zinc-200'}`}>
                      步骤 {index + 1}: {step.desc}
                    </span>
                  </div>
                  
                  <div className="p-4 bg-slate-100/50 dark:bg-[#050505] font-mono text-xs relative group min-h-[60px]">
                    <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
                      <button 
                        onClick={() => onDiagnose(activeJob.id, step.id, step.log)}
                        disabled={diagnosingStep === step.id}
                        className="px-2 py-1.5 bg-indigo-50 dark:bg-indigo-500/20 rounded-md text-indigo-600 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-100 hover:bg-indigo-100 dark:hover:bg-indigo-500/40 border border-indigo-200 dark:border-indigo-500/30 flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        {diagnosingStep === step.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        ✨ 分析
                      </button>
                      <button className="p-1.5 bg-white dark:bg-zinc-800 rounded-md text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white border border-slate-200 dark:border-zinc-700 shadow-sm">
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {step.log.split('\n').map((line, i) => {
                      let colorClass = 'text-slate-600 dark:text-zinc-400';
                      if (line.includes('[INFO]')) colorClass = 'text-blue-600 dark:text-blue-400';
                      if (line.includes('[SUCCESS]')) colorClass = 'text-emerald-600 dark:text-emerald-400';
                      if (line.includes('[✨ AI')) colorClass = 'text-indigo-600 dark:text-indigo-300 font-semibold';
                      if (step.status === 'pending') colorClass = 'text-slate-400 dark:text-zinc-700';

                      return (
                        <div key={i} className={`py-0.5 leading-relaxed whitespace-pre-wrap ${colorClass}`}>
                          {line}
                        </div>
                      );
                    })}
                    {step.status === 'in-progress' && (
                      <div className="mt-2 text-indigo-500/60 dark:text-indigo-400/50 animate-pulse">_ 正在执行或等待指令...</div>
                    )}
                  </div>
                </div>
              ))}
           </div>
        </div>
      </div>
    </>
  );
};