import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useThemeStore = defineStore('theme', () => {
    const isDark = ref<boolean>(false);

    // 从 localStorage 加载主题
    const loadTheme = () => {
        const saved = localStorage.getItem('theme');
        isDark.value = saved === 'dark';
        applyTheme();
    };

    // 切换主题
    const toggleTheme = () => {
        isDark.value = !isDark.value;
        applyTheme();
        localStorage.setItem('theme', isDark.value ? 'dark' : 'light');
    };

    // 应用主题
    const applyTheme = () => {
        if (isDark.value) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    };

    // 初始化时加载主题
    loadTheme();

    return {
        isDark,
        toggleTheme
    };
});
