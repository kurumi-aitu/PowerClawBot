import { IDataBase } from '@xyxandwxx/common';
import { Entity, QueryBuilder, UpdateBuilder } from '@xyxandwxx/common';
import sqlite3 from 'sqlite3';
import { open, Database as SqliteDatabase } from 'sqlite';

/**
 * SQLite 数据库实现类
 */
export class Database implements IDataBase {
    private db: SqliteDatabase | null = null;
    private dbPath: string;
    private tables: Map<string, Entity<any>> = new Map();

    constructor(dbPath: string) {
        this.dbPath = dbPath;
    }

    /**
     * 注册数据库表
     * @template E - 数据库表结构 接口
     * @param table 数据库表配置
     */
    public registerTable<E extends Entity<any>>(table: E): void {
        console.log(`[Database] 注册表: ${table.name}`);
        this.tables.set(table.name, table);
    }

    /**
     * 初始化数据库连接并同步表结构（Code First）
     */
    public async initDataBase(): Promise<void> {
        console.log('[Database] 正在初始化数据库...');

        // 打开数据库连接
        this.db = await open({
            filename: this.dbPath,
            driver: sqlite3.Database
        });

        console.log(`[Database] 数据库连接成功: ${this.dbPath}`);

        // 同步所有注册的表结构
        await this.syncTables();

        console.log('[Database] 数据库初始化完成');
    }

    /**
     * 同步表结构（Code First）
     */
    private async syncTables(): Promise<void> {
        const db = this.ensureConnected();

        console.log(`[Database] 开始同步 ${this.tables.size} 个表结构...`);

        for (const [tableName, table] of this.tables.entries()) {
            try {
                // 检查表是否存在
                const tableExists = await this.checkTableExists(tableName);

                if (!tableExists) {
                    // 表不存在，创建表
                    console.log(`[Database] 创建表: ${tableName}`);
                    const createSQL = table.toCreateTableSQL();
                    console.log(`[Database] SQL: ${createSQL}`);
                    await db.exec(createSQL);
                    console.log(`[Database] ✓ 表 ${tableName} 创建成功`);
                } else {
                    // 表已存在，检查并更新字段
                    console.log(`[Database] 表 ${tableName} 已存在，检查字段...`);
                    await this.syncTableColumns(tableName, table);
                }
            } catch (error) {
                console.error(`[Database] ✗ 同步表 ${tableName} 失败:`, error);
                throw error;
            }
        }

        console.log('[Database] 表结构同步完成');
    }

    /**
     * 检查表是否存在
     */
    private async checkTableExists(tableName: string): Promise<boolean> {
        const db = this.ensureConnected();
        const result = await db.get(
            `SELECT name FROM sqlite_master WHERE type='table' AND name=?`,
            [tableName]
        );
        return !!result;
    }

    /**
     * 同步表字段（添加缺失的字段）
     * 注意：SQLite 不支持删除或修改字段，只能添加新字段
     */
    private async syncTableColumns(tableName: string, table: Entity<any>): Promise<void> {
        const db = this.ensureConnected();

        // 获取现有字段
        const existingColumns = await db.all(`PRAGMA table_info(${tableName})`);
        const existingColumnNames = new Set(existingColumns.map((col: any) => col.name));

        // 查找需要添加的字段
        const columnsToAdd = table.columns.filter(field => !existingColumnNames.has(field.name));

        if (columnsToAdd.length === 0) {
            console.log(`[Database] 表 ${tableName} 字段无变化`);
            return;
        }

        // 添加新字段
        for (const field of columnsToAdd) {
            try {
                let alterSQL = `ALTER TABLE ${tableName} ADD COLUMN ${field.name} ${field.type}`;

                // SQLite 的 ALTER TABLE ADD COLUMN 限制：
                // 1. 不能添加 PRIMARY KEY 约束
                // 2. 不能添加 NOT NULL 约束（除非有 DEFAULT 值）
                if (field.nullable === false && field.defaultValue === undefined) {
                    console.warn(
                        `[Database] 警告: 字段 ${field.name} 标记为 NOT NULL 但没有默认值，` +
                        `SQLite 不支持此操作，将添加为可空字段`
                    );
                } else if (field.nullable === false) {
                    alterSQL += ' NOT NULL';
                }

                if (field.defaultValue !== undefined) {
                    if (typeof field.defaultValue === 'string' &&
                        (field.defaultValue === 'CURRENT_TIMESTAMP' || field.defaultValue.includes('('))) {
                        alterSQL += ` DEFAULT ${field.defaultValue}`;
                    } else if (typeof field.defaultValue === 'string') {
                        alterSQL += ` DEFAULT '${field.defaultValue}'`;
                    } else {
                        alterSQL += ` DEFAULT ${field.defaultValue}`;
                    }
                }

                console.log(`[Database] 添加字段: ${alterSQL}`);
                await db.exec(alterSQL);
                console.log(`[Database] ✓ 字段 ${tableName}.${field.name} 添加成功`);
            } catch (error) {
                console.error(`[Database] ✗ 添加字段 ${tableName}.${field.name} 失败:`, error);
                throw error;
            }
        }
    }

    /**
     * 初始化数据库连接（兼容旧方法）
     * @deprecated 请使用 initDataBase() 方法
     */
    public async init(): Promise<void> {
        await this.initDataBase();
    }

    /**
     * 关闭数据库连接
     */
    public async close(): Promise<void> {
        if (this.db) {
            await this.db.close();
            this.db = null;
        }
    }

    /**
     * 确保数据库已连接
     */
    private ensureConnected(): SqliteDatabase {
        if (!this.db) {
            throw new Error('数据库未初始化，请先调用 init() 方法');
        }
        return this.db;
    }

    /**
     * 查询数据库表中的数据
     * @template T - 查询字段
     * @template E - 数据库表结构 接口
     * @param query 查询构建器
     * @returns 查询结果数组
     */
    public async query<T extends Entity<E>, E>(query: QueryBuilder<T>): Promise<E[]> {
        const db = this.ensureConnected();
        const sql = query.toSql();

        console.log('[Database] 执行查询:', sql);

        try {
            const rows = await db.all(sql);
            return rows as E[];
        } catch (error) {
            console.error('[Database] 查询失败:', error);
            throw error;
        }
    }

    /**
     * 向数据库表中添加数据
     * @template E - 数据库表结构 接口
     * @param entity 要添加的数据
     * @param table 数据库表配置
     * @returns 添加结果
     */
    public async insert<E>(entity: E, table: Entity<E>): Promise<E> {
        const db = this.ensureConnected();

        // 获取所有字段和值
        const fields = Object.keys(entity as any).filter(key => key !== 'id' || (entity as any)[key] !== undefined);
        const values = fields.map(field => (entity as any)[field]);

        // 构建 SQL
        const placeholders = fields.map(() => '?').join(', ');
        const sql = `INSERT INTO ${table.name} (${fields.join(', ')}) VALUES (${placeholders})`;

        console.log('[Database] 执行插入:', sql, values);

        try {
            const result = await db.run(sql, values);

            // 如果有自增 ID，返回包含 ID 的对象
            if (result.lastID) {
                return { ...entity, id: result.lastID } as E;
            }

            return entity;
        } catch (error) {
            console.error('[Database] 插入失败:', error);
            throw error;
        }
    }

    /**
     * 删除数据库表中的数据
     * @template E - 数据库表结构 接口
     * @param query 删除查询构建器
     * @returns 删除的行数
     */
    public async delete<E extends Entity<any>>(query: QueryBuilder<E>): Promise<number> {
        const db = this.ensureConnected();
        const sql = query.toSql().replace(/^SELECT .+ FROM/, 'DELETE FROM');

        console.log('[Database] 执行删除:', sql);

        try {
            const result = await db.run(sql);
            return result.changes || 0;
        } catch (error) {
            console.error('[Database] 删除失败:', error);
            throw error;
        }
    }

    /**
     * 更新数据库表中的数据
     * @template E - 数据库表结构 接口
     * @param update 更新构建器
     * @returns 更新的行数
     */
    public async update<E extends Entity<any>>(update: UpdateBuilder<E>): Promise<number> {
        const db = this.ensureConnected();
        const sql = update.toSql();

        console.log('[Database] 执行更新:', sql);

        try {
            const result = await db.run(sql);
            return result.changes || 0;
        } catch (error) {
            console.error('[Database] 更新失败:', error);
            throw error;
        }
    }

    /**
     * 执行原始 SQL
     */
    public async exec(sql: string): Promise<void> {
        const db = this.ensureConnected();
        await db.exec(sql);
    }

    /**
     * 运行原始 SQL（支持参数化查询）
     */
    public async run(sql: string, params?: any[]): Promise<number> {
        const db = this.ensureConnected();
        return (await db.run(sql, params)).changes || 0;
    }

    /**
     * 查询所有结果
     */
    public async all<T = any>(sql: string, params?: any[]): Promise<T[]> {
        const db = this.ensureConnected();
        return await db.all(sql, params);
    }

    /**
     * 查询单行结果
     */
    public async get<T = any>(sql: string, params?: any[]): Promise<T | undefined> {
        const db = this.ensureConnected();
        return await db.get(sql, params);
    }
}