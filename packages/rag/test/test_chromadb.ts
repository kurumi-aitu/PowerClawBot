/**
 * ChromaDB 基础用法测试 - 本地持久化模式
 *
 * 注意：Node.js 客户端需要连接到 ChromaDB 服务器，但可以使用本地持久化服务器
 *
 * 启动方式（3选1）：
 *
 * 1. 使用 Docker 本地持久化：
 *    docker run -p 8000:8000 -v ./chroma_data:/chroma/chroma \
 *      -e IS_PERSISTENT=TRUE chromadb/chroma
 *
 * 2. 使用 Python CLI（需要安装 chromadb）：
 *    pip install chromadb
 *    chroma run --host localhost --port 8000 --path ./chroma_data
 *
 * 3. 如果你想要真正的嵌入式（不需要服务器），可以考虑：
 *    - 使用 better-sqlite3 + 自己实现向量存储
 *    - 使用 @xenova/transformers + 本地向量库
 *    - 使用 LanceDB (支持 Node.js 嵌入式)
 *
 * 测试包括：
 * 1. 创建/获取 Collection（数据持久化）
 * 2. 添加文档
 * 3. 查询文档
 * 4. 更新文档
 * 5. 删除文档
 */

import { ChromaClient, Collection } from 'chromadb';
import * as fs from 'fs';
import * as path from 'path';

// 测试文档路径
const TEST_DOC_1 = path.join(__dirname, '../test_data/test_document_1.txt');
const TEST_DOC_2 = path.join(__dirname, '../test_data/test_document_2.txt');

// 简单的文本分割函数（按段落分割）
function splitText(text: string): string[] {
  return text
    .split('\n\n')
    .map(chunk => chunk.trim())
    .filter(chunk => chunk.length > 0);
}

async function main() {
  console.log('=== ChromaDB 基础用法测试（本地持久化模式）===\n');

  // 1. 创建 ChromaDB 客户端
  console.log('1. 创建 ChromaDB 客户端...');
  const client = new ChromaClient({
    path: 'http://localhost:8000' // 连接到本地持久化服务器
  });

  // 获取心跳检查连接
  try {
    const heartbeat = await client.heartbeat();
    console.log('   ✓ 连接成功，心跳:', heartbeat);
  } catch (error) {
    console.error('   ✗ 连接失败，请确保 ChromaDB 服务已启动');
    console.error('\n   启动方式（3选1）：');
    console.error('   1. Docker 持久化:');
    console.error('      docker run -p 8000:8000 -v ./chroma_data:/chroma/chroma \\');
    console.error('        -e IS_PERSISTENT=TRUE chromadb/chroma\n');
    console.error('   2. Python CLI:');
    console.error('      pip install chromadb');
    console.error('      chroma run --host localhost --port 8000 --path ./chroma_data\n');
    console.error('   3. Docker Compose (推荐):');
    console.error('      见 docker-compose.yml 配置\n');
    throw error;
  }

  // 获取版本信息
  const version = await client.version();
  console.log(`   ✓ ChromaDB 版本: ${version}\n`);

  // 2. 创建或获取 Collection（持久化）
  console.log('2. 创建或获取 Collection...');
  const collectionName = 'persistent_test_collection';

  let collection: Collection;
  try {
    // 尝试获取已存在的 collection
    collection = await client.getCollection({ name: collectionName });
    const count = await collection.count();
    console.log(`   ✓ Collection "${collectionName}" 已存在，包含 ${count} 个文档`);

    // 询问是否清空
    if (count > 0) {
      console.log('   ! 检测到已有数据，继续运行将清空 Collection...\n');
      await client.deleteCollection({ name: collectionName });
      collection = await client.createCollection({
        name: collectionName,
        metadata: { description: '持久化测试知识库', created_at: new Date().toISOString() }
      });
      console.log('   ✓ Collection 已重新创建');
    }
  } catch (error) {
    // Collection 不存在，创建新的
    collection = await client.createCollection({
      name: collectionName,
      metadata: { description: '持久化测试知识库', created_at: new Date().toISOString() }
    });
    console.log(`   ✓ Collection "${collectionName}" 创建成功`);
  }
  console.log();

  // 3. 读取测试文档
  console.log('3. 读取测试文档...');
  const doc1Content = fs.readFileSync(TEST_DOC_1, 'utf-8');
  const doc2Content = fs.readFileSync(TEST_DOC_2, 'utf-8');
  console.log('   ✓ 文档 1:', path.basename(TEST_DOC_1));
  console.log('   ✓ 文档 2:', path.basename(TEST_DOC_2), '\n');

  // 4. 将文档分割成块
  console.log('4. 分割文档...');
  const doc1Chunks = splitText(doc1Content);
  const doc2Chunks = splitText(doc2Content);
  console.log(`   ✓ 文档 1 分割成 ${doc1Chunks.length} 块`);
  console.log(`   ✓ 文档 2 分割成 ${doc2Chunks.length} 块\n`);

  // 5. 添加文档到 Collection
  console.log('5. 添加文档到 Collection...');

  // 准备文档数据
  const allChunks = [...doc1Chunks, ...doc2Chunks];
  const ids = allChunks.map((_, index) => `doc_${index + 1}`);
  const metadatas = allChunks.map((chunk, index) => ({
    source: index < doc1Chunks.length ? 'test_document_1.txt' : 'test_document_2.txt',
    chunk_index: index < doc1Chunks.length ? index : index - doc1Chunks.length,
    added_at: new Date().toISOString()
  }));

  // 添加文档（ChromaDB 会自动生成嵌入向量并持久化）
  await collection.add({
    ids: ids,
    documents: allChunks,
    metadatas: metadatas
  });
  console.log(`   ✓ 成功添加 ${allChunks.length} 个文档块（已持久化到磁盘）\n`);

  // 6. 查询文档
  console.log('6. 查询文档...');

  // 6.1 语义查询
  console.log('   6.1 语义查询: "知识库的基本功能"');
  const queryResults = await collection.query({
    queryTexts: ['知识库的基本功能'],
    nResults: 3
  });

  console.log(`   ✓ 找到 ${queryResults.ids[0].length} 个相关结果:`);
  queryResults.ids[0].forEach((id, index) => {
    const doc = queryResults.documents[0][index];
    const distance = queryResults.distances?.[0][index];
    const metadata = queryResults.metadatas[0][index];
    console.log(`      ${index + 1}. ID: ${id}`);
    console.log(`         内容: ${doc?.substring(0, 50)}...`);
    console.log(`         相似度: ${distance?.toFixed(4)} (越小越相似)`);
    console.log(`         来源: ${metadata?.source}`);
  });
  console.log();

  // 6.2 带过滤条件的查询
  console.log('   6.2 带过滤条件的查询: source = "test_document_2.txt"');
  const filteredResults = await collection.query({
    queryTexts: ['文档处理'],
    nResults: 2,
    where: { source: 'test_document_2.txt' }
  });

  console.log(`   ✓ 找到 ${filteredResults.ids[0].length} 个结果:`);
  filteredResults.ids[0].forEach((id, index) => {
    console.log(`      - ID: ${id}, 来源: ${filteredResults.metadatas[0][index]?.source}`);
  });
  console.log();

  // 7. 获取指定文档
  console.log('7. 获取指定文档...');
  const getResults = await collection.get({
    ids: ['doc_1', 'doc_2'],
    include: ['documents', 'metadatas', 'embeddings']
  });

  console.log(`   ✓ 获取到 ${getResults.ids.length} 个文档:`);
  getResults.ids.forEach((id, index) => {
    const doc = getResults.documents?.[index];
    const embedding = getResults.embeddings?.[index];
    console.log(`      - ${id}: ${doc?.substring(0, 40)}...`);
    console.log(`        嵌入向量维度: ${embedding?.length || 0}`);
  });
  console.log();

  // 8. 更新文档
  console.log('8. 更新文档...');
  await collection.update({
    ids: ['doc_1'],
    documents: ['这是更新后的文档内容，用于测试更新功能。更新后数据会自动持久化。'],
    metadatas: [{
      source: 'test_document_1.txt',
      chunk_index: 0,
      updated: true,
      updated_at: new Date().toISOString()
    }]
  });

  const updatedDoc = await collection.get({
    ids: ['doc_1'],
    include: ['documents', 'metadatas']
  });
  console.log('   ✓ 文档更新成功（已持久化）:');
  console.log(`      新内容: ${updatedDoc.documents?.[0]}`);
  console.log(`      新元数据: ${JSON.stringify(updatedDoc.metadatas?.[0], null, 2)}\n`);

  // 9. 获取 Collection 统计信息
  console.log('9. Collection 统计信息...');
  const count = await collection.count();
  console.log(`   ✓ 文档总数: ${count}`);

  // 获取所有文档的摘要
  const allDocs = await collection.peek({ limit: 5 });
  console.log(`   ✓ 前 5 个文档预览:`);
  allDocs.ids.forEach((id, index) => {
    console.log(`      ${index + 1}. ${id}: ${allDocs.documents[index]?.substring(0, 30)}...`);
  });
  console.log();

  // 10. 删除文档
  console.log('10. 删除文档...');
  await collection.delete({
    ids: ['doc_1']
  });

  const countAfterDelete = await collection.count();
  console.log(`   ✓ 删除成功（已从磁盘移除），剩余文档数: ${countAfterDelete}\n`);

  // 11. 列出所有 Collections
  console.log('11. 列出所有 Collections...');
  const collections = await client.listCollections();
  console.log(`   ✓ 共有 ${collections.length} 个 Collections:`);
  collections.forEach(col => {
    console.log(`      - ${col.name}`);
    console.log(`        元数据: ${JSON.stringify(col.metadata)}`);
  });
  console.log();

  // 12. 持久化验证
  console.log('12. 持久化验证...');
  console.log(`   ! Collection "${collectionName}" 已保存到磁盘`);
  console.log('   ! 你可以重启 ChromaDB 服务器，数据不会丢失');
  console.log('   ! 再次运行此脚本时，会自动加载已有数据\n');

  // 可选：清理测试数据（注释掉以保持数据持久化）
  // console.log('13. 清理测试环境...');
  // await client.deleteCollection({ name: collectionName });
  // console.log(`   ✓ Collection "${collectionName}" 已删除\n`);

  console.log('=== 测试完成 ===');
  console.log(`\n提示：数据已持久化到 ChromaDB 服务器的存储路径中`);
}

// 运行测试
main().catch(error => {
  console.error('\n❌ 测试失败:', error.message);
  process.exit(1);
});
