<template>
  <el-dialog
    v-model="visible"
    :title="isEditMode ? '编辑MCP服务' : '添加MCP服务'"
    width="900px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <el-tabs v-model="activeTab" class="mcp-tabs">
      <!-- 简化配置 -->
      <el-tab-pane label="简化配置" name="simple">
        <div class="simple-config">
          <el-alert
            title="支持两种格式"
            type="info"
            :closable="false"
            class="mb-4"
          >
            <template #default>
              <div>
                <div><b>格式一（mcpServers 包装）：</b></div>
                <pre class="format-example">{"mcpServers": {"服务名": {"id": "唯一ID", "type": "streamable_http", "url": "..."}}}</pre>
                <div><b>格式二（直接配置）：</b></div>
                <pre class="format-example">{"id": "唯一ID", "name": "服务名", "type": "streamable_http", "url": "..."}</pre>
              </div>
            </template>
          </el-alert>
          <el-input
            v-model="jsonInput"
            type="textarea"
            :rows="12"
            placeholder='粘贴 JSON 配置...'
            class="json-input"
          />
          <el-button
            type="primary"
            @click="parseJsonConfig"
            class="mt-3"
          >
            解析并填充到详细配置
          </el-button>
        </div>
      </el-tab-pane>

      <!-- 详细配置 -->
      <el-tab-pane label="详细配置" name="detailed">
        <el-form
          ref="formRef"
          :model="formData"
          :rules="formRules"
          label-width="130px"
          class="mcp-form"
        >
          <el-form-item label="服务ID" prop="id">
            <el-input
              v-model="formData.id"
              placeholder="全局唯一标识，例如: my-mcp-service-001"
              :disabled="isEditMode"
            />
          </el-form-item>

          <el-form-item label="服务名称" prop="name">
            <el-input
              v-model="formData.name"
              placeholder="输入MCP服务名称"
              :disabled="isEditMode"
            />
          </el-form-item>

          <el-form-item label="服务描述" prop="describe">
            <el-input
              v-model="formData.describe"
              placeholder="输入服务描述（可选）"
            />
          </el-form-item>

          <el-form-item label="传输类型" prop="transportType">
            <el-select
              v-model="formData.transportType"
              placeholder="选择传输类型"
              @change="onTransportTypeChange"
            >
              <el-option label="STDIO" value="stdio" />
              <el-option label="HTTP" value="http" />
              <el-option label="Streamable HTTP" value="streamable_http" />
              <el-option label="SSE" value="sse" />
              <el-option label="WebSocket" value="websocket" />
            </el-select>
          </el-form-item>

          <el-form-item label="依赖环境" prop="dependency">
            <el-select
              v-model="formData.dependency"
              placeholder="选择依赖环境（可选）"
              clearable
            >
              <el-option label="Python" value="python" />
              <el-option label="Node.js" value="node" />
            </el-select>
          </el-form-item>

          <el-form-item
            v-if="formData.dependency"
            label="版本"
            prop="version"
          >
            <el-input
              v-model="formData.version"
              placeholder="输入版本号（可选）"
            />
          </el-form-item>

          <!-- STDIO 特有字段 -->
          <template v-if="formData.transportType === 'stdio'">
            <el-form-item label="命令" prop="command">
              <el-input
                v-model="formData.command"
                placeholder="例如: node 或 python"
              />
            </el-form-item>

            <el-form-item label="命令参数" prop="args">
              <el-input
                v-model="argsInput"
                type="textarea"
                :rows="3"
                placeholder='每行一个参数，或JSON数组格式: ["arg1", "arg2"]'
              />
            </el-form-item>

            <el-form-item label="使用Shell">
              <el-switch v-model="formData.shell" />
            </el-form-item>
          </template>

          <!-- HTTP/SSE/WebSocket 特有字段 -->
          <template v-else>
            <el-form-item label="URL" prop="url">
              <el-input
                v-model="formData.url"
                placeholder="输入服务URL"
              />
            </el-form-item>

            <el-form-item label="超时时间(ms)" prop="timeout">
              <el-input-number
                v-model="formData.timeout"
                :min="1000"
                :step="1000"
              />
            </el-form-item>

          </template>

          <el-form-item label="环境变量">
            <div class="env-editor-wrapper">
              <JsonEditor
                v-model="envInput"
                :rows="3"
                placeholder='JSON格式: {"KEY": "value"}'
                class="env-editor"
              />
              <el-button
                class="fullscreen-btn"
                :icon="FullScreen"
                @click="envFullscreenVisible = true"
                title="全屏编辑"
              />
            </div>
          </el-form-item>
        </el-form>
      </el-tab-pane>
    </el-tabs>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button
        type="primary"
        :loading="submitting"
        @click="handleSubmit"
      >
        {{ isEditMode ? '更新' : '添加' }}
      </el-button>
    </template>
  </el-dialog>

  <!-- 环境变量全屏编辑对话框 -->
  <el-dialog
    v-model="envFullscreenVisible"
    title="编辑环境变量"
    fullscreen
    :close-on-click-modal="false"
  >
    <div class="fullscreen-env-editor">
      <JsonEditor
        v-model="envInput"
        :rows="20"
        placeholder='JSON格式: {"KEY": "value", "TOKEN": "xxx"}'
      />
    </div>
    <template #footer>
      <el-button @click="envFullscreenVisible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { ElMessage } from 'element-plus';
import type { FormInstance, FormRules } from 'element-plus';
import { FullScreen } from '@element-plus/icons-vue';
import { mcpsApi } from '../../../api/index.js';
import type { MCPClientConfig } from '@xyxandwxx/agent-chat';
import JsonEditor from '@/components/JsonEditor.vue';

interface Props {
  modelValue: boolean;
  editService?: {
    name: string;
    config: MCPClientConfig;
  };
}

const props = defineProps<Props>();
const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'success': [];
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

const isEditMode = computed(() => !!props.editService);
const activeTab = ref('detailed');
const jsonInput = ref('');
const argsInput = ref('');
const envInput = ref('');
const submitting = ref(false);
const formRef = ref<FormInstance>();
const envFullscreenVisible = ref(false);

const formData = ref<MCPClientConfig>({
  id: '',
  name: '',
  describe: '',
  transportType: 'http' as any,
  dependency: undefined,
  version: undefined,
  command: undefined,
  args: undefined,
  url: undefined,
  timeout: 10000,
  shell: false,
  env: undefined
});

const formRules: FormRules = {
  id: [
    { required: true, message: '请输入服务ID', trigger: 'blur' }
  ],
  name: [
    { required: true, message: '请输入服务名称', trigger: 'blur' }
  ],
  transportType: [
    { required: true, message: '请选择传输类型', trigger: 'change' }
  ],
  command: [
    { required: true, message: '请输入命令', trigger: 'blur' }
  ],
  url: [
    { required: true, message: '请输入URL', trigger: 'blur' }
  ]
};

watch(() => props.editService, (service) => {
  if (service) {
    formData.value = { ...service.config };
    if (service.config.args) {
      argsInput.value = JSON.stringify(service.config.args, null, 2);
    }
    if (service.config.env) {
      envInput.value = JSON.stringify(service.config.env, null, 2);
    }
  }
}, { immediate: true });

const onTransportTypeChange = () => {
  if (formData.value.transportType === 'stdio') {
    formData.value.url = undefined;
    formData.value.timeout = undefined;
  } else {
    formData.value.command = undefined;
    formData.value.args = undefined;
    formData.value.shell = false;
    formData.value.timeout = formData.value.timeout || 10000;
  }
};

// 类型映射
const typeMapping: Record<string, string> = {
  streamable_http: 'streamable_http',
  http: 'http',
  sse: 'sse',
  websocket: 'websocket',
  stdio: 'stdio',
};

// 从原始 config 对象填充表单
function fillFormFromRawConfig(name: string, config: Record<string, any>) {
  formData.value.name = name;
  formData.value.id = config.id || '';
  formData.value.describe = config.describe || '';
  formData.value.transportType = typeMapping[config.type] || config.transportType || 'http';

  if (config.url) formData.value.url = config.url;
  if (config.command) formData.value.command = config.command;
  if (config.args) argsInput.value = JSON.stringify(config.args, null, 2);
  // 将 headers 合并到 env（headers 同名 key 覆盖 env）
  const parsedEnv: Record<string, string> = config.env || {};
  const parsedHeaders: Record<string, string> = config.headers || {};
  const mergedEnv = { ...parsedEnv, ...parsedHeaders };
  if (Object.keys(mergedEnv).length > 0) {
    envInput.value = JSON.stringify(mergedEnv, null, 2);
  }
  if (config.timeout) formData.value.timeout = config.timeout;
  if (config.shell !== undefined) formData.value.shell = config.shell;
  if (config.dependency) formData.value.dependency = config.dependency;
  if (config.version && config.version !== null) formData.value.version = config.version;
}

const parseJsonConfig = () => {
  try {
    const parsed = JSON.parse(jsonInput.value);

    // 格式一：{ "mcpServers": { "服务名": { ...config } } }
    if (parsed.mcpServers && typeof parsed.mcpServers === 'object') {
      const firstKey = Object.keys(parsed.mcpServers)[0];
      if (!firstKey) {
        ElMessage.error('mcpServers 配置为空');
        return;
      }
      fillFormFromRawConfig(firstKey, parsed.mcpServers[firstKey]);
      activeTab.value = 'detailed';
      ElMessage.success('JSON配置解析成功，请确认详细配置');
      return;
    }

    // 格式二：{ "id": "...", "name": "...", ...config }
    if (parsed.name && parsed.id) {
      fillFormFromRawConfig(parsed.name, parsed);
      activeTab.value = 'detailed';
      ElMessage.success('JSON配置解析成功，请确认详细配置');
      return;
    }

    ElMessage.error('无法识别的 JSON 格式，请检查是否包含 mcpServers 或 name/id 字段');
  } catch {
    ElMessage.error('JSON格式错误，请检查');
  }
};

const handleSubmit = async () => {
  if (!formRef.value) return;

  await formRef.value.validate(async (valid) => {
    if (!valid) return;

    submitting.value = true;

    try {
      let args: string[] | undefined;
      let env: Record<string, string> | undefined;

      if (argsInput.value.trim()) {
        try {
          const parsed = JSON.parse(argsInput.value);
          args = Array.isArray(parsed) ? parsed : argsInput.value.split('\n').filter(Boolean);
        } catch {
          args = argsInput.value.split('\n').filter(Boolean);
        }
      }

      if (envInput.value.trim()) {
        env = JSON.parse(envInput.value);
      }

      const config: MCPClientConfig = {
        ...formData.value,
        args,
        env
      };

      if (config.transportType === 'stdio') {
        delete config.url;
        delete config.timeout;
      } else {
        delete config.command;
        delete config.args;
        delete config.shell;
      }

      if (!config.dependency) {
        delete config.dependency;
        delete config.version;
      }

      if (isEditMode.value) {
        const res = await mcpsApi.update(formData.value.name, config);
        if (res.success) {
          ElMessage.success(res.warning || '更新成功');
        } else {
          ElMessage.error(res.error || '更新失败');
          submitting.value = false;
          return;
        }
      } else {
        const res = await mcpsApi.create(config);
        if (res.success) {
          ElMessage.success(res.warning || res.message || '添加成功');
        } else {
          ElMessage.error(res.error || '添加失败');
          submitting.value = false;
          return;
        }
      }

      emit('success');
      handleClose();
    } catch (error: any) {
      ElMessage.error(error.message || '操作失败');
    } finally {
      submitting.value = false;
    }
  });
};

const handleClose = () => {
  visible.value = false;
  formRef.value?.resetFields();
  activeTab.value = 'detailed';
  jsonInput.value = '';
  argsInput.value = '';
  envInput.value = '';
  formData.value = {
    id: '',
    name: '',
    describe: '',
    transportType: 'http' as any,
    dependency: undefined,
    version: undefined,
    command: undefined,
    args: undefined,
    url: undefined,
    timeout: 10000,
    shell: false,
    env: undefined
  };
};
</script>

<style scoped>
.mcp-tabs {
  min-height: 400px;
}

.simple-config {
  padding: 20px 0;
}

.json-input :deep(.el-textarea__inner) {
  font-family: 'Courier New', Consolas, monospace;
  font-size: 13px;
}

.mcp-form {
  max-height: 500px;
  overflow-y: auto;
  padding-right: 10px;
}

.mb-4 {
  margin-bottom: 16px;
}

.mt-3 {
  margin-top: 12px;
}

.format-example {
  font-size: 12px;
  background: #f5f7fa;
  padding: 4px 8px;
  border-radius: 4px;
  margin: 4px 0 8px;
  white-space: pre-wrap;
  word-break: break-all;
}

/* 环境变量编辑器样式 */
.env-editor-wrapper {
  display: flex;
  gap: 8px;
  width: 100%;
}

.env-editor {
  flex: 1;
}

.fullscreen-btn {
  flex-shrink: 0;
  align-self: flex-start;
}

.fullscreen-env-editor {
  height: calc(100vh - 150px);
}
</style>
