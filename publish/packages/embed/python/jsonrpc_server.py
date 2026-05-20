"""
JSON-RPC 服务模块

提供基于 stdio 的 JSON-RPC 服务，用于文本向量映射
"""

import sys
import json
import logging
from typing import Optional
from jsonrpcserver import Success, Error, method, serve, Result
from oslash.either import Right, Left
from embedding import EmbeddingProvider
from vector import validate_embedding

logger = logging.getLogger(__name__)


class EmbeddingService:
    """嵌入服务类，封装嵌入提供者"""

    def __init__(self, provider: EmbeddingProvider):
        """
        初始化嵌入服务

        Args:
            provider: 嵌入提供者实例
        """
        self.provider = provider
        logger.info("嵌入服务初始化成功")

    def embed_text(self, text: str) -> Result:
        """
        文本嵌入 JSON-RPC 方法

        Args:
            text: 输入文本

        Returns:
            JSON-RPC Result 对象
        """
        try:
            if not text:
                return Error(
                    code=-32602,
                    message="文本不能为空"
                )

            logger.info(f"处理嵌入请求: {text[:50]}...")
            embedding = self.provider.embed(text)

            # 验证向量格式
            try:
                embedding = validate_embedding(embedding)
            except (ValueError, TypeError) as e:
                logger.error(f"向量验证失败: {str(e)}")
                return Error(
                    code=-32603,
                    message=f"向量格式错误: {str(e)}"
                )

            logger.info(f"嵌入生成成功，维度: {len(embedding)}")
            return Success({"embedding": embedding})

        except Exception as e:
            logger.error(f"嵌入生成失败: {str(e)}", exc_info=True)
            return Error(
                code=-32603,
                message=f"内部错误: {str(e)}"
            )


# 全局服务实例
_service: Optional[EmbeddingService] = None


@method
def embed(text: str) -> Result:
    """
    JSON-RPC 方法：embed

    将文本转换为向量

    Args:
        text: 输入文本

    Returns:
        {"embedding": [float, ...]}
    """
    global _service
    if _service is None:
        return Error(
            code=-32603,
            message="服务未初始化"
        )
    return _service.embed_text(text)


def start_stdio_server(provider: EmbeddingProvider):
    """
    启动基于 stdio 的 JSON-RPC 服务器

    Args:
        provider: 嵌入提供者实例
    """
    global _service

    # 初始化服务
    _service = EmbeddingService(provider)

    logger.info("JSON-RPC 服务器启动，等待请求...")
    logger.info("服务模式: stdio")
    logger.info(f"提供者: {provider.__class__.__name__}")
    logger.info(f"模型: {provider.model_name}")

    # 主循环：读取 stdin，处理请求，输出到 stdout
    # 确保 stdin 使用 UTF-8 编码
    sys.stdin.reconfigure(encoding='utf-8')
    sys.stdout.reconfigure(encoding='utf-8')

    while True:
        try:
            # 从 stdin 读取一行
            line = sys.stdin.readline()

            # EOF 检测
            if not line:
                logger.info("检测到 EOF，服务退出")
                break

            line = line.strip()
            if not line:
                continue

            logger.debug(f"收到请求: {line[:100]}...")

            # 解析 JSON-RPC 请求
            try:
                request = json.loads(line)
            except json.JSONDecodeError as e:
                logger.error(f"JSON 解析失败: {str(e)}")
                error_response = {
                    "jsonrpc": "2.0",
                    "error": {
                        "code": -32700,
                        "message": f"JSON 解析错误: {str(e)}"
                    },
                    "id": None
                }
                output = json.dumps(error_response)
                print(output, flush=True)
                continue

            # 处理请求
            try:
                # 验证请求格式
                if not isinstance(request, dict):
                    raise ValueError("请求必须是 JSON 对象")

                if "method" not in request:
                    raise ValueError("请求缺少 'method' 字段")

                if "params" not in request:
                    raise ValueError("请求缺少 'params' 字段")

                request_id = request.get("id")
                method_name = request["method"]
                params = request["params"]

                # 调用方法
                if method_name == "embed":
                    text = params.get("text", "")
                    result = embed(text)

                    # 构造响应
                    # Success 返回 Right (Either 的成功类型)
                    # Error 返回 Left (Either 的错误类型)
                    if isinstance(result, Right):
                        # Success 对象，_value 包含 SuccessResult
                        success_result = result._value
                        response = {
                            "jsonrpc": "2.0",
                            "result": success_result.result,
                            "id": request_id
                        }
                    elif isinstance(result, Left):
                        # Error 对象，_error 包含 ErrorResult
                        error_result = result._error
                        response = {
                            "jsonrpc": "2.0",
                            "error": {
                                "code": error_result.code,
                                "message": error_result.message
                            },
                            "id": request_id
                        }
                    else:
                        response = {
                            "jsonrpc": "2.0",
                            "error": {
                                "code": -32603,
                                "message": "内部错误：未知的结果类型"
                            },
                            "id": request_id
                        }
                else:
                    # 方法不存在
                    response = {
                        "jsonrpc": "2.0",
                        "error": {
                            "code": -32601,
                            "message": f"方法不存在: {method_name}"
                        },
                        "id": request_id
                    }

                # 输出响应
                output = json.dumps(response)
                logger.debug(f"返回响应: {output[:100]}...")
                print(output, flush=True)

            except Exception as e:
                logger.error(f"请求处理失败: {str(e)}", exc_info=True)
                error_response = {
                    "jsonrpc": "2.0",
                    "error": {
                        "code": -32603,
                        "message": f"内部错误: {str(e)}"
                    },
                    "id": request.get("id") if isinstance(request, dict) else None
                }
                output = json.dumps(error_response)
                print(output, flush=True)

        except KeyboardInterrupt:
            logger.info("收到中断信号，服务退出")
            break
        except Exception as e:
            logger.error(f"未处理的异常: {str(e)}", exc_info=True)
            # 继续处理下一个请求
            continue

    logger.info("JSON-RPC 服务器已关闭")
