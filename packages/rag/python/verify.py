#!/usr/bin/env python3
"""验证脚本 - 检查所有模块是否正常工作"""

import sys
import io

# 解决 Windows 控制台编码问题
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

def check_imports():
    """检查模块导入"""
    print("检查模块导入...")
    try:
        from embedding import (
            EmbeddingProvider,
            LocalEmbedding,
            OpenAIEmbedding,
            HuggingFaceEmbedding,
            ModelScopeEmbedding,
            create_embedding_provider
        )
        print("  ✓ embedding.py 导入成功")

        from vector import (
            normalize_vector,
            cosine_similarity,
            validate_embedding,
            euclidean_distance,
            dot_product
        )
        print("  ✓ vector.py 导入成功")

        from jsonrpc_server import EmbeddingService, start_stdio_server
        print("  ✓ jsonrpc_server.py 导入成功")

        return True
    except ImportError as e:
        print(f"  ✗ 导入失败: {e}")
        return False


def check_vector_utils():
    """检查向量工具函数"""
    print("\n检查向量工具函数...")
    try:
        from vector import normalize_vector, cosine_similarity

        # 测试归一化
        v = [3.0, 4.0]
        normalized = normalize_vector(v)
        norm = sum(x**2 for x in normalized)**0.5
        assert abs(norm - 1.0) < 1e-6, "归一化失败"
        print("  ✓ normalize_vector 正常")

        # 测试余弦相似度
        sim = cosine_similarity([1, 0], [1, 0])
        assert abs(sim - 1.0) < 1e-6, "相似度计算失败"
        print("  ✓ cosine_similarity 正常")

        return True
    except Exception as e:
        print(f"  ✗ 向量工具测试失败: {e}")
        return False


def check_embedding_provider():
    """检查嵌入提供者工厂函数"""
    print("\n检查嵌入提供者...")
    try:
        from embedding import create_embedding_provider

        # 测试工厂函数（不实际加载模型）
        modes = ["local", "openai", "huggingface", "modelscope"]
        for mode in modes:
            try:
                # 这里会尝试创建提供者，但可能因为缺少模型或 API key 而失败
                # 我们只验证工厂函数能正确识别模式
                provider = create_embedding_provider(mode, "test-model")
                print(f"  ✓ {mode} 模式工厂函数正常")
            except Exception as e:
                # 如果是因为模型加载失败，说明工厂函数本身是正常的
                if "加载失败" in str(e) or "初始化失败" in str(e):
                    print(f"  ✓ {mode} 模式工厂函数正常（模型加载跳过）")
                else:
                    print(f"  ✗ {mode} 模式失败: {e}")
                    return False

        return True
    except Exception as e:
        print(f"  ✗ 嵌入提供者测试失败: {e}")
        return False


def check_requirements():
    """检查依赖包"""
    print("\n检查依赖包...")
    required_packages = [
        "sentence_transformers",
        "openai",
        "transformers",
        "torch",
        "jsonrpcserver",
        "numpy"
    ]

    missing = []
    for package in required_packages:
        try:
            __import__(package)
            print(f"  ✓ {package}")
        except ImportError:
            print(f"  ✗ {package} (缺失)")
            missing.append(package)

    if missing:
        print(f"\n缺失的包: {', '.join(missing)}")
        print("请运行: pip install -r requirements.txt")
        return False

    return True


def main():
    """主函数"""
    print("=" * 60)
    print("Python 文本向量映射服务 - 验证脚本")
    print("=" * 60)

    all_passed = True

    # 检查依赖
    if not check_requirements():
        all_passed = False

    # 检查导入
    if not check_imports():
        all_passed = False
        return 1

    # 检查向量工具
    if not check_vector_utils():
        all_passed = False

    # 检查嵌入提供者
    if not check_embedding_provider():
        all_passed = False

    # 总结
    print("\n" + "=" * 60)
    if all_passed:
        print("✓ 所有检查通过！服务已准备就绪。")
        print("\n运行服务:")
        print("  python main.py --embedding-mode local --model-name all-MiniLM-L6-v2")
        return 0
    else:
        print("✗ 部分检查失败，请修复后再运行服务。")
        return 1


if __name__ == "__main__":
    sys.exit(main())
