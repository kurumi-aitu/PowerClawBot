<template>
    <div class="login-container">
        <div class="login-box">
            <div class="login-header">
                <h1 class="title">Power Claw Bot</h1>
                <p class="subtitle">欢迎回来，请登录您的账户</p>
            </div>

            <el-form
                ref="loginFormRef"
                :model="loginForm"
                :rules="loginRules"
                class="login-form"
                @keyup.enter="handleLogin"
            >
                <el-form-item prop="username">
                    <el-input
                        v-model="loginForm.username"
                        placeholder="请输入用户名"
                        size="large"
                        :prefix-icon="User"
                        clearable
                    />
                </el-form-item>

                <el-form-item prop="password">
                    <el-input
                        v-model="loginForm.password"
                        type="password"
                        placeholder="请输入密码"
                        size="large"
                        :prefix-icon="Lock"
                        show-password
                        clearable
                    />
                </el-form-item>

                <el-form-item>
                    <el-button
                        type="primary"
                        size="large"
                        :loading="userStore.isLoading"
                        class="login-button"
                        @click="handleLogin"
                    >
                        {{ userStore.isLoading ? '登录中...' : '登录' }}
                    </el-button>
                </el-form-item>

                <div class="login-footer">
                    <span>还没有账户？</span>
                    <el-link type="primary" @click="goToRegister">立即注册</el-link>
                </div>
            </el-form>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { User, Lock } from '@element-plus/icons-vue';
import { useUserStore } from '../../stores/index.js';

const router = useRouter();
const userStore = useUserStore();

// 表单引用
const loginFormRef = ref<FormInstance>();

// 登录表单数据
const loginForm = reactive({
    username: '',
    password: ''
});

// 表单验证规则
const loginRules: FormRules = {
    username: [
        { required: true, message: '请输入用户名', trigger: 'blur' },
        {
            min: 3,
            max: 30,
            message: '用户名长度应为3-30个字符',
            trigger: 'blur'
        },
        {
            pattern: /^[一-龥a-zA-Z0-9_-]+$/,
            message: '用户名只能包含中文、字母、数字、下划线和连字符',
            trigger: 'blur'
        }
    ],
    password: [
        { required: true, message: '请输入密码', trigger: 'blur' },
        { min: 6, message: '密码至少需要6个字符', trigger: 'blur' }
    ]
};

// 处理登录
const handleLogin = async () => {
    if (!loginFormRef.value) return;

    try {
        const valid = await loginFormRef.value.validate();
        if (!valid) return;

        await userStore.login({
            username: loginForm.username,
            password: loginForm.password
        });

        ElMessage.success('登录成功！');

        // 登录成功后跳转到首页
        router.push('/');
    } catch (error: any) {
        console.error('Login error:', error);
        ElMessage.error(error.response?.data?.error || error.message || '登录失败，请检查用户名和密码');
    }
};

// 跳转到注册页面
const goToRegister = () => {
    router.push('/register');
};
</script>

<style scoped lang="scss">
.login-container {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    padding: 20px;
}

.login-box {
    width: 100%;
    max-width: 420px;
    padding: 40px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
}

.login-header {
    text-align: center;
    margin-bottom: 32px;

    .title {
        font-size: 28px;
        font-weight: 600;
        color: #333;
        margin: 0 0 8px 0;
    }

    .subtitle {
        font-size: 14px;
        color: #666;
        margin: 0;
    }
}

.login-form {
    .login-button {
        width: 100%;
        height: 44px;
        font-size: 16px;
        font-weight: 500;
    }
}

.login-footer {
    text-align: center;
    font-size: 14px;
    color: #666;

    .el-link {
        margin-left: 4px;
        font-weight: 500;
    }
}

:deep(.el-input__wrapper) {
    padding: 12px 16px;
}
</style>
