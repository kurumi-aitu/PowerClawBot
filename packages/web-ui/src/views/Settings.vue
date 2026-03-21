<template>
  <div class="settings-container">
    <el-tabs v-model="activeTab" class="settings-tabs">
      <el-tab-pane label="个人设置" name="personal">
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span>个人设置</span>
            </div>
          </template>
          <el-form :model="personalForm" label-width="120px">
            <el-form-item label="用户名">
              <el-input v-model="personalForm.username" placeholder="请输入用户名" />
            </el-form-item>
            <el-form-item label="邮箱">
              <el-input v-model="personalForm.email" placeholder="请输入邮箱" />
            </el-form-item>
            <el-form-item label="语言">
              <el-select v-model="personalForm.language" placeholder="请选择语言">
                <el-option label="简体中文" value="zh-CN" />
                <el-option label="English" value="en-US" />
              </el-select>
            </el-form-item>
            <el-form-item label="主题">
              <el-radio-group v-model="personalForm.theme">
                <el-radio label="light">浅色</el-radio>
                <el-radio label="dark">深色</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="savePersonalSettings">保存</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-tab-pane>
      
      <el-tab-pane label="系统设置" name="system">
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span>系统设置</span>
            </div>
          </template>
          <el-form :model="systemForm" label-width="120px">
            <el-form-item label="API 地址">
              <el-input v-model="systemForm.apiUrl" placeholder="请输入 API 地址" />
            </el-form-item>
            <el-form-item label="超时时间">
              <el-input-number v-model="systemForm.timeout" :min="1" :max="300" />
              <span style="margin-left: 8px">秒</span>
            </el-form-item>
            <el-form-item label="日志级别">
              <el-select v-model="systemForm.logLevel" placeholder="请选择日志级别">
                <el-option label="Debug" value="debug" />
                <el-option label="Info" value="info" />
                <el-option label="Warn" value="warn" />
                <el-option label="Error" value="error" />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="saveSystemSettings">保存</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-tab-pane>
      
      <el-tab-pane label="高级设置" name="advanced">
        <el-card class="settings-card">
          <template #header>
            <div class="card-header">
              <span>高级设置</span>
            </div>
          </template>
          <el-form :model="advancedForm" label-width="120px">
            <el-form-item label="启用调试模式">
              <el-switch v-model="advancedForm.debugMode" />
            </el-form-item>
            <el-form-item label="启用性能监控">
              <el-switch v-model="advancedForm.performanceMonitor" />
            </el-form-item>
            <el-form-item label="缓存大小">
              <el-input-number v-model="advancedForm.cacheSize" :min="1" :max="1024" />
              <span style="margin-left: 8px">MB</span>
            </el-form-item>
            <el-form-item label="并发请求数">
              <el-input-number v-model="advancedForm.maxConcurrentRequests" :min="1" :max="10" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="saveAdvancedSettings">保存</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'

const activeTab = ref('personal')

const personalForm = ref({
  username: '',
  email: '',
  language: 'zh-CN',
  theme: 'light'
})

const systemForm = ref({
  apiUrl: 'http://localhost:3001',
  timeout: 30,
  logLevel: 'info'
})

const advancedForm = ref({
  debugMode: false,
  performanceMonitor: true,
  cacheSize: 100,
  maxConcurrentRequests: 5
})

function savePersonalSettings() {
  localStorage.setItem('personalSettings', JSON.stringify(personalForm.value))
  ElMessage.success('个人设置已保存')
}

function saveSystemSettings() {
  localStorage.setItem('systemSettings', JSON.stringify(systemForm.value))
  ElMessage.success('系统设置已保存')
}

function saveAdvancedSettings() {
  localStorage.setItem('advancedSettings', JSON.stringify(advancedForm.value))
  ElMessage.success('高级设置已保存')
}
</script>

<style scoped lang="scss">
.settings-container {
  .settings-tabs {
    :deep(.el-tabs__content) {
      padding: 20px 0;
    }
  }
  
  .settings-card {
    max-width: 800px;
    
    .card-header {
      font-size: 16px;
      font-weight: 600;
    }
  }
}
</style>
