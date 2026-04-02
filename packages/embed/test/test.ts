import { TextEmbedding } from './../src/impls/TextEmbedding';

const config = {
    knowledgeRagConfig : {
        stdioConfig : {
            runAs : 'python',
            args : ['--embedding-mode', 'modelscope', '--model-name', 'damo/nlp_corom_sentence-embedding_chinese-base', '--root-dir', 'F:\\workspace\\nodejs\\power-claw-bot\\packages\\embed\\python\\.cache'],
            executePath: 'F:\\workspace/nodejs\\power-claw-bot\\packages\\embed\\python\\main.py'
        }
    }
}

(async ()=>{
    const embedding = new TextEmbedding(config);
    embedding.
})()