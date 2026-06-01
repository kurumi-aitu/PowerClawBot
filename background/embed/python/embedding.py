"""
嵌入提供者模块

提供文本到向量的转换功能，支持多种嵌入模式：
- local: 使用本地 sentence-transformers 模型
- openai: 使用 OpenAI API
- huggingface: 使用 Hugging Face transformers 库
- modelscope: 使用魔搭社区 ModelScope
"""

from abc import ABC, abstractmethod
from typing import List, Optional
import logging

logger = logging.getLogger(__name__)


class EmbeddingProvider(ABC):
    """嵌入提供者抽象基类"""

    def __init__(self, model_name: str, api_key: Optional[str] = None, cache_dir: Optional[str] = None):
        """
        初始化嵌入提供者

        Args:
            model_name: 模型名称
            api_key: API 密钥（可选）
            cache_dir: 缓存目录（可选）
        """
        self.model_name = model_name
        self.api_key = api_key
        self.cache_dir = cache_dir

    @abstractmethod
    def embed(self, text: str) -> List[float]:
        """
        将文本转换为向量

        Args:
            text: 输入文本

        Returns:
            向量列表
        """
        pass

    @abstractmethod
    def get_dimension(self) -> int:
        """
        获取向量维度

        Returns:
            向量维度
        """
        pass


class LocalEmbedding(EmbeddingProvider):
    """本地 sentence-transformers 嵌入提供者"""

    def __init__(self, model_name: str, api_key: Optional[str] = None, cache_dir: Optional[str] = None):
        super().__init__(model_name, api_key, cache_dir)
        try:
            from sentence_transformers import SentenceTransformer
            logger.info(f"加载本地模型: {model_name}")
            # 如果提供了 cache_dir，则使用它作为模型缓存目录
            if cache_dir:
                logger.info(f"使用缓存目录: {cache_dir}")
                self.model = SentenceTransformer(model_name, cache_folder=cache_dir)
            else:
                self.model = SentenceTransformer(model_name)
            logger.info("本地模型加载成功")
        except Exception as e:
            logger.error(f"本地模型加载失败: {str(e)}")
            raise

    def embed(self, text: str) -> List[float]:
        """使用 sentence-transformers 生成向量"""
        try:
            embedding = self.model.encode(text).tolist()
            logger.debug(f"本地模型生成向量成功，维度: {len(embedding)}")
            return embedding
        except Exception as e:
            logger.error(f"本地模型生成向量失败: {str(e)}")
            raise

    def get_dimension(self) -> int:
        """获取模型向量维度"""
        return self.model.get_sentence_embedding_dimension()


class OpenAIEmbedding(EmbeddingProvider):
    """OpenAI API 嵌入提供者"""

    def __init__(self, model_name: str, api_key: Optional[str] = None, cache_dir: Optional[str] = None):
        super().__init__(model_name, api_key, cache_dir)
        try:
            from openai import OpenAI
            if not api_key:
                logger.warning("未提供 OpenAI API 密钥，可能会使用环境变量")
            self.client = OpenAI(api_key=api_key) if api_key else OpenAI()
            # 使用默认的 text-embedding-ada-002 模型
            self.embedding_model = model_name or "text-embedding-ada-002"
            logger.info(f"OpenAI 嵌入服务初始化成功，模型: {self.embedding_model}")
        except Exception as e:
            logger.error(f"OpenAI 嵌入服务初始化失败: {str(e)}")
            raise

    def embed(self, text: str) -> List[float]:
        """使用 OpenAI API 生成向量"""
        try:
            response = self.client.embeddings.create(
                input=text,
                model=self.embedding_model
            )
            embedding = response.data[0].embedding
            logger.debug(f"OpenAI 生成向量成功，维度: {len(embedding)}")
            return embedding
        except Exception as e:
            logger.error(f"OpenAI 生成向量失败: {str(e)}")
            raise

    def get_dimension(self) -> int:
        """OpenAI text-embedding-ada-002 向量维度为 1536"""
        if "ada-002" in self.embedding_model:
            return 1536
        elif "text-embedding-3-small" in self.embedding_model:
            return 1536
        elif "text-embedding-3-large" in self.embedding_model:
            return 3072
        else:
            return 1536  # 默认维度


class HuggingFaceEmbedding(EmbeddingProvider):
    """Hugging Face transformers 嵌入提供者"""

    def __init__(self, model_name: str, api_key: Optional[str] = None, cache_dir: Optional[str] = None):
        super().__init__(model_name, api_key, cache_dir)
        try:
            import os
            from transformers import AutoModel, AutoTokenizer
            import torch

            logger.info(f"加载 Hugging Face 模型: {model_name}")
            # 如果提供了 cache_dir，则使用它作为模型缓存目录
            if cache_dir:
                logger.info(f"使用缓存目录: {cache_dir}")
                # 设置 Hugging Face 相关环境变量，确保所有临时文件都在 cache_dir 下
                hf_cache_dir = os.path.join(cache_dir, 'huggingface')
                os.makedirs(hf_cache_dir, exist_ok=True)
                os.environ['TRANSFORMERS_CACHE'] = hf_cache_dir
                os.environ['HF_HOME'] = hf_cache_dir
                os.environ['HF_HUB_CACHE'] = os.path.join(hf_cache_dir, 'hub')
                self.tokenizer = AutoTokenizer.from_pretrained(model_name, cache_dir=hf_cache_dir)
                self.model = AutoModel.from_pretrained(model_name, cache_dir=hf_cache_dir)
            else:
                self.tokenizer = AutoTokenizer.from_pretrained(model_name)
                self.model = AutoModel.from_pretrained(model_name)
            self.torch = torch

            # 获取模型配置以确定向量维度
            self.dimension = self.model.config.hidden_size
            logger.info(f"Hugging Face 模型加载成功，向量维度: {self.dimension}")
        except Exception as e:
            logger.error(f"Hugging Face 模型加载失败: {str(e)}")
            raise

    def embed(self, text: str) -> List[float]:
        """使用 Hugging Face transformers 生成向量"""
        try:
            # 编码文本
            inputs = self.tokenizer(
                text,
                return_tensors='pt',
                padding=True,
                truncation=True,
                max_length=512
            )

            # 生成向量
            with self.torch.no_grad():
                outputs = self.model(**inputs)
                # 使用 [CLS] token 的嵌入（第一个 token）
                if hasattr(outputs, 'last_hidden_state'):
                    embedding = outputs.last_hidden_state[:, 0, :].squeeze().tolist()
                else:
                    embedding = outputs[0][:, 0, :].squeeze().tolist()

            logger.debug(f"Hugging Face 生成向量成功，维度: {len(embedding)}")
            return embedding
        except Exception as e:
            logger.error(f"Hugging Face 生成向量失败: {str(e)}")
            raise

    def get_dimension(self) -> int:
        """获取模型向量维度"""
        return self.dimension


class ModelScopeEmbedding(EmbeddingProvider):
    """魔搭社区 ModelScope 嵌入提供者"""

    def __init__(self, model_name: str, api_key: Optional[str] = None, cache_dir: Optional[str] = None):
        super().__init__(model_name, api_key, cache_dir)
        try:
            import sys
            import os
            from modelscope import AutoModel, AutoTokenizer
            import torch

            logger.info(f"加载 ModelScope 模型: {model_name}")

            # 如果提供了 cache_dir，则设置 ModelScope 缓存目录环境变量
            if cache_dir:
                modelscope_cache_dir = os.path.join(cache_dir, 'modelscope')
                os.makedirs(modelscope_cache_dir, exist_ok=True)
                os.environ['MODELSCOPE_CACHE'] = modelscope_cache_dir
                logger.info(f"使用缓存目录: {modelscope_cache_dir}")

            # 重定向 stdout 到 stderr，防止 ModelScope 的下载信息污染 JSON-RPC 通信
            original_stdout = sys.stdout
            sys.stdout = sys.stderr

            try:
                # 如果提供了 cache_dir，则使用它作为模型缓存目录
                if cache_dir:
                    self.tokenizer = AutoTokenizer.from_pretrained(model_name, cache_dir=modelscope_cache_dir)
                    self.model = AutoModel.from_pretrained(model_name, cache_dir=modelscope_cache_dir)
                else:
                    self.tokenizer = AutoTokenizer.from_pretrained(model_name)
                    self.model = AutoModel.from_pretrained(model_name)
            finally:
                # 恢复 stdout
                sys.stdout = original_stdout

            self.torch = torch

            # 获取模型配置以确定向量维度
            self.dimension = self.model.config.hidden_size
            logger.info(f"ModelScope 模型加载成功，向量维度: {self.dimension}")
        except Exception as e:
            logger.error(f"ModelScope 模型加载失败: {str(e)}")
            raise

    def embed(self, text: str) -> List[float]:
        """使用 ModelScope 生成向量"""
        try:
            # 确保文本是有效的字符串
            if not isinstance(text, str):
                text = str(text)

            # 编码文本
            inputs = self.tokenizer(
                [text],  # 传入列表格式
                return_tensors='pt',
                padding=True,
                truncation=True,
                max_length=512
            )

            # 生成向量
            with self.torch.no_grad():
                outputs = self.model(**inputs)
                # 使用 [CLS] token 的嵌入（第一个 token）
                if hasattr(outputs, 'last_hidden_state'):
                    embedding = outputs.last_hidden_state[:, 0, :].squeeze().tolist()
                else:
                    embedding = outputs[0][:, 0, :].squeeze().tolist()

            logger.debug(f"ModelScope 生成向量成功，维度: {len(embedding)}")
            return embedding
        except Exception as e:
            logger.error(f"ModelScope 生成向量失败: {str(e)}")
            raise

    def get_dimension(self) -> int:
        """获取模型向量维度"""
        return self.dimension


def create_embedding_provider(
    mode: str,
    model_name: str,
    api_key: Optional[str] = None,
    cache_dir: Optional[str] = None
) -> EmbeddingProvider:
    """
    工厂函数：根据模式创建对应的嵌入提供者

    Args:
        mode: 嵌入模式 (local, openai, huggingface, modelscope)
        model_name: 模型名称
        api_key: API 密钥（可选）
        cache_dir: 缓存目录（可选）

    Returns:
        嵌入提供者实例

    Raises:
        ValueError: 不支持的嵌入模式
    """
    mode = mode.lower()

    if mode == "local":
        return LocalEmbedding(model_name, api_key, cache_dir)
    elif mode == "openai":
        return OpenAIEmbedding(model_name, api_key, cache_dir)
    elif mode in ["huggingface", "hangface"]:  # 兼容旧的拼写
        return HuggingFaceEmbedding(model_name, api_key, cache_dir)
    elif mode == "modelscope":
        return ModelScopeEmbedding(model_name, api_key, cache_dir)
    else:
        raise ValueError(
            f"不支持的嵌入模式: {mode}. "
            f"支持的模式: local, openai, huggingface, modelscope"
        )
