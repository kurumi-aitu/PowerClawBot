import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useThemeStore = defineStore('theme', () => {
    const isDark = ref<boolean>(false);
    const isAnimating = ref<boolean>(false);
    const rippleOrigin = ref<{ x: number; y: number } | null>(null);

    // 从 localStorage 加载主题
    const loadTheme = () => {
        const saved = localStorage.getItem('theme');
        isDark.value = saved === 'dark';
        applyTheme();
    };

    // 切换主题
    const toggleTheme = (event?: MouseEvent) => {
        // 记录点击位置用于扩散动画
        if (event) {
            rippleOrigin.value = {
                x: event.clientX,
                y: event.clientY
            };
        }

        isAnimating.value = true;
        isDark.value = !isDark.value;
        applyTheme();
        localStorage.setItem('theme', isDark.value ? 'dark' : 'light');

        // 动画结束后重置状态
        setTimeout(() => {
            isAnimating.value = false;
            rippleOrigin.value = null;
        }, 600);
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
        isAnimating,
        rippleOrigin,
        toggleTheme
    };
});
