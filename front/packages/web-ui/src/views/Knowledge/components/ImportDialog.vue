<template>
    <el-dialog
        v-model="visible"
        :title="dialogTitle"
        width="600px"
        :close-on-click-modal="false"
        @close="handleClose"
    >
        <el-radio-group v-model="importType" class="import-type-selector">
            <el-radio-button value="url">从 URL 导入</el-radio-button>
            <el-radio-button value="file">从文件导入</el-radio-button>
        </el-radio-group>

        <el-form
            ref="formRef"
            :model="formData"
            :rules="rules"
            label-width="100px"
            class="import-form"
        >
            <!-- URL 导入 -->
            <template v-if="importType === 'url'">
                <el-form-item label="URL 地址" prop="url">
                    <el-input
                        v-model="formData.url"
                        placeholder="请输入知识来源 URL"
                    />
                </el-form-item>
            </template>

            <!-- 文件导入（支持多文件） -->
            <template v-else>
                <el-form-item label="选择文件" prop="file">
                    <el-upload
                        ref="uploadRef"
                        :auto-upload="false"
                        multiple
                        :on-change="handleFileChange"
                        :on-remove="handleFileRemove"
                        accept=".md,.txt,.pdf,.json"
                        drag
                    >
                        <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
                        <div class="el-upload__text">
                            拖拽多个文件到此处或 <em>点击上传</em>
                        </div>
                        <template #tip>
                            <div class="el-upload__tip">
                                支持 .md, .txt, .pdf, .json 格式，每个文件最大 10MB，最多10个文件
                            </div>
                        </template>
                    </el-upload>
                </el-form-item>
            </template>

            <!-- 公共字段 -->
            <el-form-item label="知识名称" prop="name">
                <el-input
                    v-model="formData.name"
                    placeholder="留空则自动生成"
                />
            </el-form-item>

            <el-form-item label="描述" prop="description">
                <el-input
                    v-model="formData.description"
                    type="textarea"
                    :rows="3"
                    placeholder="请输入描述（可选）"
                />
            </el-form-item>

            <el-form-item label="标签" prop="tags">
                <el-select
                    v-model="formData.tags"
                    multiple
                    filterable
                    allow-create
                    placeholder="请选择或创建标签"
                    style="width: 100%"
                >
                    <el-option
                        v-for="tag in existingTags"
                        :key="tag"
                        :label="tag"
                        :value="tag"
                    />
                </el-select>
            </el-form-item>
        </el-form>

        <template #footer>
            <el-button @click="handleClose">取消</el-button>
            <el-button
                type="primary"
                :loading="loading"
                @click="handleImport"
            >
                导入
            </el-button>
        </template>
    </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import type { FormInstance, FormRules, UploadFile } from 'element-plus';
import { UploadFilled } from '@element-plus/icons-vue';

const props = withDefaults(defineProps<{
    modelValue: boolean;
    existingTags?: string[];
}>(), {
    existingTags: () => []
});

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    'import': [data: {
        type: 'url' | 'file';
        url?: string;
        files?: File[];
        name?: string;
        description?: string;
        tags?: string[];
    }];
}>();

const visible = computed({
    get: () => props.modelValue,
    set: (val) => emit('update:modelValue', val)
});

const formRef = ref<FormInstance>();
const uploadRef = ref();
const loading = ref(false);
const importType = ref<'url' | 'file'>('url');

const formData = ref({
    url: '',
    files: [] as File[],
    name: '',
    description: '',
    tags: [] as string[]
});

const dialogTitle = computed(() => {
    return importType.value === 'url' ? '从 URL 导入知识' : '从文件导入知识';
});

const rules: FormRules = {
    url: [
        { required: true, message: '请输入 URL 地址', trigger: 'blur' },
        { type: 'url', message: '请输入有效的 URL', trigger: 'blur' }
    ],
    file: [
        {
            validator: (rule, value, callback) => {
                if (importType.value === 'file' && formData.value.files.length === 0) {
                    callback(new Error('请至少选择一个文件'));
                } else {
                    callback();
                }
            },
            trigger: 'change'
        }
    ]
};

const handleFileChange = (file: UploadFile, fileList: UploadFile[]) => {
    // 收集所有文件的 raw File 对象
    formData.value.files = fileList.map(f => f.raw).filter(f => f) as File[];
};

const handleFileRemove = (file: UploadFile, fileList: UploadFile[]) => {
    // 更新文件列表
    formData.value.files = fileList.map(f => f.raw).filter(f => f) as File[];
};

const handleImport = async () => {
    if (!formRef.value) return;

    try {
        await formRef.value.validate();

        const importData: any = {
            type: importType.value,
            name: formData.value.name || undefined,
            description: formData.value.description || undefined,
            tags: formData.value.tags.length > 0 ? formData.value.tags : undefined
        };

        if (importType.value === 'url') {
            importData.url = formData.value.url;
        } else {
            importData.files = formData.value.files;
        }

        emit('import', importData);
    } catch (error) {
        console.error('Form validation failed:', error);
    }
};

const handleClose = () => {
    formRef.value?.resetFields();
    if (uploadRef.value) {
        uploadRef.value.clearFiles();
    }
    formData.value = {
        url: '',
        files: [],
        name: '',
        description: '',
        tags: []
    };
    visible.value = false;
};

// 重置导入类型时清空相关字段
watch(importType, () => {
    formData.value.url = '';
    formData.value.files = [];
    if (uploadRef.value) {
        uploadRef.value.clearFiles();
    }
    formRef.value?.clearValidate();
});

defineExpose({
    setLoading: (val: boolean) => {
        loading.value = val;
    }
});
</script>

<style scoped>
.import-type-selector {
    width: 100%;
    margin-bottom: 24px;
    display: flex;
}

.import-type-selector :deep(.el-radio-button) {
    flex: 1;
}

.import-type-selector :deep(.el-radio-button__inner) {
    width: 100%;
}

.import-form {
    margin-top: 24px;
}

:deep(.el-upload-dragger) {
    padding: 40px 20px;
}
</style>
