/**
 * 用户主动终止请求的错误
 * 该错误不应触发重试或尝试其他模型/API Key
 */
export class AbortError extends Error {
    constructor(message: string = "请求已被用户主动终止") {
        super(message);
        this.name = "AbortError";

        // 保持正确的原型链
        Object.setPrototypeOf(this, AbortError.prototype);
    }
}
