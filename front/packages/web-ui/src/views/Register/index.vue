<template>
    <div class="register-container">
        <div class="register-box">
            <div class="register-header">
                <h1 class="title">Power Claw Bot</h1>
                <p class="subtitle">创建您的账户，开始使用</p>
            </div>

            <el-form
                ref="registerFormRef"
                :model="registerForm"
                :rules="registerRules"
                class="register-form"
            >
                <el-form-item prop="username">
                    <el-input
                        v-model="registerForm.username"
                        placeholder="请输入用户名"
                        size="large"
                        :prefix-icon="User"
                        clearable
                    />
                </el-form-item>

                <el-form-item prop="password">
                    <el-input
                        v-model="registerForm.password"
                        type="password"
                        placeholder="请输入密码"
                        size="large"
                        :prefix-icon="Lock"
                        show-password
                        clearable
                    />
                </el-form-item>

                <el-form-item prop="confirmPassword">
                    <el-input
                        v-model="registerForm.confirmPassword"
                        type="password"
                        placeholder="请确认密码"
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
                        class="register-button"
                        @click="handleRegister"
                    >
                        {{ userStore.isLoading ? '注册中...' : '注册' }}
                    </el-button>
                </el-form-item>

                <div class="register-footer">
                    <span>已有账户？</span>
                    <el-link type="primary" @click="goToLogin">立即登录</el-link>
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
import { usersApi } from '@xyxandwxx/agent-chat';

const router = useRouter();
const userStore = useUserStore();

// 表单引用
const registerFormRef = ref<FormInstance>();

// 注册表单数据
const registerForm = reactive({
    username: '',
    password: '',
    confirmPassword: ''
});

// 自定义密码确认验证器
const validateConfirmPassword = (rule: any, value: any, callback: any) => {
    if (value === '') {
        callback(new Error('请再次输入密码'));
    } else if (value !== registerForm.password) {
        callback(new Error('两次输入的密码不一致'));
    } else {
        callback();
    }
};

// 表单验证规则
const registerRules: FormRules = {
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
    ],
    confirmPassword: [
        { required: true, message: '请确认密码', trigger: 'blur' },
        { validator: validateConfirmPassword, trigger: 'blur' }
    ]
};

// 处理注册
const handleRegister = async () => {
    if (!registerFormRef.value) return;

    try {
        const valid = await registerFormRef.value.validate();
        if (!valid) return;

        const response = await usersApi.register({
            username: registerForm.username,
            password: registerForm.password,
            role: 'user'
        });
        if (!response.success) {
            throw new Error(response.error || '注册失败');
        }

        ElMessage.success('注册成功！请登录');

        // 注册成功后跳转到登录页面
        router.push('/login');
    } catch (error: any) {
        console.error('Register error:', error);
        ElMessage.error(error.response?.data?.error || error.message || '注册失败，请稍后重试');
    }
};

// 跳转到登录页面
const goToLogin = () => {
    router.push('/login');
};
</script>

<style scoped lang="scss">
.register-container {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    padding: 20px;
}

.register-box {
    width: 100%;
    max-width: 420px;
    padding: 40px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
}

.register-header {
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

.register-form {
    .register-button {
        width: 100%;
        height: 44px;
        font-size: 16px;
        font-weight: 500;
    }
}

.register-footer {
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
