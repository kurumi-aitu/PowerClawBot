/**
 * TextEmbedding 和 ChunkSplice 使用示例
 */

import { TextEmbedding } from '../src/impls/TextEmbedding.js';
import { ChunkSplice } from '../src/impls/ChunkSplice.js';
import { PowerClawConfig } from '@xyxandwxx/common';
import path from 'path';

// 示例 1: 文档切割
async function exampleChunkSplice() {
    console.log('=== 文档切割示例 ===\n');

    const splitter = new ChunkSplice({
        chunkSize: 100,
        chunkOverlap: 20
    });

    const longText = `
这是一个很长的文档示例。人工智能（Artificial Intelligence，AI）是计算机科学的一个分支。
它试图理解智能的本质，并生产出一种新的能以与人类智能相似的方式做出反应的智能机器。

该领域的研究包括机器人、语言识别、图像识别、自然语言处理和专家系统等。
自从人工智能诞生以来，理论和技术日益成熟，应用领域也不断扩大。

可以设想，未来人工智能带来的科技产品，将会是人类智慧的"容器"。
人工智能可以对人的意识、思维的信息过程进行模拟。
`;

    const chunks = splitter.split(longText);

    console.log(`原始文本长度: ${longText.length}`);
    console.log(`切割后块数: ${chunks.length}`);
    console.log(`预估块数: ${splitter.estimateChunkCount(longText)}\n`);

    chunks.forEach((chunk, index) => {
        console.log(`块 ${index + 1} (长度: ${chunk.length}):`);
        console.log(chunk.trim());
        console.log('---');
    });
}

// 示例 2: 文本向量转换
async function exampleTextEmbedding() {
    console.log('\n=== 文本向量转换示例 ===\n');

    // 创建配置
    const config = new PowerClawConfig(undefined);
    config.knowledgeRagConfig = {
        chromaUrl: 'http://localhost:8000',
        embeddingMode: 'local',
        modelName: 'all-MiniLM-L6-v2',
        openaiApiKey: '',
        stdioConfig: {
            runAs: 'python',
            args: [],
            executePath: path.join(__dirname, '../../python/main.py'),
            PATH: 'F:\\workspace\\nodejs\\power-claw-bot\\packages\\embed\\python\\.venv\\Scripts\\python.exe'
        }
    };

    const embedding = new TextEmbedding(config);

    try {
        // 单个文本向量化
        const text = '这是一个测试文本';
        console.log(`输入文本: "${text}"`);

        const vector = await embedding.embed(text);
        console.log(`向量维度: ${vector.length}`);
        console.log(`向量前 5 个值: [${vector.slice(0, 5).join(', ')}]`);

        // 批量文本向量化
        const texts = ['你好，世界', 'Hello, World', '人工智能'];
        console.log(`\n批量处理 ${texts.length} 个文本...`);

        const vectors = await embedding.embeds(texts);
        vectors.forEach((vec, idx) => {
            console.log(`文本 "${texts[idx]}" -> 向量维度: ${vec.length}`);
        });

        // 清理资源
        embedding.destroy();
    } catch (error) {
        console.error('向量转换错误:', error);
    }
}

// 示例 3: 组合使用 - 切割后向量化
async function exampleCombined() {
    console.log('\n=== 组合使用示例 ===\n');

    const splitter = new ChunkSplice({
        chunkSize: 50,
        chunkOverlap: 10
    });

    const config = new PowerClawConfig(undefined);
    config.knowledgeRagConfig = {
        chromaUrl: 'http://localhost:8000',
        embeddingMode: 'local',
        modelName: 'all-MiniLM-L6-v2',
        openaiApiKey: '',
        stdioConfig: {
            runAs: 'python',
            args: [],
            executePath: path.join(__dirname, '../../python/main.py'),
            PATH: 'F:\\workspace\\nodejs\\power-claw-bot\\packages\\embed\\python\\.venv\\Scripts\\python.exe'
        }
    };

    const embedding = new TextEmbedding(config);

    const document = '人工智能是计算机科学的一个分支。它试图理解智能的本质，并生产出一种新的能以与人类智能相似的方式做出反应的智能机器。该领域的研究包括机器人、语言识别、图像识别、自然语言处理和专家系统等。';

    try {
        // 1. 切割文档
        const chunks = splitter.split(document);
        console.log(`文档被切割成 ${chunks.length} 个块\n`);

        // 2. 向量化每个块
        const vectors = await embedding.embeds(chunks);

        chunks.forEach((chunk, idx) => {
            console.log(`块 ${idx + 1}:`);
            console.log(`  文本: "${chunk.substring(0, 30)}..."`);
            console.log(`  向量维度: ${vectors[idx].length}`);
        });

        embedding.destroy();
    } catch (error) {
        console.error('处理错误:', error);
    }
}

// 运行示例
async function main() {
    // 运行文档切割示例
    await exampleChunkSplice();

    // 如果需要运行向量转换示例，请确保 Python 环境已配置
    // await exampleTextEmbedding();
    // await exampleCombined();
}

main().catch(console.error);
