import { OpenAIEmbed } from "../src/impls/OpenAIEmbed";

async function testOpenAIEmbed() {
    console.log("=== Testing OpenAIEmbed ===\n");

    // 检查API Key
    if (!process.env.OPENAI_API_KEY) {
        console.warn("⚠️  OPENAI_API_KEY not found in environment variables");
        console.warn("Please set OPENAI_API_KEY to run this test");
        console.warn("Example: export OPENAI_API_KEY=sk-...\n");
        return;
    }

    // 测试1: 基本单文本嵌入
    console.log("Test 1: Single text embedding");
    const embed = new OpenAIEmbed({
        model: "text-embedding-3-small",
    });

    const text = "Hello, this is a test sentence.";
    console.log(`Input text: "${text}"`);

    const vector = await embed.embed(text);
    console.log(`Embedding dimension: ${vector.length}`);
    console.log(`First 5 values: [${vector.slice(0, 5).map(v => v.toFixed(6)).join(", ")}]`);
    console.log(`Vector magnitude: ${Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)).toFixed(6)}\n`);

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
        console.log(`  Vector ${i + 1} first 3 values: [${vectors[i].slice(0, 3).map(v => v.toFixed(6)).join(", ")}]`);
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
        const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0);
        const magA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
        const magB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
        return dotProduct / (magA * magB);
    };

    const sim12 = cosineSimilarity(vec1, vec2);
    const sim13 = cosineSimilarity(vec1, vec3);

    console.log(`Text 1: "${text1}"`);
    console.log(`Text 2: "${text2}"`);
    console.log(`Text 3: "${text3}"`);
    console.log(`Similarity(1, 2): ${sim12.toFixed(6)} (similar sentences)`);
    console.log(`Similarity(1, 3): ${sim13.toFixed(6)} (different topics)`);
    console.log();

    // 测试4: 多语言支持
    console.log("Test 4: Multilingual support");
    const multilingualTexts = [
        "Hello, how are you?",
        "你好，你好吗？",
        "Bonjour, comment allez-vous?",
        "Hola, ¿cómo estás?"
    ];

    const multilingualVectors = await embed.embeds(multilingualTexts);
    console.log(`Multilingual embeddings: ${multilingualVectors.length}`);
    console.log(`Embedding dimension: ${multilingualVectors[0].length}`);

    // 计算跨语言相似度
    const simEnCh = cosineSimilarity(multilingualVectors[0], multilingualVectors[1]);
    const simEnFr = cosineSimilarity(multilingualVectors[0], multilingualVectors[2]);
    const simEnEs = cosineSimilarity(multilingualVectors[0], multilingualVectors[3]);

    console.log(`English-Chinese similarity: ${simEnCh.toFixed(6)}`);
    console.log(`English-French similarity: ${simEnFr.toFixed(6)}`);
    console.log(`English-Spanish similarity: ${simEnEs.toFixed(6)}`);
    console.log();

    // 测试5: 使用大模型
    console.log("Test 5: Using text-embedding-3-large model");
    const embedLarge = new OpenAIEmbed({
        model: "text-embedding-3-large",
    });

    const largeVector = await embedLarge.embed("Testing larger model.");
    console.log(`Large model embedding dimension: ${largeVector.length}`);
    console.log(`First 5 values: [${largeVector.slice(0, 5).map(v => v.toFixed(6)).join(", ")}]`);
    console.log();

    // 测试6: 自定义baseURL（兼容性测试，使用默认URL）
    console.log("Test 6: Custom baseURL configuration");
    const embedCustom = new OpenAIEmbed({
        model: "text-embedding-3-small",
        baseURL: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    });

    const customVector = await embedCustom.embed("Testing custom base URL.");
    console.log(`Custom config embedding dimension: ${customVector.length}`);
    console.log(`First 3 values: [${customVector.slice(0, 3).map(v => v.toFixed(6)).join(", ")}]`);
    console.log();

    // 测试7: 长文本处理
    console.log("Test 7: Long text embedding");
    const longText = `
        This is a longer text that contains multiple sentences.
        It is designed to test how the embedding model handles longer inputs.
        The model should be able to process this text and generate a meaningful embedding vector.
        This is useful for various natural language processing tasks such as semantic search,
        document similarity, and text classification.
    `.trim();

    const longVector = await embed.embed(longText);
    console.log(`Long text (${longText.length} chars) embedding dimension: ${longVector.length}`);
    console.log(`First 3 values: [${longVector.slice(0, 3).map(v => v.toFixed(6)).join(", ")}]`);
    console.log();

    console.log("=== All tests completed ===");
}

// 运行测试
testOpenAIEmbed().catch((error) => {
    console.error("❌ Test failed:");
    console.error(error.message);
    if (error.response) {
        console.error("API Response:", error.response.status, error.response.statusText);
    }
});
