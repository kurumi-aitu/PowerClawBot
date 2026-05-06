import { IUserWorkflowSessionContext } from '@xyxandwxx/common';
import { LRUCache } from 'lru-cache';

/**
 * 缓存的上下文数据结构
 */
interface CachedContext {
    /** 工作流上下文对象 */
    context: IUserWorkflowSessionContext;
    /** 所属用户名 */
    username: string;
    /** 最后访问时间 */
    lastAccessTime: number;
}

/**
 * 上下文缓存类
 * 使用 LRU 策略缓存工作流上下文，避免频繁磁盘读取
 */
export class ContextCache {
    /** LRU 缓存：sessionId -> CachedContext */
    private cache: LRUCache<string, CachedContext>;

    /** 用户到会话的映射：username -> Set<sessionId> */
    private userSessionMap: Map<string, Set<string>>;

    /**
     * 构造函数
     * @param maxSize 最大缓存数量
     * @param ttl 生存时间（毫秒），默认 30 分钟
     */
    constructor(maxSize: number = 100, ttl: number = 1000 * 60 * 30) {
        this.cache = new LRUCache({
            max: maxSize,
            ttl: ttl,
            // 当条目被淘汰时的回调
            dispose: (value: CachedContext, key: string) => {
                this.removeFromUserMap(value.username, key);
            }
        });

        this.userSessionMap = new Map();
    }

    /**
     * 获取缓存的上下文
     * @param sessionId 会话 ID
     * @returns 上下文对象，如果不存在则返回 undefined
     */
    get(sessionId: string): IUserWorkflowSessionContext | undefined {
        const cached = this.cache.get(sessionId);
        if (cached) {
            cached.lastAccessTime = Date.now();
            return cached.context;
        }
        return undefined;
    }

    /**
     * 设置缓存
     * @param sessionId 会话 ID
     * @param context 上下文对象
     * @param username 用户名
     */
    set(sessionId: string, context: IUserWorkflowSessionContext, username: string): void {
        const cached: CachedContext = {
            context,
            username,
            lastAccessTime: Date.now()
        };

        this.cache.set(sessionId, cached);

        // 更新 userSessionMap
        this.addToUserMap(username, sessionId);
    }

    /**
     * 删除缓存
     * @param sessionId 会话 ID
     */
    delete(sessionId: string): void {
        const cached = this.cache.get(sessionId);
        if (cached) {
            this.removeFromUserMap(cached.username, sessionId);
        }
        this.cache.delete(sessionId);
    }

    /**
     * 获取用户的所有会话 ID
     * @param username 用户名
     * @returns 会话 ID 集合
     */
    getUserSessions(username: string): Set<string> {
        return this.userSessionMap.get(username) || new Set();
    }

    /**
     * 清空所有缓存
     */
    clear(): void {
        this.cache.clear();
        this.userSessionMap.clear();
    }

    /**
     * 获取缓存统计信息
     * @returns 统计信息对象
     */
    getStats(): {
        size: number;
        maxSize: number;
        userCount: number;
    } {
        return {
            size: this.cache.size,
            maxSize: this.cache.max,
            userCount: this.userSessionMap.size
        };
    }

    /**
     * 添加用户到会话的映射
     * @param username 用户名
     * @param sessionId 会话 ID
     * @private
     */
    private addToUserMap(username: string, sessionId: string): void {
        if (!this.userSessionMap.has(username)) {
            this.userSessionMap.set(username, new Set());
        }
        this.userSessionMap.get(username)!.add(sessionId);
    }

    /**
     * 从用户映射中删除会话
     * @param username 用户名
     * @param sessionId 会话 ID
     * @private
     */
    private removeFromUserMap(username: string, sessionId: string): void {
        const sessions = this.userSessionMap.get(username);
        if (sessions) {
            sessions.delete(sessionId);
            // 如果用户没有会话了，删除用户条目
            if (sessions.size === 0) {
                this.userSessionMap.delete(username);
            }
        }
    }
}
