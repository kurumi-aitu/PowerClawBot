import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { KnowledgeManager } from '../src/KnowledgeManager.js';
import { ITextEmbedding, PowerClawConfig } from '@xyxandwxx/common';
import * as fs from 'fs';
import * as path from 'path';

class MockTextEmbedding implements ITextEmbedding {
    async embed(text: string): Promise<number[]> {
        return Array(768).fill(0).map((_, i) => Math.sin(i * 0.01 + text.length * 0.001));
    }
    async embeds(texts: string[]): Promise<number[][]> {
        return Promise.all(texts.map(text => this.embed(text)));
    }
}

describe('Debug delete test', () => {
    it('test delete', async () => {
        const testDbPath = path.join(__dirname, `.test-db-debug-${Date.now()}`);
        const config: PowerClawConfig = {
            knowledgeRagConfig: {
                dbPath: testDbPath,
                topK: 5,
                confidenceThreshold: 0.05,
                chunkSize: 1000,
                chunkOverlap: 200,
            },
        } as PowerClawConfig;
        
        const knowledgeManager = new KnowledgeManager(config);
        const mockEmbedding = new MockTextEmbedding();
        (knowledgeManager as any).textEmbedding = mockEmbedding;
        
        const knowledge = {
            id: '',
            name: 'Test Knowledge',
            description: 'This is a test',
            tags: ['test'],
            createdAt: 0,
            updatedAt: 0,
            documentUrl: 'This is a test document content.',
        };
        
        const added = await knowledgeManager.addKnowledge(knowledge);
        console.log('Added knowledge ID:', added.id);
        
        const slices = await knowledgeManager.queryKnowledges('test document');
        console.log('Slices before delete:', slices.length);
        slices.forEach(s => console.log('  Slice:', s.id, 'knowledgeId:', s.knowledgeId));
        
        await knowledgeManager.deleteKnowledge(added.id);
        console.log('Deleted knowledge:', added.id);
        
        const result = await knowledgeManager.queryKnowledges('test document');
        console.log('Slices after delete:', result.length);
        result.forEach(s => console.log('  Slice:', s.id, 'knowledgeId:', s.knowledgeId));
        
        // Cleanup
        if (fs.existsSync(testDbPath)) {
            fs.rmSync(testDbPath, { recursive: true, force: true });
        }
    });
});
