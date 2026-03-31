import { HuggingFaceEmbed } from "./HuggingFaceEmbed";

async function main() {
    // 创建嵌入器实例
    const embedder = new HuggingFaceEmbed({
        // 可选：指定模型，默认使用 Xenova/all-MiniLM-L6-v2
        // model: "Xenova/all-MiniLM-L6-v2",

        // 可选：是否使用量化模型（更小更快），默认为 true
        // quantized: true,

        // 可选：自定义缓存目录
        // cacheDir: "./models",
    });

    console.log("正在初始化模型（首次运行会下载模型）...\n");

    // 单个文本嵌入
    const text1 = "Hello, how are you?";
    const embedding1 = await embedder.embed(text1);
    console.log(`文本: "${text1}"`);
    console.log(`嵌入维度: ${embedding1.length}`);
    console.log(`前5个值: [${embedding1.slice(0, 5).join(", ")}]\n`);

    // 批量文本嵌入
    const texts = [
        "The weather is nice today",
        "今天天气真好",
        "Machine learning is fascinating",
    ];
    const embeddings = await embedder.embeds(texts);
    console.log("批量嵌入结果:");
    embeddings.forEach((emb, idx) => {
        console.log(`  文本 ${idx + 1}: 维度=${emb.length}, 前3个值=[${emb.slice(0, 3).join(", ")}]`);
    });

    // 计算相似度示例
    const similarity = cosineSimilarity(embeddings[0], embeddings[1]);
    console.log(`\n"${texts[0]}" 和 "${texts[1]}" 的余弦相似度: ${similarity.toFixed(4)}`);

    // 清理资源
    await embedder.dispose();
}

/**
 * 计算余弦相似度
 */
function cosineSimilarity(vec1: number[], vec2: number[]): number {
    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    for (let i = 0; i < vec1.length; i++) {
        dotProduct += vec1[i] * vec2[i];
        norm1 += vec1[i] * vec1[i];
        norm2 += vec2[i] * vec2[i];
    }

    return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
}

// 运行示例
main().catch(console.error);
