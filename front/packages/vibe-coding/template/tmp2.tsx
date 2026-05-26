// ==========================================
  // 聚合逻辑：将扁平的消息聚合成「对话回合 (Turn)」
  // 一个 Turn = 1个 User 消息 + 紧随其后的若干 AI 消息 (合并为一个完整时间线展示)
  // ==========================================
  const turns = [];
  let currentTurn = null;
  
  messages.forEach(msg => {
    if (msg.role === 'user' || msg.role === 'AskUser') {
      if (currentTurn) turns.push(currentTurn);
      currentTurn = { userMsg: msg, internalSteps: [], finalContent: [] };
    } else {
      if (!currentTurn) currentTurn = { userMsg: null, internalSteps: [], finalContent: [] };

      // 提取中间过程：AskAgent, 思维链, 工具调用
      if (msg.role === 'AskAgent') {
        currentTurn.internalSteps.push({ type: 'ask', msg });
      } else if (msg.role === 'assistant') {
        if (msg.reasonContent) {
          currentTurn.internalSteps.push({ type: 'reason', msg });
        }
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          msg.toolCalls.forEach(tool => {
            currentTurn.internalSteps.push({ type: 'tool', msg, tool });
          });
        }
        // 最终内容或正在生成的流式内容
        if (msg.content || msg.hasArtifact || msg.isStreaming) {
          currentTurn.finalContent.push({ type: 'content', msg });
        }
      }
    }
  });
  if (currentTurn) turns.push(currentTurn);

  return (
    <div className="flex h-screen w-full bg-[#0E1117] text-gray-300 font-sans overflow-hidden relative">
      
      {/* ================= 左侧：聊天对话窗口 ================= */}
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

          {/* 聊天内容区 (基于 Turn 的时间线结构渲染) */}
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            <div className="space-y-8 pb-4">
              {turns.map((turn, tIdx) => {
                // 动态提取主智能体名称（产生最终回复的那个智能体）
                const mainAgentName = turn.finalContent.length > 0 
                  ? turn.finalContent[0].msg.agent 
                  : (turn.internalSteps.find(s => s.msg.agent && s.type !== 'ask')?.msg.agent || 'System');

                return (
                  <div key={tIdx} className="flex flex-col space-y-6">
                    
                    {/* ====== 用户提问层 ====== */}
                    {turn.userMsg && (
                      <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0 w-7 h-7 mt-1 rounded bg-[#2D333B] border border-gray-700 flex items-center justify-center z-10 shadow-sm">
                          <User size={14} className="text-gray-300" />
                        </div>
                        <div className="flex-1 bg-[#161B22]/50 border border-gray-800/80 rounded-xl p-3.5 shadow-sm">
                          
                          {/* 渲染附件 */}
                          {turn.userMsg.documents && turn.userMsg.documents.length > 0 && (
                            <div className="flex flex-wrap gap-2 mb-3">
                              {turn.userMsg.documents.map((doc, i) => (
                                <div key={i} className="flex items-center space-x-2 bg-[#0d1117] border border-gray-700 rounded-md px-2.5 py-1.5 text-xs cursor-pointer hover:border-gray-500 transition-colors">
                                  <FileText size={12} className="text-blue-400" />
                                  <div>
                                    <p className="text-gray-300 font-medium truncate max-w-[120px]">{doc.name}</p>
                                    {doc.size && <p className="text-[9px] text-gray-500">{doc.size}</p>}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="text-[13px] text-gray-200 leading-relaxed">
                            {turn.userMsg.content}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ====== AI 主容器层 (嵌套内部处理的时间线) ====== */}
                    {(turn.internalSteps.length > 0 || turn.finalContent.length > 0) && (
                      <div className="flex items-start space-x-3 group/agent">
                        {/* 主 AI 头像 */}
                        <div className="flex-shrink-0 w-7 h-7 mt-0.5 rounded bg-gradient-to-br from-blue-500 to-blue-700 shadow shadow-blue-900/30 flex items-center justify-center z-10">
                          <Sparkles size={14} className="text-white" />
                        </div>
                        
                        <div className="flex-1 flex flex-col min-w-0">
                          <div className="text-[13px] font-semibold text-gray-300 mb-3 pt-1">
                            {mainAgentName} 处理中
                          </div>

                          {/* 内部时间线容器 */}
                          <div className="relative pl-5 space-y-3 before:absolute before:inset-y-2 before:left-[5px] before:w-px before:bg-gray-800">
                            
                            {/* 1. 内部步骤 (派生/路由、思维链、工具调用) */}
                            {turn.internalSteps.map((step, i) => {
                              const isMainAgent = step.msg.agent === mainAgentName;
                              const isAskAgent = step.type === 'ask';
                              const isSimplified = isAskAgent || !isMainAgent;

                              // ==========================================
                              // 分支 A: 简化的其他/派生智能体节点 (极简处理)
                              // ==========================================
                              if (isSimplified) {
                                return (
                                  <div key={`step-${i}`} className="relative mt-1">
                                    <div className="absolute -left-[17px] top-1.5 w-1.5 h-1.5 rounded-full bg-gray-600 ring-4 ring-[#0E1117]" />
                                    <div className="flex items-center space-x-2 text-[11px] text-gray-500 py-0.5 pl-1">
                                      {isAskAgent && (
                                        <>
                                          <Bot size={12} className="opacity-60" />
                                          <span className="font-mono text-gray-500">{step.msg.fromAgent}</span>
                                          <ArrowRight size={10} className="opacity-40 mx-0.5" />
                                          <span className="font-mono text-gray-400">唤起 {step.msg.toAgent}</span>
                                        </>
                                      )}
                                      {!isAskAgent && step.type === 'reason' && (
                                        <>
                                          <BrainCircuit size={12} className="opacity-60" />
                                          <span className="font-mono text-gray-500">{step.msg.agent} 正在思考分析...</span>
                                        </>
                                      )}
                                      {!isAskAgent && step.type === 'tool' && (
                                        <>
                                          {step.tool.toolName === 'runAgent' ? <Cpu size={12} className="opacity-60" /> : <Wrench size={12} className="opacity-60" />}
                                          <span className="font-mono truncate max-w-[220px] text-gray-500">
                                            {step.tool.toolName === 'runAgent' ? `后台调度子智能体` : `${step.msg.agent} 执行 ${step.tool.toolName}`}
                                          </span>
                                          {step.tool.status === 'success' && <Check size={10} className="text-green-500/50 ml-1" />}
                                          {step.tool.status === 'failed' && <XCircle size={10} className="text-red-500/50 ml-1" />}
                                          {step.tool.status === 'pending' && <Loader2 size={10} className="text-blue-500/50 animate-spin ml-1" />}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                );
                              }

                              // ==========================================
                              // 分支 B: 主智能体核心步骤 (保持原本的强调样式)
                              // ==========================================
                              return (
                                <div key={`step-${i}`} className="relative">
                                  {/* 时间线高亮圆点 */}
                                  <div className="absolute -left-[18px] top-1.5 w-2 h-2 rounded-full bg-blue-500/50 ring-4 ring-[#0E1117]" />
                                  
                                  <div className="text-xs text-gray-400">
                                    {/* 主智能体思维链 */}
                                    {step.type === 'reason' && (
                                      <details className="group border border-gray-800/80 bg-[#161B22]/40 rounded-lg overflow-hidden w-full max-w-[95%]">
                                        <summary className="flex items-center px-3 py-2 text-xs font-medium text-gray-400 cursor-pointer hover:bg-gray-800/50 hover:text-gray-300 list-none [&::-webkit-details-marker]:hidden select-none">
                                          <BrainCircuit size={12} className="mr-2 text-emerald-500" />
                                          <span className="flex-1">主智能体的思考过程</span>
                                          <ChevronRight size={12} className="ml-2 group-open:rotate-90 transition-transform duration-200" />
                                        </summary>
                                        <div className="px-3 pb-3 pt-1 border-t border-gray-800/50 text-[11px] text-gray-500 leading-relaxed whitespace-pre-wrap font-mono">
                                          {step.msg.reasonContent}
                                        </div>
                                      </details>
                                    )}

                                    {/* 主智能体工具调用 */}
                                    {step.type === 'tool' && (() => {
                                      const tool = step.tool;
                                      let parsedArgs = {};
                                      try { parsedArgs = JSON.parse(tool.args); } catch(e) {}

                                      const StatusIcon = () => (
                                        <div className="flex-shrink-0 flex items-center ml-2">
                                          {tool.status === 'success' && <Check size={12} className="text-green-500" />}
                                          {tool.status === 'failed' && <XCircle size={12} className="text-red-500" />}
                                          {tool.status === 'pending' && <Loader2 size={12} className="text-blue-500 animate-spin" />}
                                        </div>
                                      );

                                      switch (tool.toolName) {
                                        case 'runAgent':
                                          return (
                                            <div className="flex items-center justify-between bg-purple-900/20 border border-purple-800/40 rounded-lg px-3 py-2 w-full max-w-[95%] shadow-sm">
                                              <div className="flex items-center space-x-2 text-xs min-w-0">
                                                <div className="p-1 bg-purple-500/20 rounded">
                                                  <Cpu size={12} className="text-purple-400" />
                                                </div>
                                                <span className="text-purple-200/80 truncate">调用子智能体: <span className="font-semibold text-purple-200">{parsedArgs.agentName || parsedArgs.agent || 'Unknown'}</span></span>
                                              </div>
                                              <StatusIcon />
                                            </div>
                                          );
                                        case 'loadSkill':
                                          return (
                                            <div className="flex items-center justify-between bg-amber-900/10 border border-amber-800/40 rounded-lg px-3 py-2 w-full max-w-[95%] shadow-sm">
                                              <div className="flex items-center space-x-2 text-xs min-w-0">
                                                <div className="p-1 bg-amber-500/20 rounded">
                                                  <BookOpen size={12} className="text-amber-400" />
                                                </div>
                                                <span className="text-amber-200/80 truncate">加载核心技能: <span className="font-semibold text-amber-200">{parsedArgs.skillName || parsedArgs.skill || 'Unknown'}</span></span>
                                              </div>
                                              <StatusIcon />
                                            </div>
                                          );
                                        case 'readFile':
                                          return (
                                            <div className="flex items-center justify-between bg-blue-900/10 border border-blue-800/40 rounded-lg px-3 py-2 w-full max-w-[95%] shadow-sm">
                                              <div className="flex items-center space-x-2 text-xs min-w-0">
                                                <div className="p-1 bg-blue-500/20 rounded">
                                                  <FileText size={12} className="text-blue-400" />
                                                </div>
                                                <span className="text-blue-200/80 truncate">读取文件: <span className="font-mono text-blue-300">{parsedArgs.filepath || parsedArgs.file || 'Unknown'}</span></span>
                                              </div>
                                              <StatusIcon />
                                            </div>
                                          );
                                        case 'writeFile':
                                          return (
                                            <div className="flex items-center justify-between bg-emerald-900/10 border border-emerald-800/40 rounded-lg px-3 py-2 w-full max-w-[95%] shadow-sm">
                                              <div className="flex items-center space-x-2 text-xs min-w-0">
                                                <div className="p-1 bg-emerald-500/20 rounded">
                                                  <FileEdit size={12} className="text-emerald-400" />
                                                </div>
                                                <span className="text-emerald-200/80 truncate">写入文件: <span className="font-mono text-emerald-300">{parsedArgs.filepath || parsedArgs.file || 'Unknown'}</span></span>
                                              </div>
                                              <StatusIcon />
                                            </div>
                                          );
                                        default:
                                          return (
                                            <details className="group border border-gray-800/80 bg-[#161B22]/40 rounded-lg overflow-hidden w-full max-w-[95%]">
                                              <summary className="flex items-center px-3 py-2 text-xs font-medium text-gray-400 cursor-pointer hover:bg-gray-800/50 hover:text-gray-300 list-none [&::-webkit-details-marker]:hidden select-none">
                                                <Wrench size={12} className="mr-2 text-yellow-500" />
                                                <span className="font-mono truncate flex-1">工具执行: {step.tool.toolName}</span>
                                                <StatusIcon />
                                                <ChevronRight size={12} className="opacity-50 group-open:rotate-90 transition-transform duration-200 ml-2" />
                                              </summary>
                                              <div className="px-3 pb-3 pt-1 border-t border-gray-800/50 text-[11px] text-gray-500 font-mono bg-[#0d1117]/30">
                                                <div className="mb-1"><span className="text-purple-400/80">Args:</span> {step.tool.args}</div>
                                                {step.tool.result && <div><span className="text-green-400/80">Result:</span> {step.tool.result}</div>}
                                                {step.tool.error && <div className="text-red-400/80">Error: {step.tool.error}</div>}
                                              </div>
                                            </details>
                                          );
                                      }
                                    })()}
                                  </div>
                                </div>
                              );
                            })}

                            {/* 2. 最终回复结果展现 */}
                            {turn.finalContent.map((item, i) => (
                              <div key={`final-${i}`} className="relative mt-2">
                                {/* 终点加粗圆点 */}
                                <div className="absolute -left-[19px] top-2 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-[#0E1117]" />
                                
                                <div className="pl-1.5 pb-2">
                                  {/* 文本结果 */}
                                  <div className="text-[13px] text-gray-200 leading-relaxed whitespace-pre-wrap">
                                    {item.msg.content}
                                    {item.msg.isStreaming && <span className="inline-block w-1.5 h-3.5 ml-1 bg-gray-400 animate-pulse align-middle" />}
                                  </div>

                                  {/* 原型产物卡片 */}
                                  {item.msg.hasArtifact && (
                                    <div className="mt-3 border border-gray-700/80 bg-[#161B22] rounded-lg p-3 hover:border-gray-500 transition-colors cursor-pointer shadow-sm w-full max-w-[95%]">
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center space-x-3">
                                          <div className="p-1.5 bg-blue-900/30 rounded-md">
                                            <Code2 size={16} className="text-blue-400" />
                                          </div>
                                          <div>
                                            <p className="text-sm font-medium text-gray-200">{item.msg.artifactTitle}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5">Code Artifact Ready</p>
                                          </div>
                                        </div>
                                        <button className="p-1.5 text-gray-500 hover:text-gray-300 hover:bg-gray-700 rounded-md transition-colors border border-transparent hover:border-gray-600">
                                          <Play size={14} />
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {/* AI 消息底部操作栏 */}
                                  <div className="flex items-center space-x-4 pt-3 opacity-0 group-hover/agent:opacity-100 transition-opacity">
                                    <span className="text-[10px] text-gray-600 font-mono">{formatTime(item.msg.timestamp)}</span>
                                    <button className="text-[10px] text-gray-500 hover:text-gray-300 flex items-center transition-colors">
                                      <RefreshCw size={10} className="mr-1" /> 重试
                                    </button>
                                    <button className="text-[10px] text-gray-500 hover:text-gray-300 flex items-center transition-colors">
                                      <Copy size={10} className="mr-1" /> 复制
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>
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