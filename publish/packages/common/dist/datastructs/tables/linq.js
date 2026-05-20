export var CompareOp;
(function (CompareOp) {
    CompareOp["Equal"] = "=";
    CompareOp["NotEqual"] = "!=";
    CompareOp["LessThan"] = "<";
    CompareOp["GreateThan"] = ">";
    CompareOp["LessThanOrEqual"] = "<=";
    CompareOp["GreateThanOrEqual"] = ">=";
    CompareOp["Like"] = "LIKE";
    CompareOp["NotLike"] = "NOT LIKE";
    CompareOp["In"] = "IN";
    CompareOp["NotIn"] = "NOT IN";
})(CompareOp || (CompareOp = {}));
function getFieldName(selector) {
    const fnStr = selector.toString();
    const match = fnStr.match(/return\s+([\w.]+);?/) ||
        fnStr.match(/=>\s*([\w.]+)/);
    if (!match)
        throw new Error('无法提取字段名');
    return match[1].split('.').pop();
}
/**
 * 数据通用基类
 */
export class Linq {
    /**
     * 表
     */
    table;
    /**
     * where 条件
     */
    conditions = [];
    constructor(table) {
        this.table = table;
    }
    /**
     * 添加 AND 查询条件
     * @param selector 查询字段选择器
     * @param op 查询操作符
     * @param value 查询值
     * @returns this
     */
    and(selector, op, value) {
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
    or(selector, op, value) {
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
    buildWhereClause() {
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
    formatValue(value, op) {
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
    escapeValue(value) {
        if (value === null)
            return 'NULL';
        if (typeof value === 'string') {
            return `'${value.replace(/'/g, "''")}'`;
        }
        if (typeof value === 'boolean') {
            return value ? '1' : '0';
        }
        return String(value);
    }
}
export class QueryBuilder extends Linq {
    /**
     * 选择的字段
     */
    selectFields = [];
    /**
     * 选择字段
     * @param selectors 字段选择器数组
     * @returns this
     */
    select(...selectors) {
        this.selectFields = selectors.map(s => getFieldName(s));
        return this;
    }
    /**
     * 转换为 SQL 语句
     */
    toSql() {
        const fields = this.selectFields.length > 0
            ? this.selectFields.join(', ')
            : '*';
        let sql = `SELECT ${fields} FROM ${this.table.name}`;
        sql += this.buildWhereClause();
        return sql;
    }
}
export class UpdateBuilder extends Linq {
    /**
     * 更新字段
     */
    updateFields = new Map();
    /**
     * 设置需要更新的字段
     * @param field 字段 (t) => t.name
     * @param newValue 新值
     * @returns this
     */
    set(field, newValue) {
        const fieldName = getFieldName(field);
        this.updateFields.set(fieldName, newValue);
        return this;
    }
    /**
     * 转换为 SQL 语句
     */
    toSql() {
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
export class DeleteBuilder extends Linq {
    /**
     * 转换为 SQL 语句
     */
    toSql() {
        let sql = `DELETE FROM ${this.table.name}`;
        sql += this.buildWhereClause();
        return sql;
    }
}
