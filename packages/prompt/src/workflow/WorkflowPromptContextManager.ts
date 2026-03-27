import * as path from 'path';
import * as fs from 'fs';
import { IWorkflowPromptContext, IWorkflowPromptContextManager, MessageSession, MessageChannel, PowerClawConfig, powerClawConfigId, workflowPromptContextId } from '@xyxandwxx/common';
import { WorkflowMessageContext } from './WorkflowMessageContext';
import { autoWired, standaloneService } from '@xyxandwxx/autofac';


export class WorkflowPromptContextManager implements IWorkflowPromptContextManager {

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;

    


    public createContext(session: MessageSession, messageChannel: MessageChannel): IWorkflowPromptContext {
        // 上下文保存目录
        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', session.messageId);
        const contextFile = path.join(contextDir, 'context.json');
        
        // 获取工作流上下文实例
        const buildContext: IWorkflowPromptContext = standaloneService.get(workflowPromptContextId);

        // 检查上下文是否存在
        if (fs.existsSync(contextFile)) {
            // 加载上下文
            const contextData = JSON.parse(fs.readFileSync(contextFile, 'utf8'));
            Object.assign(buildContext, contextData);
        }

        // 设置必要的字段
        buildContext.session = session;
        buildContext.messageChannel = messageChannel;
        buildContext.startTime = Date.now();
        buildContext.endTime = 0;
        buildContext.workspaceDir = path.join(this.config!.rootDir, 'session_workspace', session.messageId);
        buildContext.useModels = this.config?.useModelContext;

        return buildContext;
    }

    
    public saveContext(context: IWorkflowPromptContext): void {
        // 上下文保存目录
        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', context.session.messageId);
        const contextFile = path.join(contextDir, 'context.json');
        const statsFile = path.join(contextDir, 'statistics.json');
        
        // 确保目录存在
        if (!fs.existsSync(contextDir)) {
            fs.mkdirSync(contextDir, { recursive: true });
        }
        
        // 构建要保存的上下文数据（排除内存中获取的字段和注入的字段）
        const contextData = {
            // 只保存必要的字段
            workspaceDir: context.workspaceDir,
            useModels: context.useModels,
            // 其他需要保存的字段
            ...context
        };
        
        // 删除不需要保存的字段
        delete contextData.session;
        delete contextData.messageChannel;
        delete contextData.startTime;
        delete contextData.endTime;
        
        // 保存上下文
        fs.writeFileSync(contextFile, JSON.stringify(contextData, null, 2), 'utf8');
        
        // 构建统计信息
        const statistics = {
            executionTime: context.endTime > 0 ? context.endTime - context.startTime : 0,
            tokenCount: context.tokenCount || 0,
            success: context.success !== false,
            // 其他统计信息
            timestamp: Date.now()
        };
        
        // 保存统计信息
        fs.writeFileSync(statsFile, JSON.stringify(statistics, null, 2), 'utf8');
    }
 
}

