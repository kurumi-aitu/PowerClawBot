<script setup lang="ts">
import { ref } from 'vue'
import { FolderChecked } from '@element-plus/icons-vue'

defineProps<{
  isOpen: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [name: string, desc: string]
}>()

const versionName = ref('')
const versionDesc = ref('')

const handleSubmit = () => {
  if (!versionName.value.trim()) return
  emit('save', versionName.value.trim(), versionDesc.value.trim())
  versionName.value = ''
  versionDesc.value = ''
}

const handleClose = () => {
  versionName.value = ''
  versionDesc.value = ''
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
      <el-form-item label="版本名称" required>
        <el-input
          v-model="versionName"
          placeholder="例如：v1.2 - 新增动画效果"
          autofocus
        />
      </el-form-item>

      <el-form-item label="版本描述（可选）">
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
        :disabled="!versionName.trim()"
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
</style>
