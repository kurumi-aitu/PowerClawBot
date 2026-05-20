#!/usr/bin/env python3
"""快速测试脚本 - 验证基本功能"""

import sys
import subprocess
import json
import time
from pathlib import Path

def test_jsonrpc():
    """测试 JSON-RPC 服务"""
    print("=" * 60)
    print("文本向量映射服务测试")
    print("=" * 60)

    # 配置测试参数
    embedding_mode = "modelscope"
    model_name = "damo/nlp_corom_sentence-embedding_chinese-base"
    test_text = "你好世界，这是一个中文测试！"

    print(f"\n测试配置:")
    print(f"  嵌入模式: {embedding_mode}")
    print(f"  模型名称: {model_name}")
    print(f"  测试文本: {test_text}")

    # 使用临时测试目录
    test_root_dir = Path(__file__).parent / ".cache"
    print(f"  缓存目录: {test_root_dir}")

    print("\n启动服务...")

    process = subprocess.Popen(
        [
            sys.executable, "main.py",
            "--embedding-mode", embedding_mode,
            "--model-name", model_name,
            "--root-dir", str(test_root_dir),
            "--log-level", "INFO"
        ],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )

    try:
        # ModelScope 模型首次下载可能需要更长时间
        wait_time = 30
        print(f"等待服务加载模型（约{wait_time}秒，首次运行需要下载模型）...")
        print("提示: 可以查看 .test_cache/embedding_service.log 了解加载进度")
        time.sleep(wait_time)

        # 发送请求
        print("\n" + "=" * 60)
        print("发送测试请求...")
        print("=" * 60)
        request = {
            "jsonrpc": "2.0",
            "method": "embed",
            "params": {"text": test_text},
            "id": 1
        }

        send_message = json.dumps(request)
        print(f"发送消息: {send_message.replace('\\n', ' ')}")
        
        process.stdin.write(send_message + "\n")
        process.stdin.flush()

        # 读取响应（跳过非 JSON 行）
        print("等待响应...")
        response = None
        max_attempts = 20  # 最多尝试读取 20 行

        for attempt in range(max_attempts):
            response_line = process.stdout.readline()
            if not response_line:
                break

            response_line = response_line.strip()
            if not response_line:
                continue

            # 尝试解析 JSON
            try:
                response = json.loads(response_line)
                print("\n收到响应:")
                print(json.dumps(response, indent=2, ensure_ascii=False))
                break
            except json.JSONDecodeError:
                # 这不是 JSON，可能是模型下载进度信息，跳过
                print(f"  [跳过非JSON行] {response_line[:80]}...")
                continue

        if response:

            if "result" in response:
                embedding = response["result"]["embedding"]
                print("\n" + "=" * 60)
                print("✓ 测试成功!")
                print("=" * 60)
                print(f"向量维度: {len(embedding)}")
                print(f"前 5 个值: {embedding[:5]}")
                print(f"后 5 个值: {embedding[-5:]}")

                # 计算一些统计信息
                avg_val = sum(embedding) / len(embedding)
                print(f"\n向量统计:")
                print(f"  平均值: {avg_val:.6f}")
                print(f"  最小值: {min(embedding):.6f}")
                print(f"  最大值: {max(embedding):.6f}")
                return True
            else:
                print("\n" + "=" * 60)
                print("✗ 测试失败")
                print("=" * 60)
                print(f"错误: {response.get('error')}")
                return False
        else:
            print("\n" + "=" * 60)
            print("✗ 没有收到响应")
            print("=" * 60)
            # 打印错误输出
            stderr = process.stderr.read()
            if stderr:
                print(f"\nStderr 输出:")
                print("-" * 60)
                print(stderr)
                print("-" * 60)
            return False

    finally:
        print("\n" + "=" * 60)
        print("关闭服务...")
        print("=" * 60)
        try:
            process.stdin.close()
            process.terminate()
            process.wait(timeout=5)
        except Exception as e:
            print(f"关闭进程时出错: {e}")

        print(f"\n提示:")
        print(f"  • 缓存目录: {test_root_dir.absolute()}")
        print(f"  • 日志文件: {test_root_dir.absolute() / 'embedding_service.log'}")
        print(f"  • 要清理测试数据，可以删除整个目录")
        print(f"  • 查看日志: tail -f {test_root_dir / 'embedding_service.log'}")

if __name__ == "__main__":
    print("\n文本向量映射服务 - ModelScope 模型测试\n")
    try:
        success = test_jsonrpc()
        if success:
            print("\n" + "=" * 60)
            print("✓ 所有测试通过!")
            print("=" * 60)
        else:
            print("\n" + "=" * 60)
            print("✗ 测试失败，请检查日志文件")
            print("=" * 60)
        sys.exit(0 if success else 1)
    except KeyboardInterrupt:
        print("\n\n测试被用户中断")
        sys.exit(1)
    except Exception as e:
        print(f"\n\n测试过程中发生异常: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
