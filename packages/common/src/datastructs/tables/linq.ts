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
 * 数据通用基类
 */
export abstract class Linq<T extends Entity<any>> {
    /**
     * 表
     */
    public table: Entity<T>;

    /**
     * where 条件
     */
    protected conditions: Array<{
        type: 'AND' | 'OR';
        field: string;
        op: CompareOp;
        value: any;
    }> = [];

    constructor(table: Entity<T>) {
        this.table = table;
    }

    /**
     * 转换为SQL语句（子类实现）
     */
    abstract toSql(): string;

    /**
     * 添加 AND 查询条件
     * @param selector 查询字段选择器
     * @param op 查询操作符
     * @param value 查询值
     * @returns this
     */
    public and(selector: Selector<T>, op: CompareOp, value: any): this {
        this.conditions.push({
            type: 'AND',
            field: getFieldName(selector),
            op,
            value
        });
        return this;
    }

    /**
     * 添加 OR 查询条件
     * @param selector 查询字段选择器
     * @param op 查询操作符
     * @param value 查询值
     * @returns this
     */
    public or(selector: Selector<T>, op: CompareOp, value: any): this {
        this.conditions.push({
            type: 'OR',
            field: getFieldName(selector),
            op,
            value
        });
        return this;
    }

    /**
     * 构建 WHERE 子句
     */
    protected buildWhereClause(): string {
        if (this.conditions.length === 0) {
            return '';
        }

        const whereClauses = this.conditions.map((cond, index) => {
            const valueStr = this.formatValue(cond.value, cond.op);
            const clause = `${cond.field} ${cond.op} ${valueStr}`;

            if (index === 0) {
                return clause;
            }
            return `${cond.type} ${clause}`;
        });

        return ` WHERE ${whereClauses.join(' ')}`;
    }

    /**
     * 格式化值
     */
    protected formatValue(value: any, op: CompareOp): string {
        if (op === CompareOp.In || op === CompareOp.NotIn) {
            if (Array.isArray(value)) {
                return `(${value.map(v => this.escapeValue(v)).join(', ')})`;
            }
        }
        return this.escapeValue(value);
    }

    /**
     * 转义值
     */
    protected escapeValue(value: any): string {
        if (value === null) return 'NULL';
        if (typeof value === 'string') {
            return `'${value.replace(/'/g, "''")}'`;
        }
        if (typeof value === 'boolean') {
            return value ? '1' : '0';
        }
        return String(value);
    }
}


export class QueryBuilder<T extends Entity<any>> extends Linq<T> {
    /**
     * 选择的字段
     */
    private selectFields: string[] = [];

    /**
     * 选择字段
     * @param selectors 字段选择器数组
     * @returns this
     */
    public select(...selectors: Selector<T>[]): this {
        this.selectFields = selectors.map(s => getFieldName(s));
        return this;
    }

    /**
     * 转换为 SQL 语句
     */
    public toSql(): string {
        const fields = this.selectFields.length > 0
            ? this.selectFields.join(', ')
            : '*';

        let sql = `SELECT ${fields} FROM ${this.table.name}`;
        sql += this.buildWhereClause();

        return sql;
    }
}

export class UpdateBuilder<T extends Entity<any>> extends Linq<T> {
    /**
     * 更新字段
     */
    private updateFields: Map<string, any> = new Map();

    /**
     * 设置需要更新的字段
     * @param field 字段 (t) => t.name
     * @param newValue 新值
     * @returns this
     */
    public set(field: Selector<T>, newValue: any): this {
        const fieldName = getFieldName(field);
        this.updateFields.set(fieldName, newValue);
        return this;
    }

    /**
     * 转换为 SQL 语句
     */
    public toSql(): string {
        if (this.updateFields.size === 0) {
            throw new Error('没有指定要更新的字段');
        }

        const setClause = Array.from(this.updateFields.entries())
            .map(([field, value]) => `${field} = ${this.escapeValue(value)}`)
            .join(', ');

        let sql = `UPDATE ${this.table.name} SET ${setClause}`;
        sql += this.buildWhereClause();

        return sql;
    }
}

export class DeleteBuilder<T extends Entity<any>> extends Linq<T> {
    /**
     * 转换为 SQL 语句
     */
    public toSql(): string {
        let sql = `DELETE FROM ${this.table.name}`;
        sql += this.buildWhereClause();

        return sql;
    }
}


