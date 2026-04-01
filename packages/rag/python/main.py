#!/usr/bin/env python3
"""
文本向量映射服务主程序

提供基于 JSON-RPC 的 stdio 接口，将文本转换为向量
"""

import argparse
import logging
import sys
from pathlib import Path
from typing import NoReturn

from embedding import create_embedding_provider
from jsonrpc_server import start_stdio_server


def setup_logging(log_file: str = "embedding_service.log", level: str = "INFO") -> None:
    """
    配置日志系统

    Args:
        log_file: 日志文件路径
        level: 日志级别 (DEBUG, INFO, WARNING, ERROR, CRITICAL)
    """
    log_level = getattr(logging, level.upper(), logging.INFO)

    # 配置日志格式
    log_format = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
    date_format = "%Y-%m-%d %H:%M:%S"

    # 同时输出到文件和 stderr（不影响 stdout 的 JSON-RPC 通信）
    logging.basicConfig(
        level=log_level,
        format=log_format,
        datefmt=date_format,
        handlers=[
            logging.FileHandler(log_file, encoding="utf-8"),
            logging.StreamHandler(sys.stderr)
        ]
    )


def parse_arguments() -> argparse.Namespace:
    """
    解析命令行参数

    Returns:
        解析后的参数对象
    """
    parser = argparse.ArgumentParser(
        description="文本向量映射服务 - 基于 JSON-RPC 的 stdio 接口",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  # 使用本地模型
  python main.py --embedding-mode local --model-name all-MiniLM-L6-v2

  # 使用 OpenAI API
  python main.py --embedding-mode openai --api-key YOUR_API_KEY

  # 使用 Hugging Face 模型
  python main.py --embedding-mode huggingface --model-name bert-base-chinese

  # 使用魔搭社区模型
  python main.py --embedding-mode modelscope --model-name damo/nlp_corom_sentence-embedding_chinese-base

  # 指定根目录（所有缓存和日志文件都存放在此）
  python main.py --embedding-mode local --root-dir /path/to/cache
        """
    )

    parser.add_argument(
        "--embedding-mode",
        type=str,
        choices=["local", "openai", "huggingface", "hangface", "modelscope"],
        default="local",
        help="嵌入模式: local（本地模型）, openai（OpenAI API）, "
             "huggingface（Hugging Face）, modelscope（魔搭社区）"
    )

    parser.add_argument(
        "--model-name",
        type=str,
        default="all-MiniLM-L6-v2",
        help="模型名称。默认: all-MiniLM-L6-v2"
    )

    parser.add_argument(
        "--api-key",
        type=str,
        default="",
        help="API 密钥（用于 OpenAI 等需要认证的服务）"
    )

    parser.add_argument(
        "--log-level",
        type=str,
        choices=["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"],
        default="INFO",
        help="日志级别。默认: INFO"
    )

    parser.add_argument(
        "--log-file",
        type=str,
        default="embedding_service.log",
        help="日志文件路径。默认: embedding_service.log"
    )

    parser.add_argument(
        "--root-dir",
        type=str,
        default="",
        help="根目录，所有下载内容和生成的文件都存放在此目录。默认: main.py 所在目录的 .cache 子目录"
    )

    return parser.parse_args()


def main() -> NoReturn:
    """主函数"""
    # 解析参数
    args = parse_arguments()

    # 处理 root_dir
    if args.root_dir:
        root_dir = Path(args.root_dir)
    else:
        # 默认使用 main.py 所在目录的 .cache 子目录
        root_dir = Path(__file__).parent / ".cache"

    # 确保 root_dir 存在
    root_dir.mkdir(parents=True, exist_ok=True)

    # 处理日志文件路径（相对于 root_dir）
    log_file = root_dir / args.log_file

    # 配置日志
    setup_logging(str(log_file), args.log_level)
    logger = logging.getLogger(__name__)

    try:
        logger.info("=" * 60)
        logger.info("文本向量映射服务启动")
        logger.info("=" * 60)
        logger.info(f"根目录: {root_dir.absolute()}")
        logger.info(f"嵌入模式: {args.embedding_mode}")
        logger.info(f"模型名称: {args.model_name}")
        logger.info(f"API 密钥: {'已设置' if args.api_key else '未设置'}")
        logger.info(f"日志级别: {args.log_level}")

        # 创建嵌入提供者
        provider = create_embedding_provider(
            mode=args.embedding_mode,
            model_name=args.model_name,
            api_key=args.api_key if args.api_key else None,
            cache_dir=str(root_dir)
        )

        logger.info(f"嵌入提供者创建成功: {provider.__class__.__name__}")
        logger.info(f"向量维度: {provider.get_dimension()}")

        # 启动 JSON-RPC 服务器
        start_stdio_server(provider)

    except KeyboardInterrupt:
        logger.info("收到中断信号，服务正常退出")
        sys.exit(0)
    except Exception as e:
        logger.critical(f"服务启动失败: {str(e)}", exc_info=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
