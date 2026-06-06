.PHONY: help install dev test clean format lint run

help: ## 显示帮助信息
	@echo "可用命令:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

install: ## 安装依赖
	uv sync

dev: ## 安装开发依赖
	uv sync --all-extras

test: ## 运行测试
	uv run pytest

clean: ## 清理缓存和临时文件
	rm -rf __pycache__ .pytest_cache .cache *.log
	find . -type f -name "*.pyc" -delete
	find . -type d -name "__pycache__" -delete

format: ## 格式化代码
	uv run black .
	uv run ruff check --fix .

lint: ## 检查代码质量
	uv run ruff check .
	uv run black --check .

run: ## 运行服务（本地模式）
	uv run python main.py --embedding-mode local --model-name all-MiniLM-L6-v2

run-openai: ## 运行服务（OpenAI 模式）
	@if [ -z "$(OPENAI_API_KEY)" ]; then \
		echo "Error: OPENAI_API_KEY 环境变量未设置"; \
		exit 1; \
	fi
	uv run python main.py --embedding-mode openai --api-key $(OPENAI_API_KEY)

lock: ## 更新锁文件
	uv lock

update: ## 更新所有依赖到最新版本
	uv lock --upgrade

venv: ## 创建虚拟环境
	uv venv

check: ## 检查项目配置
	uv tree
