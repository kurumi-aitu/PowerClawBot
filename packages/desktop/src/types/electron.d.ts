// Electron API 类型声明
export interface ElectronAPI {
  minimizeWindow: () => void;
  maximizeWindow: () => void;
  closeWindow: () => void;
  platform: string;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
    backgroundApi: {
      request<T>(method: string, args: any[] | Map<string, any>): Promise<T>;
      setTimeout(timeout: number): void;
      getTimeout(): number;
      registerHandleMethod(method: string, callback: Function): void;
      registerHandle(path: string, params: any[], listener: (...funcArgs: any[]) => void): void;
      getWindowId(): Promise<number>;
      onUpdated(callback: (data: any) => void): void;
      showAllHandles(): void;
    };
  }
}

export {};
