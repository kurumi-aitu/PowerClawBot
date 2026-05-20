"""
向量工具模块

提供向量操作的工具函数，包括：
- 向量归一化
- 余弦相似度计算
- 向量验证
"""

from typing import List, Union
import math


def normalize_vector(vector: List[float]) -> List[float]:
    """
    L2 归一化向量

    Args:
        vector: 输入向量

    Returns:
        归一化后的向量

    Raises:
        ValueError: 向量为空或全为零
    """
    if not vector:
        raise ValueError("向量不能为空")

    # 计算 L2 范数
    norm = math.sqrt(sum(x * x for x in vector))

    if norm == 0:
        raise ValueError("向量的 L2 范数为零，无法归一化")

    # 归一化
    return [x / norm for x in vector]


def cosine_similarity(v1: List[float], v2: List[float]) -> float:
    """
    计算两个向量的余弦相似度

    余弦相似度 = (v1 · v2) / (||v1|| * ||v2||)
    返回值范围: [-1, 1]，值越大表示越相似

    Args:
        v1: 向量1
        v2: 向量2

    Returns:
        余弦相似度

    Raises:
        ValueError: 向量维度不匹配或向量为空
    """
    if not v1 or not v2:
        raise ValueError("向量不能为空")

    if len(v1) != len(v2):
        raise ValueError(
            f"向量维度不匹配: v1={len(v1)}, v2={len(v2)}"
        )

    # 计算点积
    dot_product = sum(a * b for a, b in zip(v1, v2))

    # 计算 L2 范数
    norm_v1 = math.sqrt(sum(x * x for x in v1))
    norm_v2 = math.sqrt(sum(x * x for x in v2))

    # 避免除零
    if norm_v1 == 0 or norm_v2 == 0:
        raise ValueError("向量的 L2 范数为零，无法计算余弦相似度")

    # 计算余弦相似度
    return dot_product / (norm_v1 * norm_v2)


def validate_embedding(embedding: Union[List[float], List[List[float]]]) -> List[float]:
    """
    验证和规范化嵌入向量格式

    支持以下输入格式：
    - List[float]: 单个向量
    - List[List[float]]: 向量列表（返回第一个）

    Args:
        embedding: 输入嵌入向量

    Returns:
        规范化后的向量（一维列表）

    Raises:
        ValueError: 向量格式无效
        TypeError: 向量类型错误
    """
    if not isinstance(embedding, list):
        raise TypeError(f"嵌入向量必须是列表类型，当前类型: {type(embedding)}")

    if not embedding:
        raise ValueError("嵌入向量不能为空")

    # 检查是否为嵌套列表
    if isinstance(embedding[0], list):
        # 多维向量，取第一个
        if not embedding[0]:
            raise ValueError("嵌入向量的第一个元素为空列表")
        embedding = embedding[0]

    # 验证所有元素都是数字
    for i, value in enumerate(embedding):
        if not isinstance(value, (int, float)):
            raise TypeError(
                f"嵌入向量的第 {i} 个元素类型错误: "
                f"期望 int 或 float，实际 {type(value)}"
            )

    return embedding


def euclidean_distance(v1: List[float], v2: List[float]) -> float:
    """
    计算两个向量的欧几里得距离

    距离 = sqrt(sum((v1[i] - v2[i])^2))
    返回值范围: [0, +∞)，值越小表示越相似

    Args:
        v1: 向量1
        v2: 向量2

    Returns:
        欧几里得距离

    Raises:
        ValueError: 向量维度不匹配或向量为空
    """
    if not v1 or not v2:
        raise ValueError("向量不能为空")

    if len(v1) != len(v2):
        raise ValueError(
            f"向量维度不匹配: v1={len(v1)}, v2={len(v2)}"
        )

    # 计算欧几里得距离
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(v1, v2)))


def dot_product(v1: List[float], v2: List[float]) -> float:
    """
    计算两个向量的点积

    点积 = sum(v1[i] * v2[i])

    Args:
        v1: 向量1
        v2: 向量2

    Returns:
        点积

    Raises:
        ValueError: 向量维度不匹配或向量为空
    """
    if not v1 or not v2:
        raise ValueError("向量不能为空")

    if len(v1) != len(v2):
        raise ValueError(
            f"向量维度不匹配: v1={len(v1)}, v2={len(v2)}"
        )

    return sum(a * b for a, b in zip(v1, v2))
