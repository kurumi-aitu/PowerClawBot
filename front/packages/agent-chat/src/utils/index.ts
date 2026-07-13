export const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export { renderMarkdown } from './markdown.js';

/**
 * 格式化时间戳为完整日期时间格式
 * @param timestamp 时间戳（数字或字符串）
 * @returns 格式化后的时间字符串，格式：YYYY-MM-DD HH:mm:ss
 */
export const formatTime = (timestamp: number | string): string => {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/**
 * 格式化时间戳为短时间格式（仅时:分:秒）
 * @param timestamp 时间戳
 * @returns 格式化后的时间字符串，格式：HH:mm:ss
 */
export const formatTimeShort = (timestamp: number): string => {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};