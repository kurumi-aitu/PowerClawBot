import { OpenAI } from "openai";

async function testOpenAIStream() {
    console.log('='.repeat(80));
    console.log('OpenAI 流式调用测试');
    console.log('='.repeat(80));

    const apiKey = 'sk-p1v5LI6GnbfKCZYV6cj0XIRw0M0iUX6pIqiLYa1d1DUkYzmZ';
    const baseURL = 'https://api.moonshot.cn/v1';
    const model = 'kimi-k2.5';
    const temperature = 1.1;

    console.log('\n配置信息:');
    console.log(`  - Base URL: ${baseURL}`);
    console.log(`  - Model: ${model}`);
    console.log(`  - Temperature: ${temperature}`);
    console.log(`  - API Key: ${apiKey.substring(0, 20)}...`);
    console.log(`  - Timeout: 60000ms\n`);

    try {
        // 创建 OpenAI 客户端
        console.log('📝 步骤 1: 创建 OpenAI 客户端...');
        const openai = new OpenAI({
            apiKey: apiKey,
            baseURL: baseURL,
            timeout: 60000,
        });
        console.log('✅ OpenAI 客户端创建成功\n');

        // 准备消息
        const messages = [
            {
                role: 'user' as const,
                content: '你好，请用一句话介绍一下你自己'
            }
        ];

        console.log('📤 步骤 2: 发起 API 流式调用...');
        console.log(`   消息: ${messages[0].content}\n`);

        const startTime = Date.now();

        console.log('⏳ 等待 API 响应...\n');
        const stream = await openai.chat.completions.create({
            model: model,
            messages: messages,
            temperature: temperature,
            stream: true,
        });

        const apiResponseTime = Date.now() - startTime;
        console.log(`✅ API 响应成功 (耗时: ${apiResponseTime}ms)\n`);

        console.log('-'.repeat(80));
        console.log('AI 回复:');
        console.log('-'.repeat(80));

        let fullContent = '';
        let chunkCount = 0;

        console.log('📥 步骤 3: 接收流式数据...\n');

        for await (const chunk of stream) {
            chunkCount++;
            const delta = chunk.choices[0]?.delta;

            if (delta?.content) {
                fullContent += delta.content;
                process.stdout.write(delta.content);
            }
        }

        const totalTime = Date.now() - startTime;

        console.log('\n' + '-'.repeat(80));
        console.log('\n✅ 流式接收完成\n');

        console.log('📊 统计信息:');
        console.log(`  - 总耗时: ${totalTime}ms`);
        console.log(`  - API 响应时间: ${apiResponseTime}ms`);
        console.log(`  - 数据接收时间: ${totalTime - apiResponseTime}ms`);
        console.log(`  - 接收的数据块数: ${chunkCount}`);
        console.log(`  - 完整内容长度: ${fullContent.length} 字符`);
        console.log(`  - 平均速度: ${(fullContent.length / (totalTime / 1000)).toFixed(2)} 字符/秒\n`);

        console.log('='.repeat(80));
        console.log('✅ 测试成功完成');
        console.log('='.repeat(80));

    } catch (error) {
        const errorTime = Date.now();

        console.error('\n' + '='.repeat(80));
        console.error('❌ 测试失败');
        console.error('='.repeat(80));
        console.error('\n错误详情:');

        if (error instanceof Error) {
            console.error(`  错误类型: ${error.constructor.name}`);
            console.error(`  错误消息: ${error.message}`);

            // 检查是否是 OpenAI API 错误
            if ('status' in error) {
                console.error(`  HTTP 状态码: ${(error as any).status}`);
            }
            if ('code' in error) {
                console.error(`  错误代码: ${(error as any).code}`);
            }
            if ('type' in error) {
                console.error(`  错误类型: ${(error as any).type}`);
            }

            if (error.stack) {
                console.error('\n错误堆栈:');
                console.error(error.stack);
            }
        } else {
            console.error('  未知错误类型:', typeof error);
            console.error('  错误内容:', JSON.stringify(error, null, 2));
        }

        console.error('\n' + '='.repeat(80));
        process.exit(1);
    }
}

// 运行测试
console.log('\n🚀 启动 OpenAI 流式调用测试\n');
testOpenAIStream()
    .then(() => {
        console.log('\n👋 测试程序正常退出\n');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n💥 测试程序异常退出:', error);
        process.exit(1);
    });
