export * from './textUtils.js';

export function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}