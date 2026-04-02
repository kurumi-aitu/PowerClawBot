import { Entity } from "@/databaseId";
import { QueryBuilder, UpdateBuilder } from '@/datastructs/tables/linq';


export interface IDataBase {

    /**
     * 查询数据库表中的数据
     * @template T - 查询字段
     * @template E - 数据库表结构 接口
     * @param query 查询构建器
     * @returns 查询结果数组
     */
    query<T extends keyof Entity<E>, E>(query: QueryBuilder<T>): E[];

    /**
     * 向数据库表中添加数据
     * @template E - 数据库表结构 接口
     * @param entity 要添加的数据
     * @param table 数据库表配置
     * @returns 添加结果
     */
    insert<E>(entity: E, table: Entity<E>): E;

    /**
     * 删除数据库表中的数据
     * @template E - 数据库表结构 接口
     * @param query 删除查询构建器
     * @returns 删除结果
     */
    delete<E>(query: QueryBuilder<E>): number;

    /**
     * 更新数据库表中的数据
     * @template E - 数据库表结构 接口
     * @param entity 要更新的数据
     * @param table 数据库表配置
     * @returns 更新结果
     */
    update<E>(update : UpdateBuilder<E>): number;

}

