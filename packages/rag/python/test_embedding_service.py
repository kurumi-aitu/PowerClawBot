import subprocess
import json
import time

# 测试本地模型的向量生成
def test_local_model():
    print("测试本地模型...")
    # 启动服务
    process = subprocess.Popen(
        ["python", "main.py", "--embedding-mode", "local", "--model-name", "all-MiniLM-L6-v2"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )
    
    # 等待服务启动
    time.sleep(5)
    
    # 发送测试请求
    test_text = "这是一个测试文本"
    request = json.dumps({
        "jsonrpc": "2.0",
        "method": "embed",
        "params": {"text": test_text},
        "id": 1
    })
    
    process.stdin.write(request + "\n")
    process.stdin.flush()
    
    # 读取响应
    response = process.stdout.readline()
    print(f"响应: {response}")
    
    # 解析响应
    try:
        response_json = json.loads(response)
        if "result" in response_json:
            embedding = response_json["result"]["embedding"]
            print(f"生成的向量长度: {len(embedding)}")
            print("本地模型测试通过!")
        else:
            print(f"测试失败: {response_json.get('error', {})}")
    except json.JSONDecodeError:
        print("响应解析失败")
    
    # 关闭服务
    process.stdin.close()
    process.terminate()

# 测试错误处理
def test_error_handling():
    print("\n测试错误处理...")
    # 启动服务
    process = subprocess.Popen(
        ["python", "main.py", "--embedding-mode", "local", "--model-name", "all-MiniLM-L6-v2"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )
    
    # 等待服务启动
    time.sleep(5)
    
    # 发送空文本请求
    request = json.dumps({
        "jsonrpc": "2.0",
        "method": "embed",
        "params": {"text": ""},
        "id": 2
    })
    
    process.stdin.write(request + "\n")
    process.stdin.flush()
    
    # 读取响应
    response = process.stdout.readline()
    print(f"响应: {response}")
    
    # 解析响应
    try:
        response_json = json.loads(response)
        if "error" in response_json:
            print(f"错误处理测试通过: {response_json['error']['message']}")
        else:
            print("测试失败: 应该返回错误")
    except json.JSONDecodeError:
        print("响应解析失败")
    
    # 关闭服务
    process.stdin.close()
    process.terminate()

if __name__ == "__main__":
    test_local_model()
    test_error_handling()
