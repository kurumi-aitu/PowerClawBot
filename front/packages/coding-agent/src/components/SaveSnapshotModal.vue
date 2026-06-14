<script setup lang="ts">
import { ref, watch } from 'vue'
import { FolderChecked } from '@element-plus/icons-vue'
import type { Snapshot } from '../api/codingAgent'

const props = defineProps<{
  isOpen: boolean
  snapshots: Snapshot[]
}>()

const emit = defineEmits<{
  close: []
  save: [name: string, desc: string]
}>()

const versionName = ref('')
const versionDesc = ref('')
const versionError = ref('')

// 解析版本号 (v1.2.3 -> [1, 2, 3])
const parseVersion = (version: string): [number, number, number] | null => {
  const match = version.match(/^v(\d+)\.(\d+)\.(\d+)$/)
  if (!match) return null
  return [parseInt(match[1]), parseInt(match[2]), parseInt(match[3])]
}

// 获取最新版本号
const getLatestVersion = (): string => {
  if (!props.snapshots || props.snapshots.length === 0) {
    return 'v0.0.0'
  }

  let latest: [number, number, number] = [0, 0, 0]
  for (const snapshot of props.snapshots) {
    const version = parseVersion(snapshot.name)
    if (version) {
      if (version[0] > latest[0] ||
          (version[0] === latest[0] && version[1] > latest[1]) ||
          (version[0] === latest[0] && version[1] === latest[1] && version[2] > latest[2])) {
        latest = version
      }
    }
  }

  return `v${latest[0]}.${latest[1]}.${latest[2]}`
}

// 递增版本号
const incrementVersion = (version: string): string => {
  const parsed = parseVersion(version)
  if (!parsed) return 'v0.0.1'

  let [major, minor, patch] = parsed
  patch++
  if (patch > 99) {
    patch = 0
    minor++
    if (minor > 99) {
      minor = 0
      major++
      if (major > 99) {
        major = 99
        minor = 99
        patch = 99
      }
    }
  }

  return `v${major}.${minor}.${patch}`
}

// 验证版本号格式
const validateVersion = (version: string): boolean => {
  if (!version) {
    versionError.value = '版本号不能为空'
    return false
  }

  const match = version.match(/^v(\d+)\.(\d+)\.(\d+)$/)
  if (!match) {
    versionError.value = '版本号格式必须是 vxx.xx.xx（如 v1.0.0）'
    return false
  }

  const major = parseInt(match[1])
  const minor = parseInt(match[2])
  const patch = parseInt(match[3])

  if (major > 99 || minor > 99 || patch > 99) {
    versionError.value = '每个版本号最大不能超过 99'
    return false
  }

  versionError.value = ''
  return true
}

// 监听弹窗打开，设置默认版本号
watch(() => props.isOpen, (isOpen) => {
  if (isOpen) {
    const latest = getLatestVersion()
    versionName.value = incrementVersion(latest)
    versionDesc.value = ''
    versionError.value = ''
  }
})

const handleSubmit = () => {
  if (!validateVersion(versionName.value)) return
  if (!versionDesc.value.trim()) return

  emit('save', versionName.value.trim(), versionDesc.value.trim())
  versionName.value = ''
  versionDesc.value = ''
}

const handleClose = () => {
  versionName.value = ''
  versionDesc.value = ''
  versionError.value = ''
  emit('close')
}
</script>

<template>
  <el-dialog
    :model-value="isOpen"
    @update:model-value="handleClose"
    title="保存当前版本快照"
    width="400px"
    :close-on-click-modal="false"
    class="save-modal"
  >
    <template #header>
      <div class="save-modal__header">
        <el-icon color="#3b82f6"><FolderChecked /></el-icon>
        <span>保存当前版本快照</span>
      </div>
    </template>

    <el-form @submit.prevent="handleSubmit" label-position="top">
      <el-form-item label="版本号" required :error="versionError">
        <el-input
          v-model="versionName"
          placeholder="v1.0.0"
          autofocus
          @blur="validateVersion(versionName)"
        />
        <div class="save-modal__hint">格式：vxx.xx.xx（如 v1.0.0），每个版本号最大 99</div>
      </el-form-item>

      <el-form-item label="版本描述" required>
        <el-input
          v-model="versionDesc"
          type="textarea"
          :rows="3"
          placeholder="简要描述此版本修改了哪些内容..."
          resize="none"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button
        type="primary"
        :disabled="!versionName.trim() || !versionDesc.trim() || !!versionError"
        @click="handleSubmit"
      >
        保存快照
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.save-modal__header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.save-modal__hint {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
