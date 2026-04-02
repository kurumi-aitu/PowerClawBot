<template>
    <el-drawer
        v-model="visible"
        :title="isEditMode ? '编辑知识' : '新建知识'"
        size="70%"
        :close-on-click-modal="false"
        @close="handleClose"
    >
        <el-form
            ref="formRef"
            :model="formData"
            :rules="rules"
            label-width="100px"
        >
            <el-tabs v-model="activeTab" class="editor-tabs">
                <!-- 基本信息 -->
                <el-tab-pane label="基本信息" name="basic">
                    <el-form-item label="知识名称" prop="name">
                        <el-input
                            v-model="formData.name"
                            placeholder="请输入知识名称"
                        />
                    </el-form-item>

                    <el-form-item label="描述" prop="description">
                        <el-input
                            v-model="formData.description"
                            type="textarea"
                            :rows="4"
                            placeholder="请输入描述"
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
                                v-for="tag in allTags"
                                :key="tag"
                                :label="tag"
                                :value="tag"
                            />
                        </el-select>
                    </el-form-item>

                    <el-form-item label="文档类型" prop="documentType">
                        <el-radio-group v-model="formData.documentType">
                            <el-radio value="text">文本内容</el-radio>
                            <el-radio value="url">URL 链接</el-radio>
                            <el-radio value="file">文件</el-radio>
                        </el-radio-group>
                    </el-form-item>

                    <el-form-item
                        v-if="formData.documentType === 'url'"
                        label="文档 URL"
                        prop="documentUrl"
                    >
                        <el-input
                            v-model="formData.documentUrl"
                            placeholder="请输入文档 URL"
                        />
                    </el-form-item>

                    <el-form-item
                        v-if="formData.documentType === 'file'"
                        label="文件路径"
                        prop="documentUrl"
                    >
                        <el-input
                            v-model="formData.documentUrl"
                            placeholder="文件路径"
                            disabled
                        />
                    </el-form-item>
                </el-tab-pane>

                <!-- 内容编辑 -->
                <el-tab-pane label="内容编辑" name="content">
                    <div v-if="formData.documentType === 'text'" class="content-editor">
                        <el-input
                            v-model="formData.content"
                            type="textarea"
                            :rows="20"
                            placeholder="请输入 Markdown 内容"
                        />
                    </div>
                    <div v-else class="content-readonly">
                        <el-alert
                            :title="`${documentTypeLabel} 类型的知识不支持直接编辑内容`"
                            type="info"
                            :closable="false"
                        />
                    </div>
                </el-tab-pane>

                <!-- 相关知识 -->
                <el-tab-pane label="相关知识" name="related">
                    <div v-if="relatedKnowledges.length > 0" class="related-list">
                        <div
                            v-for="item in relatedKnowledges"
                            :key="item.id"
                            class="related-item"
                            @click="$emit('navigate', item.id)"
                        >
                            <div class="related-header">
                                <span class="related-name">{{ item.name }}</span>
                                <el-tag
                                    v-for="tag in item.tags"
                                    :key="tag"
                                    size="small"
                                    class="related-tag"
                                >
                                    {{ tag }}
                                </el-tag>
                            </div>
                            <p class="related-description">{{ item.description }}</p>
                        </div>
                    </div>
                    <el-empty
                        v-else
                        description="暂无相关知识"
                        :image-size="120"
                    />
                </el-tab-pane>
            </el-tabs>
        </el-form>

        <template #footer>
            <div class="drawer-footer">
                <el-button @click="handleClose">取消</el-button>
                <el-button
                    type="primary"
                    :loading="loading"
                    @click="handleSave"
                >
                    保存
                </el-button>
            </div>
        </template>
    </el-drawer>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import type { IKnowledgeMate } from '@xyxandwxx/common';
import type { FormInstance, FormRules } from 'element-plus';

const props = withDefaults(defineProps<{
    modelValue: boolean;
    knowledge?: IKnowledgeMate | null;
    allTags?: string[];
    relatedKnowledges?: IKnowledgeMate[];
}>(), {
    knowledge: null,
    allTags: () => [],
    relatedKnowledges: () => []
});

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    'save': [data: any];
    'navigate': [id: string];
}>();

const visible = computed({
    get: () => props.modelValue,
    set: (val) => emit('update:modelValue', val)
});

const formRef = ref<FormInstance>();
const loading = ref(false);
const activeTab = ref('basic');

const isEditMode = computed(() => !!props.knowledge);

const documentTypeLabel = computed(() => {
    const map = {
        url: 'URL',
        file: '文件',
        text: '文本'
    };
    return map[formData.value.documentType] || '';
});

const formData = ref({
    name: '',
    description: '',
    tags: [] as string[],
    documentType: 'text' as 'url' | 'file' | 'text',
    documentUrl: '',
    content: ''
});

const rules: FormRules = {
    name: [
        { required: true, message: '请输入知识名称', trigger: 'blur' }
    ],
    documentUrl: [
        {
            validator: (rule, value, callback) => {
                if (formData.value.documentType === 'url' && !value) {
                    callback(new Error('请输入文档 URL'));
                } else if (formData.value.documentType === 'url') {
                    try {
                        new URL(value);
                        callback();
                    } catch {
                        callback(new Error('请输入有效的 URL'));
                    }
                } else {
                    callback();
                }
            },
            trigger: 'blur'
        }
    ]
};

watch(() => props.knowledge, (newVal) => {
    if (newVal) {
        formData.value = {
            name: newVal.name,
            description: newVal.description,
            tags: [...newVal.tags],
            documentType: (newVal as any).documentType || 'text',
            documentUrl: newVal.documentUrl,
            content: (newVal as any).documentType === 'text' ? newVal.documentUrl : ''
        };
    } else {
        // 新建模式，重置表单
        formData.value = {
            name: '',
            description: '',
            tags: [],
            documentType: 'text',
            documentUrl: '',
            content: ''
        };
    }
}, { immediate: true });

const handleSave = async () => {
    if (!formRef.value) return;

    try {
        await formRef.value.validate();

        const saveData: any = {
            name: formData.value.name,
            description: formData.value.description,
            tags: formData.value.tags,
            documentType: formData.value.documentType,
            documentUrl: formData.value.documentType === 'text'
                ? formData.value.content
                : formData.value.documentUrl,
            content: formData.value.content
        };

        if (isEditMode.value && props.knowledge) {
            saveData.id = props.knowledge.id;
        }

        emit('save', saveData);
    } catch (error) {
        console.error('Form validation failed:', error);
    }
};

const handleClose = () => {
    formRef.value?.resetFields();
    visible.value = false;
};

defineExpose({
    setLoading: (val: boolean) => {
        loading.value = val;
    }
});
</script>

<style scoped>
.editor-tabs {
    height: calc(100vh - 200px);
}

:deep(.el-tabs__content) {
    height: calc(100% - 55px);
    overflow-y: auto;
}

.content-editor {
    padding: 16px 0;
}

.content-readonly {
    padding: 40px 0;
}

.related-list {
    padding: 16px 0;
}

.related-item {
    padding: 16px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.2s;
    margin-bottom: 12px;
}

.related-item:hover {
    border-color: #409eff;
    background-color: #f0f9ff;
}

.related-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
}

.related-name {
    font-size: 16px;
    font-weight: 600;
}

.related-tag {
    margin-left: 4px;
}

.related-description {
    color: #606266;
    font-size: 14px;
    margin: 0;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

.drawer-footer {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
}
</style>
