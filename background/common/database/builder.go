package database

import (
	"fmt"

	sq "github.com/Masterminds/squirrel"
)

// Builder SQL 构建器，封装 Squirrel 提供统一的构建接口
type Builder struct {
	dialect IDialect
}

// NewBuilder 创建 Builder
func NewBuilder(dialect IDialect) *Builder {
	return &Builder{dialect: dialect}
}

// PlaceholderFormat 获取 Squirrel 占位符格式
func (b *Builder) PlaceholderFormat() sq.PlaceholderFormat {
	if b.dialect.PlaceholderStyle() == DollarStyle {
		return sq.Dollar
	}
	return sq.Question
}

// Select 创建 SELECT 查询构建器
func (b *Builder) Select(columns ...string) sq.SelectBuilder {
	return sq.Select(columns...).PlaceholderFormat(b.PlaceholderFormat())
}

// Insert 创建 INSERT 构建器
func (b *Builder) Insert(into string) sq.InsertBuilder {
	return sq.Insert(into).PlaceholderFormat(b.PlaceholderFormat())
}

// Update 创建 UPDATE 构建器
func (b *Builder) Update(table string) sq.UpdateBuilder {
	return sq.Update(table).PlaceholderFormat(b.PlaceholderFormat())
}

// Delete 创建 DELETE 构建器
func (b *Builder) Delete(from string) sq.DeleteBuilder {
	return sq.Delete(from).PlaceholderFormat(b.PlaceholderFormat())
}

// Eq 创建等于条件
func (b *Builder) Eq(args map[string]interface{}) sq.Eq {
	return sq.Eq(args)
}

// Neq 创建不等于条件
func (b *Builder) Neq(args map[string]interface{}) sq.NotEq {
	return sq.NotEq(args)
}

// Gt 创建大于条件
func (b *Builder) Gt(args map[string]interface{}) sq.Gt {
	return sq.Gt(args)
}

// Gte 创建大于等于条件
func (b *Builder) Gte(args map[string]interface{}) sq.GtOrEq {
	return sq.GtOrEq(args)
}

// Lt 创建小于条件
func (b *Builder) Lt(args map[string]interface{}) sq.Lt {
	return sq.Lt(args)
}

// Lte 创建小于等于条件
func (b *Builder) Lte(args map[string]interface{}) sq.LtOrEq {
	return sq.LtOrEq(args)
}

// Like 创建 LIKE 条件
func (b *Builder) Like(args map[string]interface{}) sq.Like {
	return sq.Like(args)
}

// NotLike 创建 NOT LIKE 条件
func (b *Builder) NotLike(args map[string]interface{}) sq.NotLike {
	return sq.NotLike(args)
}

// In 创建 IN 条件
func (b *Builder) In(col string, values ...interface{}) sq.Eq {
	return sq.Eq{col: values}
}

// NotIn 创建 NOT IN 条件
func (b *Builder) NotIn(col string, values ...interface{}) sq.NotEq {
	return sq.NotEq{col: values}
}

// IsNull 创建 IS NULL 条件
func (b *Builder) IsNull(col string) sq.Eq {
	return sq.Eq{col: nil}
}

// IsNotNull 创建 IS NOT NULL 条件
func (b *Builder) IsNotNull(col string) sq.NotEq {
	return sq.NotEq{col: nil}
}

// And 创建 AND 条件组
func (b *Builder) And(preds ...sq.Sqlizer) sq.And {
	return sq.And(preds)
}

// Or 创建 OR 条件组
func (b *Builder) Or(preds ...sq.Sqlizer) sq.Or {
	return sq.Or(preds)
}

// SelectBuilder SELECT 查询构建器（带方言引号）
type SelectBuilder struct {
	builder sq.SelectBuilder
	dialect IDialect
}

// NewSelectBuilder 创建 SELECT 构建器
func (b *Builder) NewSelectBuilder(columns ...string) *SelectBuilder {
	return &SelectBuilder{
		builder: sq.Select(columns...).PlaceholderFormat(b.PlaceholderFormat()),
		dialect: b.dialect,
	}
}

// From 设置 FROM 表（自动加引号）
func (sb *SelectBuilder) From(from string) *SelectBuilder {
	sb.builder = sb.builder.From(sb.dialect.Quote(from))
	return sb
}

// Join 设置 JOIN
func (sb *SelectBuilder) Join(join string) *SelectBuilder {
	sb.builder = sb.builder.Join(join)
	return sb
}

// LeftJoin 设置 LEFT JOIN
func (sb *SelectBuilder) LeftJoin(join string) *SelectBuilder {
	sb.builder = sb.builder.LeftJoin(join)
	return sb
}

// Where 设置 WHERE 条件
func (sb *SelectBuilder) Where(pred sq.Sqlizer) *SelectBuilder {
	sb.builder = sb.builder.Where(pred)
	return sb
}

// GroupBy 设置 GROUP BY
func (sb *SelectBuilder) GroupBy(groupBy ...string) *SelectBuilder {
	sb.builder = sb.builder.GroupBy(groupBy...)
	return sb
}

// OrderBy 设置 ORDER BY
func (sb *SelectBuilder) OrderBy(orderBy ...string) *SelectBuilder {
	sb.builder = sb.builder.OrderBy(orderBy...)
	return sb
}

// Limit 设置 LIMIT
func (sb *SelectBuilder) Limit(limit uint64) *SelectBuilder {
	sb.builder = sb.builder.Limit(limit)
	return sb
}

// Offset 设置 OFFSET
func (sb *SelectBuilder) Offset(offset uint64) *SelectBuilder {
	sb.builder = sb.builder.Offset(offset)
	return sb
}

// Distinct 设置 DISTINCT
func (sb *SelectBuilder) Distinct() *SelectBuilder {
	sb.builder = sb.builder.Distinct()
	return sb
}

// Columns 添加列
func (sb *SelectBuilder) Columns(columns ...string) *SelectBuilder {
	sb.builder = sb.builder.Columns(columns...)
	return sb
}

// ToSql 生成 SQL 和参数
func (sb *SelectBuilder) ToSql() (string, []interface{}, error) {
	return sb.builder.ToSql()
}

// String 返回 SQL 字符串（调试用）
func (sb *SelectBuilder) String() string {
	query, args, err := sb.ToSql()
	if err != nil {
		return "ERROR: " + err.Error()
	}
	return fmt.Sprintf("SQL: %s\nArgs: %v", query, args)
}
