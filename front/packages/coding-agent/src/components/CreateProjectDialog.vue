<script setup lang="ts">
import { ref } from 'vue'

const visible = defineModel<boolean>('visible', { default: false })

const emit = defineEmits<{
  (e: 'confirm', name: string, description: string): void
}>()

const name = ref('')
const description = ref('')

const handleConfirm = () => {
  if (!name.value.trim()) return
  emit('confirm', name.value.trim(), description.value.trim())
  name.value = ''
  description.value = ''
  visible.value = false
}

const handleCancel = () => {
  name.value = ''
  description.value = ''
  visible.value = false
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="新建项目"
    width="480px"
    :close-on-click-modal="false"
    @close="handleCancel"
  >
    <el-form label-position="top">
      <el-form-item label="项目名称" required>
        <el-input
          v-model="name"
          placeholder="请输入项目名称"
          maxlength="50"
          show-word-limit
        />
      </el-form-item>
      <el-form-item label="项目描述">
        <el-input
          v-model="description"
          type="textarea"
          placeholder="请输入项目描述（可选）"
          :rows="3"
          maxlength="200"
          show-word-limit
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" :disabled="!name.trim()" @click="handleConfirm">
        确认创建
      </el-button>
    </template>
  </el-dialog>
</template>
