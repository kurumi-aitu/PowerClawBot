/**
 * 窗口控制对象
 */
export interface IWindow {
    /**
     * 窗口id
     */
    getId(): number;
    /**
     * 获取窗口标题
     */
    getTitle(): Promise<string>;
    /**
     * 窗口是否可见
     */
    isVisible(): Promise<boolean>;
    /**
     * 显示窗口
     */
    show(): Promise<void>;
    /**
     * 隐藏窗口
     */
    hide(): Promise<void>;
    /**
     * 关闭窗口
     */
    close(): Promise<void>;
    /**
     * 设置窗口位置
     */
    setPosition(x: number, y: number): Promise<void>;
    /**
     * 设置整个窗口大小
     * @param width 宽度
     * @param height 高度
     */
    setSize(width: number, height: number): Promise<void>;
    /**
     * 设置客户端区域大小
     * @param width 宽度
     * @param height 高度
     */
    setContentSize(width: number, height: number): Promise<void>;
    /**
     *  设置窗口标题
     * @param title 窗口标题
     */
    setTitle(title: string): Promise<void>;
    /**
     * 最大化窗口
     */
    maximizeWindow(): Promise<void>;
    /**
     * 最小化窗口
     */
    minimizeWindow(): Promise<void>;
    /**
     * 强制最大化窗口
     */
    forceMaximizeWindow(): Promise<void>;
    /**
     * 执行另一个窗口的方法
     * @param methodName 方法名称
     * @param data       参数
     */
    execute<T>(methodName: string, data: any | undefined): Promise<T>;
    /**
     * 请求主进程的控制器
     * @param methodName 函数名称
     * @param data 参数数据
     */
    request<T>(methodName: string, data: any[] | Map<string, any>): Promise<T>;

    /**
     * 请求指定窗口的控制器
     * @param windowId 窗口id
     * @param methodName 函数名称
     * @param data 参数数据
     */
    requestToWindow<T>(windowId: number, methodName: string, data: any[] | Map<string, any>): Promise<T>;
}


/**
 * 当前页面的主窗口
 */
export interface IMainWindow extends IWindow {
    /**
     * 注册函数
     * @param methodName 函数名称
     * @param func 注册的函数
     */
    registerMethod(methodName: string, func: Function): void;
    /**
     * 获取窗口列表
     */
    getWindowList(): Promise<IWindow[]>;
    /**
     * 根据窗口id获取窗口对象
     * @param id 窗口id
     */
    getWindowById(id: number): Promise<IWindow | undefined>;
    /**
     * 获取窗口根据窗口标题
     * @param title 窗口标题
     */
    getWindowByTitle(title: string): Promise<IWindow | undefined>;
    /**
     * 创建新的窗口
     * @param html      html 页面
     * @param title     标题
     * @param width     宽度
     * @param height    高度
     * @param args      其他参数
     * @param webPreferencesArgs webPreferences 参数（可选）
     */
    newWindow(html: string, title: string, width: number, height: number, args?: {
        [key: string]: any;
    }, webPreferencesArgs?: {
        [key: string]: any;
    }): Promise<IWindow>;
}
