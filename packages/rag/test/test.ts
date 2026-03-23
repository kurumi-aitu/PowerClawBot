import { KnowledgeManager } from '../src/KnowledgeManager';
import { KnowledgeRagConfig } from '../../common/src/config/KnowledgeRagConfig';
import { IKnowledgeMate } from '@xyxandwxx/common';
import fs from 'fs';
import path from 'path';

// 创建测试配置
const config: KnowledgeRagConfig = {
    chromaUrl: 'http://localhost:8000',
    embeddingMode: 'modelscope',
    modelName: 'all-MiniLM-L6-v2',
    openaiApiKey: '',
    stdioConfig: {
        runAs: 'python',
        args: [],
        executePath: path.join(__dirname, '../python/main.py'),
        PATH: 'F:\\workspace\\nodejs\\power-claw-bot\\packages\\rag\\python\\.venv\\Scripts\\python.exe'
    }
};

// 创建测试数据目录
const testDataDir = path.join(__dirname, '../test_data');
if (!fs.existsSync(testDataDir)) {
    fs.mkdirSync(testDataDir, { recursive: true });
}

// 生成测试文档
const generateTestDocument = (fileName: string, content: string) => {
    const filePath = path.join(testDataDir, fileName);
    fs.writeFileSync(filePath, content);
    return filePath;
};

// 测试用例
const runTests = async () => {
    console.log('开始测试 KnowledgeManager...');
    
    const knowledgeManager = new KnowledgeManager(config);
    
    // 测试数据
    const testKnowledge: IKnowledgeMate = {
        id: '', // 会自动生成
        name: '测试知识库',
        description: '这是一个测试知识库，用于测试 KnowledgeManager 的功能。',
        tags: ['测试', '知识库'],
        createdAt: 0, // 会自动生成
        updatedAt: 0, // 会自动生成
        documentUrl: ''
    };
    
    let createdKnowledgeId = '';
    
    try {
        // 1. 测试 addKnowledge
        console.log('\n1. 测试 addKnowledge...');
        const addedKnowledge = await knowledgeManager.addKnowledge(testKnowledge);
        console.log('添加知识库成功:', addedKnowledge);
        createdKnowledgeId = addedKnowledge.id;
        
        // 2. 测试 listKnowledge
        console.log('\n2. 测试 listKnowledge...');
        const knowledges = await knowledgeManager.listKnowledge();
        console.log('获取知识库列表成功，数量:', knowledges.length);
        console.log('知识库列表:', knowledges);
        
        // 3. 测试 getKnowledge
        console.log('\n3. 测试 getKnowledge...');
        const retrievedKnowledge = await knowledgeManager.getKnowledge(createdKnowledgeId);
        console.log('获取知识库详情成功:', retrievedKnowledge);
        
        // 4. 测试 updateKnowledge
        console.log('\n4. 测试 updateKnowledge...');
        const updatedKnowledge = await knowledgeManager.updateKnowledge({
            ...retrievedKnowledge,
            name: '更新后的测试知识库',
            description: '这是更新后的测试知识库描述。',
            tags: ['测试', '知识库', '更新']
        });
        console.log('更新知识库成功:', updatedKnowledge);
        
        // 5. 测试 queryKnowledges
        console.log('\n5. 测试 queryKnowledges...');
        const queryResults = await knowledgeManager.queryKnowledges('测试', 5);
        console.log('查询知识库成功，结果数量:', queryResults.length);
        console.log('查询结果:', queryResults);
        
        // 6. 测试 deleteKnowledge
        console.log('\n6. 测试 deleteKnowledge...');
        await knowledgeManager.deleteKnowledge(createdKnowledgeId);
        console.log('删除知识库成功');
        
        // 验证删除
        const knowledgesAfterDelete = await knowledgeManager.listKnowledge();
        console.log('删除后知识库数量:', knowledgesAfterDelete.length);
        
        console.log('\n所有测试通过！');
        
    } catch (error) {
        console.error('测试失败:', error);
        
        // 清理测试数据
        if (createdKnowledgeId) {
            try {
                await knowledgeManager.deleteKnowledge(createdKnowledgeId);
                console.log('清理测试数据成功');
            } catch (cleanupError) {
                console.error('清理测试数据失败:', cleanupError);
            }
        }
    }
};

// 运行测试
runTests();
