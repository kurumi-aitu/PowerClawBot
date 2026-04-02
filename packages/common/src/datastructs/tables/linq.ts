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

// /**
//  * 数据通用接口
//  */
// export interface Linq<T extends Entity<any>> {
//     /**
//      * 转换为SQL语句
//      */
//     toSql(): string;

//     and(linq): this;
// }


// class QueryBuilder<T> {
//   where(selector: Selector<T>, op: CompareOp, value: any): this {
//     const field = getFieldName(selector);
//     this.filters.push({ field, op, value });
//     return this;
//   }
// }



