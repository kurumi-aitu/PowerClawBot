#!/usr/bin/env python3
"""快速测试脚本 - 验证基本功能"""

import sys
import subprocess
import json
import time

def test_jsonrpc():
    """测试 JSON-RPC 服务"""
    print("启动服务...")

    process = subprocess.Popen(
        [sys.executable, "main.py", "--embedding-mode", "local", "--model-name", "all-MiniLM-L6-v2"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )

    try:
        # 等待服务启动
        print("等待服务加载模型（约10秒）...")
        time.sleep(10)

        # 发送请求
        print("\n发送测试请求...")
        request = {
            "jsonrpc": "2.0",
            "method": "embed",
            "params": {"text": "Hello, world!"},
            "id": 1
        }

        process.stdin.write(json.dumps(request) + "\n")
        process.stdin.flush()

        # 读取响应
        print("等待响应...")
        response_line = process.stdout.readline()

        if response_line:
            response = json.loads(response_line)
            print("\n收到响应:")
            print(json.dumps(response, indent=2, ensure_ascii=False))

            if "result" in response:
                embedding = response["result"]["embedding"]
                print(f"\n成功! 向量维度: {len(embedding)}")
                print(f"前5个值: {embedding[:5]}")
                return True
            else:
                print(f"\n错误: {response.get('error')}")
                return False
        else:
            print("\n没有收到响应")
            # 打印错误输出
            stderr = process.stderr.read()
            if stderr:
                print(f"\n错误输出:\n{stderr}")
            return False

    finally:
        print("\n关闭服务...")
        process.stdin.close()
        process.terminate()
        process.wait(timeout=5)

if __name__ == "__main__":
    success = test_jsonrpc()
    sys.exit(0 if success else 1)
