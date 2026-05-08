import React from 'react';
import ReactDOM from 'react-dom/client';
import * as PIXI from 'pixi.js';
import Live2DCharacter from './Live2DCharacter';

// 确保 Live2D 可以访问 PIXI
(window as any).PIXI = PIXI;

/**
 * 修复 Electron/WebGL 环境下 gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) 返回 0 的问题。
 *
 * PixiJS v6 的 AbstractBatchRenderer.contextChange 内部调用独立函数
 * checkMaxIfStatementsInShader(MAX_TEXTURES, gl)，当 MAX_TEXTURES 为 0 时抛错。
 * 该函数是模块级作用域，无法直接覆盖，因此需要覆盖整个 contextChange 方法。
 */
const _AbstractBatchRenderer = (PIXI as any).AbstractBatchRenderer;
if (_AbstractBatchRenderer?.prototype) {
  const _origContextChange = _AbstractBatchRenderer.prototype.contextChange;
  _AbstractBatchRenderer.prototype.contextChange = function () {
    try {
      _origContextChange.call(this);
    } catch (e: any) {
      if (e?.message?.includes('checkMaxIfStatementsInShader')) {
        // WebGL 环境异常，使用安全默认值
        console.warn('[Live2D] WebGL MAX_TEXTURE_IMAGE_UNITS 返回 0，使用安全默认值');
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

// 从 URL 参数获取模型路径，默认使用本地模型
const params = new URLSearchParams(window.location.search);
const modelPath = params.get('model') || '';

function App() {
  return (
    <div style={{ width: '100vw', height: '100vh', background: 'transparent' }}>
      <Live2DCharacter modelPath={modelPath} />
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
