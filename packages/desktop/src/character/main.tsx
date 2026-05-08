import React from 'react';
import ReactDOM from 'react-dom/client';
import * as PIXI from 'pixi.js';
import Live2DCharacter from './Live2DCharacter';

// 确保 Live2D 可以访问 PIXI
(window as any).PIXI = PIXI;

/**
 * 修复 Electron/WebGL 环境下 MAX_VERTEX_UNIFORM_VECTORS 返回 0 的问题。
 *
 * 之前尝试 patch gl.getParameter 无效，因为 Electron 的 native WebGL 绑定
 * 无法通过 JS 赋值覆盖。
 *
 * 新策略：直接 override BatchRenderer 的 _checkMaxIfStatementsInShader 方法，
 * 当收到 0 时设置一个合理的默认值而不是抛错。
 */
const _BatchRenderer = (PIXI as any).BatchRenderer;
if (_BatchRenderer?.prototype) {
  // PixiJS v6: _checkMaxIfStatementsInShader
  if (_BatchRenderer.prototype._checkMaxIfStatementsInShader) {
    const _origCheck = _BatchRenderer.prototype._checkMaxIfStatementsInShader;
    _BatchRenderer.prototype._checkMaxIfStatementsInShader = function (maxIfs: number) {
      if (maxIfs === 0) {
        // 使用合理的默认值代替抛错
        this.maxIfsInShader = 256;
        return;
      }
      return _origCheck.call(this, maxIfs);
    };
  }
}

// 从 URL 参数获取模型路径，默认使用本地模型
const params = new URLSearchParams(window.location.search);
const modelUrl = params.get('model') || '/character/mao_pro.model3.json';

function App() {
  return (
    <div style={{ width: '100vw', height: '100vh', background: 'transparent' }}>
      <Live2DCharacter modelUrl={modelUrl} />
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
