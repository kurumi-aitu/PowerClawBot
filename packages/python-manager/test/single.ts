import { PythonVersionManager } from "@/index";

(async () => {
    const pyManager = new PythonVersionManager(
        'D:\\workspace2\\nodejs-projects\\workflows\\packages\\python-manager\\test_data',
        'https://gitee.com/haogooder/uv/releases/download',
        'https://pypi.tuna.tsinghua.edu.cn/simple'
    );

    const res = await pyManager.listInstalledPythonVersions();
    console.log(res);
})();
