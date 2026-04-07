import { TextEmbedding } from './../src/impls/TextEmbedding.js';

const config = {
    rootDir: 'F:\\workspace\\nodejs\\power-claw-bot\\packages\\embed\\python',
    knowledgeRagConfig: {
        embeddingMode: 'modelscope',
        modelName: 'damo/nlp_corom_sentence-embedding_chinese-base',
        executePath: 'F:\\workspace\\nodejs\\power-claw-bot\\packages\\embed\\python\\main.py'
    }
};

/**
 * 测试套件：TextEmbedding 文本向量转换功能
 */
(async () => {
    console.log('========================================');
    console.log('TextEmbedding 测试开始');
    console.log('========================================\n');
    // @ts-ignore
    const embedding = new TextEmbedding(config);
    let testsPassed = 0;
    let testsFailed = 0;

    try {
        // 测试 1: 单个文本向量转换
        console.log('测试 1: 单个文本向量转换');
        console.log('输入: "你好，世界"');
        const singleResult = await embedding.embed('你好，世界');
        console.log(`✓ 输出向量维度: ${singleResult.length}`);
        console.log(`✓ 向量前5个值: [${singleResult.slice(0, 5).join(', ')}]`);

        if (Array.isArray(singleResult) && singleResult.length > 0) {
            console.log('✓ 测试 1 通过\n');
            testsPassed++;
        } else {
            console.log('✗ 测试 1 失败: 返回结果不是有效的向量\n');
            testsFailed++;
        }

        // 测试 2: 批量文本向量转换
        console.log('测试 2: 批量文本向量转换');
        const texts = ['你好', '世界', '测试'];
        console.log(`输入: ${JSON.stringify(texts)}`);
        const batchResult = await embedding.embeds(texts);
        console.log(`✓ 输出向量数量: ${batchResult.length}`);
        console.log(`✓ 第一个向量维度: ${batchResult[0].length}`);

        if (batchResult.length === texts.length && batchResult.every(v => Array.isArray(v) && v.length > 0)) {
            console.log('✓ 测试 2 通过\n');
            testsPassed++;
        } else {
            console.log('✗ 测试 2 失败: 批量转换结果不正确\n');
            testsFailed++;
        }

        // 测试 3: 空字符串处理
        console.log('测试 3: 空字符串处理');
        console.log('输入: ""');
        const emptyResult = await embedding.embed('');
        console.log(`✓ 输出向量维度: ${emptyResult.length}`);

        if (Array.isArray(emptyResult)) {
            console.log('✓ 测试 3 通过\n');
            testsPassed++;
        } else {
            console.log('✗ 测试 3 失败: 空字符串处理异常\n');
            testsFailed++;
        }

        // 测试 4: 长文本处理
        console.log('测试 4: 长文本处理');
        const longText = '这是一段很长的文本。'.repeat(50);
        console.log(`输入: 长度为 ${longText.length} 的文本`);
        const longResult = await embedding.embed(longText);
        console.log(`✓ 输出向量维度: ${longResult.length}`);

        if (Array.isArray(longResult) && longResult.length > 0) {
            console.log('✓ 测试 4 通过\n');
            testsPassed++;
        } else {
            console.log('✗ 测试 4 失败: 长文本处理异常\n');
            testsFailed++;
        }

        // 测试 5: 相似文本的向量相似度
        console.log('测试 5: 相似文本的向量相似度');
        const text1 = '今天天气真好';
        const text2 = '今天天气很好';
        const text3 = '计算机编程语言';

        const vec1 = await embedding.embed(text1);
        const vec2 = await embedding.embed(text2);
        const vec3 = await embedding.embed(text3);

        // 计算余弦相似度
        const cosineSimilarity = (a: number[], b: number[]) => {
            const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0);
            const magnitudeA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
            const magnitudeB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
            return dotProduct / (magnitudeA * magnitudeB);
        };

        const sim12 = cosineSimilarity(vec1, vec2);
        const sim13 = cosineSimilarity(vec1, vec3);

        console.log(`✓ "${text1}" 与 "${text2}" 相似度: ${sim12.toFixed(4)}`);
        console.log(`✓ "${text1}" 与 "${text3}" 相似度: ${sim13.toFixed(4)}`);

        if (sim12 > sim13) {
            console.log('✓ 测试 5 通过: 相似文本的向量更接近\n');
            testsPassed++;
        } else {
            console.log('✗ 测试 5 失败: 相似度计算不符合预期\n');
            testsFailed++;
        }

        // 测试 6: 特殊字符处理
        console.log('测试 6: 特殊字符处理');
        const specialText = '!@#$%^&*()_+-={}[]|\\:";\'<>?,./';
        console.log(`输入: "${specialText}"`);
        const specialResult = await embedding.embed(specialText);
        console.log(`✓ 输出向量维度: ${specialResult.length}`);

        if (Array.isArray(specialResult) && specialResult.length > 0) {
            console.log('✓ 测试 6 通过\n');
            testsPassed++;
        } else {
            console.log('✗ 测试 6 失败: 特殊字符处理异常\n');
            testsFailed++;
        }

        // 测试 7: 混合语言处理
        console.log('测试 7: 混合语言处理');
        const mixedText = 'Hello 你好 World 世界 123';
        console.log(`输入: "${mixedText}"`);
        const mixedResult = await embedding.embed(mixedText);
        console.log(`✓ 输出向量维度: ${mixedResult.length}`);

        if (Array.isArray(mixedResult) && mixedResult.length > 0) {
            console.log('✓ 测试 7 通过\n');
            testsPassed++;
        } else {
            console.log('✗ 测试 7 失败: 混合语言处理异常\n');
            testsFailed++;
        }

    } catch (error) {
        console.error('✗ 测试执行出错:', error);
        testsFailed++;
    } finally {
        // 清理资源
        embedding.destroy();

        console.log('\n========================================');
        console.log('测试结果汇总');
        console.log('========================================');
        console.log(`通过: ${testsPassed} 个`);
        console.log(`失败: ${testsFailed} 个`);
        console.log(`总计: ${testsPassed + testsFailed} 个`);
        console.log(`成功率: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(2)}%`);
        console.log('========================================\n');

        process.exit(testsFailed > 0 ? 1 : 0);
    }
})();