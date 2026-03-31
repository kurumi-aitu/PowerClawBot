import { HuggingFaceEmbed } from "../src/impls/HuggingFaceEmbed";

async function testHuggingFaceEmbed() {
    console.log("=== Testing HuggingFaceEmbed ===\n");

    // 测试1: 基本单文本嵌入
    console.log("Test 1: Single text embedding");
    const embed = new HuggingFaceEmbed({
        model: "Xenova/all-MiniLM-L6-v2",
        quantized: true,
    });

    const text = "Hello, this is a test sentence.";
    console.log(`Input text: "${text}"`);

    const vector = await embed.embed(text);
    console.log(`Embedding dimension: ${vector.length}`);
    console.log(`First 5 values: [${vector.slice(0, 5).map(v => v.toFixed(4)).join(", ")}]`);
    console.log(`Vector magnitude: ${Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)).toFixed(4)}\n`);

    // 测试2: 批量文本嵌入
    console.log("Test 2: Batch text embeddings");
    const texts = [
        "This is the first sentence.",
        "Here is another sentence.",
        "And one more for testing."
    ];
    console.log(`Input texts: ${texts.length} sentences`);

    const vectors = await embed.embeds(texts);
    console.log(`Number of embeddings: ${vectors.length}`);
    console.log(`Each embedding dimension: ${vectors[0].length}`);
    for (let i = 0; i < vectors.length; i++) {
        console.log(`  Vector ${i + 1} first 3 values: [${vectors[i].slice(0, 3).map(v => v.toFixed(4)).join(", ")}]`);
    }
    console.log();

    // 测试3: 相似度计算
    console.log("Test 3: Similarity calculation");
    const text1 = "The cat sits on the mat.";
    const text2 = "A cat is sitting on a mat.";
    const text3 = "The weather is sunny today.";

    const vec1 = await embed.embed(text1);
    const vec2 = await embed.embed(text2);
    const vec3 = await embed.embed(text3);

    const cosineSimilarity = (a: number[], b: number[]) => {
        const dot = a.reduce((sum, val, i) => sum + val * b[i], 0);
        return dot; // 向量已归一化，直接点积即为余弦相似度
    };

    const sim12 = cosineSimilarity(vec1, vec2);
    const sim13 = cosineSimilarity(vec1, vec3);

    console.log(`Text 1: "${text1}"`);
    console.log(`Text 2: "${text2}"`);
    console.log(`Text 3: "${text3}"`);
    console.log(`Similarity(1, 2): ${sim12.toFixed(4)} (similar sentences)`);
    console.log(`Similarity(1, 3): ${sim13.toFixed(4)} (different topics)`);
    console.log();

    // 测试4: 资源释放
    console.log("Test 4: Resource disposal");
    await embed.dispose();
    console.log("Resources disposed successfully\n");

    // 测试5: 使用非量化模型
    console.log("Test 5: Non-quantized model");
    const embedFp32 = new HuggingFaceEmbed({
        model: "Xenova/all-MiniLM-L6-v2",
        quantized: false,
    });

    const vectorFp32 = await embedFp32.embed("Testing non-quantized model.");
    console.log(`Non-quantized embedding dimension: ${vectorFp32.length}`);
    console.log(`First 5 values: [${vectorFp32.slice(0, 5).map(v => v.toFixed(4)).join(", ")}]`);
    await embedFp32.dispose();
    console.log();

    console.log("=== All tests completed ===");
}

// 运行测试
testHuggingFaceEmbed().catch(console.error);
