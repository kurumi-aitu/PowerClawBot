export const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export { renderMarkdown } from './markdown.js';