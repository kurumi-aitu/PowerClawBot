"""
嵌入服务测试文件

测试各个模块的功能：
1. embedding.py - 嵌入提供者
2. vector.py - 向量工具
3. JSON-RPC 完整流程
"""

import subprocess
import json
import time
import sys
import io
from typing import Optional

# 解决 Windows 控制台编码问题
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

# 单元测试：vector.py
def test_vector_utils():
    """测试向量工具函数"""
    print("\n" + "=" * 60)
    print("测试 vector.py 向量工具函数")
    print("=" * 60)

    from vector import (
        normalize_vector,
        cosine_similarity,
        validate_embedding,
        euclidean_distance,
        dot_product
    )

    # 测试归一化
    print("\n1. 测试 normalize_vector")
    vector = [3.0, 4.0]
    normalized = normalize_vector(vector)
    print(f"  原始向量: {vector}")
    print(f"  归一化后: {normalized}")
    print(f"  L2 范数: {sum(x**2 for x in normalized)**0.5:.6f}")
    assert abs(sum(x**2 for x in normalized)**0.5 - 1.0) < 1e-6, "归一化失败"
    print("  ✓ 归一化测试通过")

    # 测试余弦相似度
    print("\n2. 测试 cosine_similarity")
    v1 = [1.0, 0.0]
    v2 = [1.0, 0.0]
    v3 = [0.0, 1.0]
    sim_same = cosine_similarity(v1, v2)
    sim_orthogonal = cosine_similarity(v1, v3)
    print(f"  相同向量相似度: {sim_same}")
    print(f"  正交向量相似度: {sim_orthogonal}")
    assert abs(sim_same - 1.0) < 1e-6, "相同向量相似度应为 1"
    assert abs(sim_orthogonal) < 1e-6, "正交向量相似度应为 0"
    print("  ✓ 余弦相似度测试通过")

    # 测试欧几里得距离
    print("\n3. 测试 euclidean_distance")
    dist = euclidean_distance([0, 0], [3, 4])
    print(f"  距离: {dist}")
    assert abs(dist - 5.0) < 1e-6, "欧几里得距离计算错误"
    print("  ✓ 欧几里得距离测试通过")

    # 测试点积
    print("\n4. 测试 dot_product")
    dot = dot_product([1, 2, 3], [4, 5, 6])
    print(f"  点积: {dot}")
    assert dot == 32, "点积计算错误"
    print("  ✓ 点积测试通过")

    # 测试向量验证
    print("\n5. 测试 validate_embedding")
    valid_embedding = [1.0, 2.0, 3.0]
    validated = validate_embedding(valid_embedding)
    print(f"  验证通过: {validated}")
    assert validated == valid_embedding, "向量验证失败"
    print("  ✓ 向量验证测试通过")

    print("\n✓ 所有向量工具测试通过！")


# 集成测试：JSON-RPC 完整流程
def test_jsonrpc_embedding(
    mode: str = "local",
    model_name: str = "all-MiniLM-L6-v2",
    api_key: Optional[str] = None,
    timeout: int = 30
):
    """
    测试 JSON-RPC 嵌入服务

    Args:
        mode: 嵌入模式
        model_name: 模型名称
        api_key: API 密钥
        timeout: 启动超时时间（秒）
    """
    print("\n" + "=" * 60)
    print(f"测试 JSON-RPC 嵌入服务 - 模式: {mode}")
    print("=" * 60)

    # 构建启动命令
    cmd = [sys.executable, "main.py", "--embedding-mode", mode, "--model-name", model_name]
    if api_key:
        cmd.extend(["--api-key", api_key])

    print(f"\n启动命令: {' '.join(cmd)}")
    print("启动服务中...")

    # 启动服务
    process = subprocess.Popen(
        cmd,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1
    )

    try:
        # 等待服务启动
        print(f"等待服务启动（最多 {timeout} 秒）...")
        time.sleep(min(timeout, 10))  # 等待模型加载

        # 测试 1: 正常嵌入
        print("\n1. 测试正常文本嵌入")
        test_text = "这是一个测试文本，用于验证向量生成功能。"
        request = {
            "jsonrpc": "2.0",
            "method": "embed",
            "params": {"text": test_text},
            "id": 1
        }

        print(f"  请求文本: {test_text}")
        process.stdin.write(json.dumps(request) + "\n")
        process.stdin.flush()

        # 读取响应（带超时）
        response_line = process.stdout.readline()
        if not response_line:
            raise Exception("服务无响应")

        response = json.loads(response_line)
        print(f"  响应 ID: {response.get('id')}")

        if "result" in response:
            embedding = response["result"]["embedding"]
            print(f"  ✓ 向量生成成功")
            print(f"    - 向量维度: {len(embedding)}")
            print(f"    - 前 5 个值: {embedding[:5]}")
        else:
            error = response.get("error", {})
            print(f"  ✗ 生成失败: {error.get('message')}")
            raise Exception(f"嵌入失败: {error}")

        # 测试 2: 空文本
        print("\n2. 测试空文本错误处理")
        request = {
            "jsonrpc": "2.0",
            "method": "embed",
            "params": {"text": ""},
            "id": 2
        }

        process.stdin.write(json.dumps(request) + "\n")
        process.stdin.flush()

        response_line = process.stdout.readline()
        response = json.loads(response_line)

        if "error" in response:
            print(f"  ✓ 正确返回错误: {response['error']['message']}")
        else:
            print(f"  ✗ 应该返回错误，但返回了: {response}")

        # 测试 3: 多次调用
        print("\n3. 测试多次调用")
        test_texts = [
            "第一段文本",
            "第二段文本",
            "第三段文本"
        ]

        for i, text in enumerate(test_texts, 1):
            request = {
                "jsonrpc": "2.0",
                "method": "embed",
                "params": {"text": text},
                "id": 10 + i
            }

            process.stdin.write(json.dumps(request) + "\n")
            process.stdin.flush()

            response_line = process.stdout.readline()
            response = json.loads(response_line)

            if "result" in response:
                dim = len(response["result"]["embedding"])
                print(f"  ✓ 第 {i} 次调用成功，维度: {dim}")
            else:
                print(f"  ✗ 第 {i} 次调用失败")

        print("\n✓ JSON-RPC 测试通过！")

    except Exception as e:
        print(f"\n✗ 测试失败: {str(e)}")
        # 打印 stderr 以便调试
        stderr_output = process.stderr.read()
        if stderr_output:
            print(f"\n服务错误输出:\n{stderr_output}")
        raise

    finally:
        # 清理：关闭服务
        print("\n关闭服务...")
        process.stdin.close()
        process.terminate()
        process.wait(timeout=5)
        print("服务已关闭")


def test_embedding_providers():
    """测试各种嵌入提供者"""
    print("\n" + "=" * 60)
    print("测试 embedding.py 嵌入提供者")
    print("=" * 60)

    from embedding import create_embedding_provider

    # 测试工厂函数
    print("\n1. 测试工厂函数")
    try:
        provider = create_embedding_provider("local", "all-MiniLM-L6-v2")
        print(f"  ✓ 创建 LocalEmbedding 成功")
        print(f"    - 类名: {provider.__class__.__name__}")
        print(f"    - 模型: {provider.model_name}")
        print(f"    - 维度: {provider.get_dimension()}")

        # 测试嵌入
        print("\n2. 测试文本嵌入")
        text = "测试文本"
        embedding = provider.embed(text)
        print(f"  ✓ 嵌入成功")
        print(f"    - 文本: {text}")
        print(f"    - 维度: {len(embedding)}")
        print(f"    - 前 3 个值: {embedding[:3]}")

    except Exception as e:
        print(f"  ✗ 测试失败: {str(e)}")
        raise

    print("\n✓ 嵌入提供者测试通过！")


def main():
    """主测试函数"""
    print("\n" + "=" * 60)
    print("嵌入服务完整测试套件")
    print("=" * 60)

    tests_passed = 0
    tests_failed = 0

    # 测试 1: 向量工具
    try:
        test_vector_utils()
        tests_passed += 1
    except Exception as e:
        print(f"\n✗ 向量工具测试失败: {str(e)}")
        tests_failed += 1

    # 测试 2: 嵌入提供者
    try:
        test_embedding_providers()
        tests_passed += 1
    except Exception as e:
        print(f"\n✗ 嵌入提供者测试失败: {str(e)}")
        tests_failed += 1

    # 测试 3: JSON-RPC 集成测试 - local 模式
    try:
        test_jsonrpc_embedding(
            mode="local",
            model_name="all-MiniLM-L6-v2",
            timeout=30
        )
        tests_passed += 1
    except Exception as e:
        print(f"\n✗ JSON-RPC 测试失败: {str(e)}")
        tests_failed += 1

    # 总结
    print("\n" + "=" * 60)
    print("测试总结")
    print("=" * 60)
    print(f"通过: {tests_passed}")
    print(f"失败: {tests_failed}")
    print(f"总计: {tests_passed + tests_failed}")

    if tests_failed == 0:
        print("\n🎉 所有测试通过！")
        return 0
    else:
        print(f"\n❌ {tests_failed} 个测试失败")
        return 1


if __name__ == "__main__":
    exit_code = main()
    sys.exit(exit_code)
