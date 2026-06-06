package tables

import (
	"fmt"
	"strings"
)

// CompareOp 比较操作符
type CompareOp string

const (
	CompareOpEqual            CompareOp = "="
	CompareOpNotEqual         CompareOp = "!="
	CompareOpLessThan         CompareOp = "<"
	CompareOpGreaterThan      CompareOp = ">"
	CompareOpLessThanOrEqual  CompareOp = "<="
	CompareOpGreaterThanOrEqual CompareOp = ">="
	CompareOpLike             CompareOp = "LIKE"
	CompareOpNotLike          CompareOp = "NOT LIKE"
	CompareOpIn               CompareOp = "IN"
	CompareOpNotIn            CompareOp = "NOT IN"
)

// Condition 查询条件
type Condition struct {
	Type  string // "AND" | "OR"
	Field string
	Op    CompareOp
	Value interface{}
}

// Linq 数据通用基类
type Linq struct {
	// 表
	Table Entity
	// where 条件
	Conditions []Condition
}

// NewLinq 创建 Linq 实例
func NewLinq(table Entity) Linq {
	return Linq{
		Table: table,
	}
}

// And 添加 AND 查询条件
func (l *Linq) And(field string, op CompareOp, value interface{}) *Linq {
	l.Conditions = append(l.Conditions, Condition{
		Type:  "AND",
		Field: field,
		Op:    op,
		Value: value,
	})
	return l
}

// Or 添加 OR 查询条件
func (l *Linq) Or(field string, op CompareOp, value interface{}) *Linq {
	l.Conditions = append(l.Conditions, Condition{
		Type:  "OR",
		Field: field,
		Op:    op,
		Value: value,
	})
	return l
}

// BuildWhereClause 构建 WHERE 子句
func (l *Linq) BuildWhereClause() string {
	if len(l.Conditions) == 0 {
		return ""
	}

	whereClauses := make([]string, len(l.Conditions))
	for i, cond := range l.Conditions {
		valueStr := formatValue(cond.Value, cond.Op)
		clause := fmt.Sprintf("%s %s %s", cond.Field, cond.Op, valueStr)

		if i == 0 {
			whereClauses[i] = clause
		} else {
			whereClauses[i] = fmt.Sprintf("%s %s", cond.Type, clause)
		}
	}

	return fmt.Sprintf(" WHERE %s", strings.Join(whereClauses, " "))
}

// formatValue 格式化值
func formatValue(value interface{}, op CompareOp) string {
	if op == CompareOpIn || op == CompareOpNotIn {
		if arr, ok := value.([]interface{}); ok {
			values := make([]string, len(arr))
			for i, v := range arr {
				values[i] = escapeValue(v)
			}
			return fmt.Sprintf("(%s)", strings.Join(values, ", "))
		}
	}
	return escapeValue(value)
}

// escapeValue 转义值
func escapeValue(value interface{}) string {
	if value == nil {
		return "NULL"
	}
	switch v := value.(type) {
	case string:
		return fmt.Sprintf("'%s'", strings.ReplaceAll(v, "'", "''"))
	case bool:
		if v {
			return "1"
		}
		return "0"
	default:
		return fmt.Sprintf("%v", v)
	}
}

// QueryBuilder 查询构建器
type QueryBuilder struct {
	Linq
	// 选择的字段
	SelectFields []string
}

// NewQueryBuilder 创建查询构建器
func NewQueryBuilder(table Entity) QueryBuilder {
	return QueryBuilder{
		Linq: NewLinq(table),
	}
}

// Select 选择字段
func (qb *QueryBuilder) Select(fields ...string) *QueryBuilder {
	qb.SelectFields = fields
	return qb
}

// ToSql 转换为 SQL 语句
func (qb *QueryBuilder) ToSql() string {
	fields := "*"
	if len(qb.SelectFields) > 0 {
		fields = strings.Join(qb.SelectFields, ", ")
	}

	sql := fmt.Sprintf("SELECT %s FROM %s", fields, qb.Table.Name)
	sql += qb.BuildWhereClause()

	return sql
}

// UpdateBuilder 更新构建器
type UpdateBuilder struct {
	Linq
	// 更新字段
	UpdateFields map[string]interface{}
}

// NewUpdateBuilder 创建更新构建器
func NewUpdateBuilder(table Entity) UpdateBuilder {
	return UpdateBuilder{
		Linq:         NewLinq(table),
		UpdateFields: make(map[string]interface{}),
	}
}

// Set 设置需要更新的字段
func (ub *UpdateBuilder) Set(field string, newValue interface{}) *UpdateBuilder {
	ub.UpdateFields[field] = newValue
	return ub
}

// ToSql 转换为 SQL 语句
func (ub *UpdateBuilder) ToSql() string {
	if len(ub.UpdateFields) == 0 {
		panic("没有指定要更新的字段")
	}

	setClauses := make([]string, 0, len(ub.UpdateFields))
	for field, value := range ub.UpdateFields {
		setClauses = append(setClauses, fmt.Sprintf("%s = %s", field, escapeValue(value)))
	}

	sql := fmt.Sprintf("UPDATE %s SET %s", ub.Table.Name, strings.Join(setClauses, ", "))
	sql += ub.BuildWhereClause()

	return sql
}

// DeleteBuilder 删除构建器
type DeleteBuilder struct {
	Linq
}

// NewDeleteBuilder 创建删除构建器
func NewDeleteBuilder(table Entity) DeleteBuilder {
	return DeleteBuilder{
		Linq: NewLinq(table),
	}
}

// ToSql 转换为 SQL 语句
func (db *DeleteBuilder) ToSql() string {
	sql := fmt.Sprintf("DELETE FROM %s", db.Table.Name)
	sql += db.BuildWhereClause()

	return sql
}
