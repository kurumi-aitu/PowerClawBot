
import { Skill } from "@/impls/tools/Skill";
import { SkillManager } from "@/impls/tools/SkillManager";
import { standaloneService, SyncDescriptor } from "@dfjs/auto-ioc";
import { Config } from "@/config";
import { ISkillManager } from "@/common/src/interfaces/ISkillManager";
import { agentManagerId, skillManagerId, toolsManagerId } from "@/serviceId";
import { AgentManager } from "@/impls/tools/AgentManager";
import { ToolsManager } from "@/impls/tools/ToolsManager";
import { IAgentManager } from "@/common/src/interfaces/IAgentManager";
import { IToolsManager } from "@/common/src/interfaces/IToolsManager";
import { Logger } from "@/common/impls/Logger";
import { loggerId } from "@/common/interfaces/serviceId";
import { ILogger } from "@/common/interfaces/ILogger";
import { configId } from "../../workflow-services/src/configs";



(async () => {
    standaloneService.register<ILogger>(loggerId, new SyncDescriptor(Logger, [], true));
    standaloneService.register<Config>(configId, new SyncDescriptor(Config, ['D:\\workspace2\\nodejs-projects\\workflows\\packages\\ai\\test_data\\config.json']));
    standaloneService.register<ISkillManager>(skillManagerId, new SyncDescriptor(SkillManager, [], true));
    standaloneService.register<IToolsManager>(toolsManagerId, new SyncDescriptor(ToolsManager, [], true));
    standaloneService.register<IAgentManager>(agentManagerId, new SyncDescriptor(AgentManager, [], true));
    standaloneService.startService();

    const manager = standaloneService.get(skillManagerId);
    await manager.loadSkillsToMemory();
    console.log(manager.skills.map(s => s.name).join('\n'));

    // const skill = await Skill.create('./test_data/skills/test');
    // console.log(skill.name, skill.describe);
})();


