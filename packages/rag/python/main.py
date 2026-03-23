import argparse
import json
import sys
import logging
from jsonrpcserver import dispatch, methods

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    filename='embedding_service.log'
)
logger = logging.getLogger(__name__)

# 全局变量存储模型和模式
embedding_mode = "local"
model_name = "all-MiniLM-L6-v2"
api_key = ""
model = None

# 解析命令行参数
def parse_args():
    parser = argparse.ArgumentParser(description="文本向量映射服务")
    parser.add_argument("--embedding-mode", type=str, choices=["local", "openai", "hangface", "modelscope"], default="local",
                        help="嵌入模式: local, openai, hangface, modelscope")
    parser.add_argument("--model-name", type=str, default="all-MiniLM-L6-v2",
                        help="模型名称，如 all-MiniLM-L6-v2")
    parser.add_argument("--api-key", type=str, default="",
                        help="API 密钥，用于 OpenAI、Hugging Face 等需要认证的服务")
    return parser.parse_args()

# 加载模型
def load_model(mode, name, key):
    global model
    try:
        if mode == "local":
            from sentence_transformers import SentenceTransformer
            logger.info(f"加载本地模型: {name}")
            model = SentenceTransformer(name)
            logger.info("本地模型加载成功")
        elif mode == "openai":
            import openai
            if key:
                openai.api_key = key
                logger.info("OpenAI API 密钥设置成功")
            else:
                logger.warning("未提供 OpenAI API 密钥，可能会失败")
            model = "openai"
            logger.info("OpenAI 模式初始化成功")
        elif mode == "hangface":
            # Hugging Face 本地模型集成
            from transformers import AutoModel, AutoTokenizer
            logger.info(f"加载 Hugging Face 本地模型: {name}")
            model = {
                'tokenizer': AutoTokenizer.from_pretrained(name),
                'model': AutoModel.from_pretrained(name)
            }
            logger.info("Hugging Face 本地模型加载成功")
        elif mode == 'modelscope':
            # ModelScope 本地模型集成
            from modelscope import AutoModel, AutoTokenizer
            logger.info(f"加载 ModelScope 本地模型: {name}")
            model = {
                'tokenizer': AutoTokenizer.from_pretrained(name),
                'model': AutoModel.from_pretrained(name)
            }
            logger.info("ModelScope 本地模型加载成功")
    except Exception as e:
        logger.error(f"模型加载失败: {str(e)}")
        raise

# 生成向量
def generate_embedding(text):
    global model, embedding_mode, api_key
    try:
        logger.info(f"生成向量: {text[:50]}...")
        if embedding_mode == "local":
            embedding = model.encode(text).tolist()
            logger.info(f"本地模型生成向量成功，长度: {len(embedding)}")
            return embedding
        elif embedding_mode == "openai":
            import openai
            if api_key:
                openai.api_key = api_key
            response = openai.Embedding.create(
                input=text,
                model="text-embedding-ada-002"
            )
            embedding = response["data"][0]["embedding"]
            logger.info(f"OpenAI 生成向量成功，长度: {len(embedding)}")
            return embedding
        elif embedding_mode == "hangface":
            # Hugging Face 本地模型实现
            import torch
            tokenizer = model['tokenizer']
            model_obj = model['model']
            
            # 编码文本
            inputs = tokenizer(text, return_tensors='pt', padding=True, truncation=True)
            
            # 生成向量
            with torch.no_grad():
                outputs = model_obj(**inputs)
                # 使用 CLS  token 的嵌入
                if hasattr(outputs, 'last_hidden_state'):
                    embedding = outputs.last_hidden_state[:, 0, :].squeeze().tolist()
                else:
                    # 对于某些模型，可能需要不同的处理方式
                    embedding = outputs[0][:, 0, :].squeeze().tolist()
            
            logger.info(f"Hugging Face 本地模型生成向量成功，长度: {len(embedding)}")
            return embedding
        elif embedding_mode == "modelscope":
            # ModelScope 本地模型实现
            import torch
            tokenizer = model['tokenizer']
            model_obj = model['model']
            
            # 编码文本
            inputs = tokenizer(text, return_tensors='pt', padding=True, truncation=True)
            
            # 生成向量
            with torch.no_grad():
                outputs = model_obj(**inputs)
                # 使用 CLS token 的嵌入
                if hasattr(outputs, 'last_hidden_state'):
                    embedding = outputs.last_hidden_state[:, 0, :].squeeze().tolist()
                else:
                    # 对于某些模型，可能需要不同的处理方式
                    embedding = outputs[0][:, 0, :].squeeze().tolist()
            
            logger.info(f"ModelScope 本地模型生成向量成功，长度: {len(embedding)}")
            return embedding
        else:
            raise ValueError(f"不支持的嵌入模式: {embedding_mode}")
    except Exception as e:
        logger.error(f"生成向量失败: {str(e)}")
        raise

# JSON-RPC 方法
@methods.add
async def embed(params):
    try:
        text = params.get("text", "")
        if not text:
            raise ValueError("文本不能为空")
        embedding = generate_embedding(text)
        return {"embedding": embedding}
    except Exception as e:
        logger.error(f"处理嵌入请求失败: {str(e)}")
        raise

# 主函数
def main():
    global embedding_mode, model_name, api_key
    try:
        args = parse_args()
        embedding_mode = args.embedding_mode
        model_name = args.model_name
        api_key = args.api_key
        
        logger.info(f"启动服务，模式: {embedding_mode}，模型: {model_name}")
        
        # 加载模型
        load_model(embedding_mode, model_name, api_key)
        
        logger.info("服务启动成功，等待请求...")
        
        # 启动 JSON-RPC 服务器（stdio 接口）
        while True:
            try:
                request = sys.stdin.readline()
                if not request:
                    break
                logger.info(f"收到请求: {request[:100]}...")
                response = dispatch(request, methods=methods)
                if response:
                    logger.info(f"返回响应: {response[:100]}...")
                    print(response)
                    sys.stdout.flush()
            except Exception as e:
                error_msg = str(e)
                logger.error(f"处理请求失败: {error_msg}")
                error_response = json.dumps({"jsonrpc": "2.0", "error": {"code": -32603, "message": error_msg}, "id": None})
                print(error_response)
                sys.stdout.flush()
    except Exception as e:
        logger.critical(f"服务启动失败: {str(e)}")
        sys.exit(1)

if __name__ == "__main__":
    main()
