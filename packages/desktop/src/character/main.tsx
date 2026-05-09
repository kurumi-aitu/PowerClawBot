import React from 'react';
import ReactDOM from 'react-dom/client';
import * as PIXI from 'pixi.js';
import Live2DCharacter from './Live2DCharacter';
import { LanguageProvider } from '@/context/LanguageContext';
// import '@/styles/globals.css';

// 确保 Live2D 可以访问 PIXI
(window as any).PIXI = PIXI;

/**
 * 修复 Electron/WebGL 环境下 MAX_TEXTURE_IMAGE_UNITS 返回 0 的问题
 */
const _AbstractBatchRenderer = (PIXI as any).AbstractBatchRenderer;
if (_AbstractBatchRenderer?.prototype) {
  const _origContextChange = _AbstractBatchRenderer.prototype.contextChange;
  _AbstractBatchRenderer.prototype.contextChange = function () {
    try {
      _origContextChange.call(this);
    } catch (e: any) {
      if (e?.message?.includes('checkMaxIfStatementsInShader')) {
        this.MAX_TEXTURES = 1;
        this._shader = this.shaderGenerator.generateShader(this.MAX_TEXTURES);
        for (let i = 0; i < this._packedGeometryPoolSize; i++) {
          this._packedGeometries[i] = new (this.geometryClass)();
        }
        this.initFlushBuffers();
      } else {
        throw e;
      }
    }
  };
}

// 从 URL 参数获取模型路径
const modelPath = new URLSearchParams(window.location.search).get('model') || '';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <div style={{ width: '100vw', height: '100vh', background: 'transparent' }}>
      <Live2DCharacter modelPath={modelPath} />
    </div>
  </LanguageProvider>
);
