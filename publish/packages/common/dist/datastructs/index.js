export * from '../datastructs/tables/index.js';
export * from '../datastructs/ChannelMessageEventFactory.js';
/**
 * 调用使用情况
 */
export class CallUsage {
    /**
     * 总调用次数
     */
    totals = 0;
    /**
     * 工具调用统计
     */
    success = new Map();
    /**
     * 工具调用失败统计
     */
    fail = new Map();
    /**
     * 添加成功调用
     * @param callName 谥具名称（或技能名称）
     */
    addSuccess(callName) {
        this.success.set(callName, (this.success.get(callName) || 0) + 1);
        this.totals++;
    }
    /**
     * 添加失败调用
     * @param callName 谥具名称（或技能名称）
     */
    addFail(callName) {
        this.fail.set(callName, (this.fail.get(callName) || 0) + 1);
        this.totals++;
    }
}
