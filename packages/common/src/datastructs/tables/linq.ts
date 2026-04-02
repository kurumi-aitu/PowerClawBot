import { Entity } from '../../databaseId';

export enum CompareOp {
  Equal = '=',
  NotEqual = '!=',
  LessThan = '<',
  GreateThan = '>',
  LessThanOrEqual = '<=',
  GreateThanOrEqual = '>=',
  Like = 'LIKE',
  NotLike = 'NOT LIKE',
  In = 'IN',
  NotIn = 'NOT IN',
}
export type Selector<T> = (item: T) => any;

function getFieldName<T>(selector: Selector<T>): string {
  const fnStr = selector.toString();
  const match = fnStr.match(/return\s+([\w.]+);?/) || 
                fnStr.match(/=>\s*([\w.]+)/);
  if (!match) throw new Error('无法提取字段名');
  return match[1].split('.').pop()!;
}

/**
 * 数据通用接口
 */
export interface Linq<T extends Entity<any>> {
    /**
     * 转换为SQL语句
     */
    toSql(): string;

    /**
     * 添加查询条件
     * @param selector 查询字段选择器
     * @param op 查询操作符
     * @param value 查询值
     * @returns this
     */
    and(selector: Selector<T>, op: CompareOp, value: any): this;

    /**
     * 添加查询条件
     * @param selector 查询字段选择器
     * @param op 查询操作符
     * @param value 查询值
     * @returns this
     */
    or(selector: Selector<T>, op: CompareOp, value: any): this;
}


export class QueryBuilder<T> implements Linq<T> {
    
}

export class UpdateBuilder<T> implements Linq<T> {
    /**
     * 表
     */
    public table : Entity<T>;


    constructor(table : Entity<T>) {
        this.table = table;
    }
    
    /**
     * 添加需要更新的字段
     * @param field 字段 (t) => t.name
     * @returns 
     */
    public update(field : Selector<T>, newValue : any) : this {
        // todo 


        return this;
    }
}

export class DeleteBuilder<T> implements Linq<T> {
    /**
     * 表
     */
    public table : Entity<T>;

    constructor(table : Entity<T>) {
        this.table = table;
    }

    
}


