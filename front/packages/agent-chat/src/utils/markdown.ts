/**
 * 共享的 Markdown 渲染工具
 * 单例模式，所有组件复用同一个 MarkdownIt 实例
 * 启用 HTML 解析，通过 DOMPurify 消毒防止 XSS 攻击
 */

import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';

/** 共享的 MarkdownIt 实例（支持 HTML 渲染） */
const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true
});

/**
 * 将 Markdown 文本渲染为安全的 HTML
 * 通过 DOMPurify 消毒，移除 <script>、事件属性等危险内容
 * @param content Markdown 文本
 * @returns 消毒后的 HTML 字符串
 */
export function renderMarkdown(content: string): string {
  if (!content) return '';
  const rawHtml = md.render(content);
  return DOMPurify.sanitize(rawHtml, {
    // ADD_TAGS: ['iframe'],
    ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'scrolling']
  });
}
