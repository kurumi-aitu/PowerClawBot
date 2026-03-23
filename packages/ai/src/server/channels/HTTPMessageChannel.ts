import { IMessageChannel } from '../../../../common/src/interfaces/IMessageChannel';
import { IMessageHandle } from '../../../../common/src/interfaces/IMessageHandle';

export class HTTPMessageChannel implements IMessageChannel {
  private messageHandles: IMessageHandle[] = [];
  private messageQueue: string[] = [];
  private currentResolve: ((value: string) => void) | null = null;

  async send(message: string): Promise<void> {
    this.messageQueue.push(message);
    this.notifyHandles(message);
    if (this.currentResolve) {
      this.currentResolve(message);
      this.currentResolve = null;
    }
  }

  async receive(): Promise<string> {
    if (this.messageQueue.length > 0) {
      return this.messageQueue.shift()!;
    }
    return new Promise((resolve) => {
      this.currentResolve = resolve;
    });
  }

  addMessageHandle(handle: IMessageHandle): void {
    this.messageHandles.push(handle);
  }

  removeMessageHandle(handle: IMessageHandle): void {
    const index = this.messageHandles.indexOf(handle);
    if (index > -1) {
      this.messageHandles.splice(index, 1);
    }
  }

  private notifyHandles(message: string): void {
    this.messageHandles.forEach(handle => {
      try {
        handle.handle(message);
      } catch (error) {
        console.error('Error in message handle:', error);
      }
    });
  }

  getMessages(): string[] {
    return [...this.messageQueue];
  }

  clearMessages(): void {
    this.messageQueue = [];
  }
}
