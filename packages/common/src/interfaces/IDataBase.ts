import { Entity } from "@/databaseId";
import { QueryBuilder, UpdateBuilder } from '@/datastructs/tables/linq';


export interface IDataBase {
    /**
     * 注册数据库表
     * @template E - 数据库表结构 接口
     * @param table 数据库表配置
     */
    registerTable<E extends Entity<any>>(table: E): void;
    
    /**
     * 初始化数据库连接
     */
    initDataBase(): Promise<void>;

    /**
     * 查询数据库表中的数据
     * @template T - 查询字段
     * @template E - 数据库表结构 接口
     * @param query 查询构建器
     * @returns 查询结果数组
     */
    query<T extends Entity<E>, E>(query: QueryBuilder<T>): Promise<E[]>;

    /**
     * 向数据库表中添加数据
     * @template E - 数据库表结构 接口
     * @param entity 要添加的数据
     * @param table 数据库表配置
     * @returns 添加结果
     */
    insert<E>(entity: E, table: Entity<E>): Promise<E>;

    /**
     * 删除数据库表中的数据
     * @template E - 数据库表结构 接口
     * @param query 删除查询构建器
     * @returns 删除的行数
     */
    delete<E extends Entity<any>>(query: QueryBuilder<E>): Promise<number>;

    /**
     * 更新数据库表中的数据
     * @template E - 数据库表结构 接口
     * @param update 更新构建器
     * @returns 更新的行数
     */
    update<E extends Entity<any>>(update: UpdateBuilder<E>): Promise<number>;

}

