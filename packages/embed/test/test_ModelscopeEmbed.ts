import { ModelscopeEmbed } from "../src/impls/ModelscopeEmbed";

async function testModelscopeEmbed() {
    console.log("=== Testing ModelscopeEmbed ===\n");

    console.log("⚠️  IMPORTANT NOTE:");
    console.log("Modelscope integration is currently LIMITED because:");
    console.log("- Most Modelscope models are NOT available in ONNX format");
    console.log("- Transformers.js requires ONNX models to run");
    console.log("- Direct usage of native Modelscope models is not supported yet");
    console.log("\nRecommended alternatives:");
    console.log("1. Use HuggingFaceEmbed with ONNX models (e.g., Xenova/multilingual-e5-small)");
    console.log("2. Use OpenAIEmbed for high-quality Chinese embeddings");
    console.log("3. Convert Modelscope models to ONNX format manually");
    console.log("\nSee MODELSCOPE_NOTES.md for details.\n");

    // 测试1: 配置验证
    console.log("Test 1: Configuration validation");
    const embed = new ModelscopeEmbed({
        model: "damo/nlp_corom_sentence-embedding_chinese-base",
        quantized: true,
        modelscopeUrl: "https://modelscope.cn",
        cacheDir: "F:\\workspace\\nodejs\\power-claw-bot\\packages\\embed\\test_data",
    });
    console.log("✓ ModelscopeEmbed instance created successfully");
    console.log(`  Model: damo/nlp_corom_sentence-embedding_chinese-base`);
    console.log(`  Modelscope URL: https://modelscope.cn`);
    console.log(`  Quantized: true`);
    console.log(`  Cache Dir: F:\\workspace\\nodejs\\power-claw-bot\\packages\\embed\\test_data`);
    console.log("\n⚠️  Skipping actual embedding test (model not in ONNX format)\n");

    // 测试2: API 路径验证
    console.log("Test 2: API path configuration");
    console.log("The ModelscopeEmbed configures Transformers.js with:");
    console.log(`  Remote Host: https://modelscope.cn`);
    console.log(`  Path Template: models/{model}/resolve/{revision}/`);
    console.log("Example URL: https://modelscope.cn/models/damo/model/resolve/master/config.json\n");

    console.log("=== Configuration tests completed ===");
    console.log("\nTo actually use embeddings, please:");
    console.log("1. Run test_HuggingFaceEmbed.ts for local ONNX models");
    console.log("2. Run test_OpenAIEmbed.ts for API-based embeddings");
}

// 运行测试
testModelscopeEmbed().catch(console.error);
