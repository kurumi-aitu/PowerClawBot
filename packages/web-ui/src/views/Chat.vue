<template>
  <div class="chat-container">
    <div class="chat-header">
      <div class="chat-title">AI 聊天</div>
      <div class="chat-actions">
        <el-button type="primary" :icon="Plus" @click="handleNewChat">新对话</el-button>
        <el-button :icon="Delete" @click="handleClearHistory">清空历史</el-button>
      </div>
    </div>
    
    <div class="chat-content" ref="chatContentRef">
      <div class="message-list">
        <div
          v-for="(message, index) in chatStore.messages"
          :key="index"
          :class="['message-item', message.role]"
        >
          <div class="message-avatar">
            <el-icon v-if="message.role === 'user'" :size="24"><User /></el-icon>
            <el-icon v-else :size="24"><ChatDotRound /></el-icon>
          </div>
          <div class="message-content">
            <div class="message-role">{{ message.role === 'user' ? '你' : 'AI' }}</div>
            <div class="message-text">{{ message.content }}</div>
            <div class="message-time">{{ formatTime(message.timestamp) }}</div>
          </div>
        </div>
        <div v-if="chatStore.loading" class="message-item assistant">
          <div class="message-avatar">
            <el-icon :size="24"><ChatDotRound /></el-icon>
          </div>
          <div class="message-content">
            <div class="message-role">AI</div>
            <div class="message-text">
              <el-icon class="is-loading"><Loading /></el-icon>
              思考中...
            </div>
          </div>
        </div>
      </div>
    </div>
    
    <div class="chat-input">
      <div class="input-wrapper">
        <el-input
          v-model="inputMessage"
          type="textarea"
          :rows="3"
          placeholder="输入消息..."
          @keydown.enter.ctrl="handleSend"
          :disabled="chatStore.loading"
        />
        <div class="input-actions">
          <el-upload
            :auto-upload="false"
            :show-file-list="false"
            :on-change="handleFileChange"
          >
            <el-button :icon="FolderOpened" circle />
          </el-upload>
          <el-button
            type="primary"
            :icon="Promotion"
            @click="handleSend"
            :loading="chatStore.loading"
          >
            发送
          </el-button>
        </div>
      </div>
      <div class="input-tip">按 Ctrl + Enter 发送消息</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import { useChatStore } from '@/stores/chat'
import {
  Plus,
  Delete,
  User,
  ChatDotRound,
  Loading,
  FolderOpened,
  Promotion
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

const chatStore = useChatStore()
const inputMessage = ref('')
const chatContentRef = ref<HTMLElement>()

onMounted(() => {
  chatStore.loadHistory()
})

function formatTime(timestamp: number) {
  const date = new Date(timestamp)
  return date.toLocaleString('zh-CN')
}

async function handleSend() {
  if (!inputMessage.value.trim() || chatStore.loading) return

  const message = inputMessage.value
  inputMessage.value = ''

  await chatStore.sendMessage(message)
  
  await nextTick()
  scrollToBottom()
}

function handleNewChat() {
  chatStore.newChat()
  ElMessage.success('已创建新对话')
}

function handleClearHistory() {
  chatStore.clearHistory()
  ElMessage.success('历史记录已清空')
}

function handleFileChange(file: any) {
  ElMessage.info(`已选择文件: ${file.name}`)
}

function scrollToBottom() {
  if (chatContentRef.value) {
    chatContentRef.value.scrollTop = chatContentRef.value.scrollHeight
  }
}
</script>

<style scoped lang="scss">
.chat-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  background-color: #ffffff;
  border-radius: 8px;
  box-shadow: var(--box-shadow-light);
  overflow: hidden;
  
  .chat-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 24px;
    border-bottom: 1px solid #e4e7ed;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    
    .chat-title {
      font-size: 18px;
      font-weight: 600;
      color: #ffffff;
    }
    
    .chat-actions {
      display: flex;
      gap: 12px;
    }
  }
  
  .chat-content {
    flex: 1;
    overflow-y: auto;
    padding: 24px;
    
    .message-list {
      display: flex;
      flex-direction: column;
      gap: 20px;
      
      .message-item {
        display: flex;
        gap: 12px;
        
        &.user {
          flex-direction: row-reverse;
          
          .message-content {
            align-items: flex-end;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: #ffffff;
          }
        }
        
        &.assistant {
          .message-content {
            background-color: #f5f7fa;
          }
        }
        
        .message-avatar {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          background-color: #e4e7ed;
          flex-shrink: 0;
        }
        
        .message-content {
          max-width: 70%;
          padding: 12px 16px;
          border-radius: 12px;
          
          .message-role {
            font-size: 12px;
            font-weight: 500;
            margin-bottom: 4px;
            opacity: 0.8;
          }
          
          .message-text {
            font-size: 14px;
            line-height: 1.6;
            word-break: break-word;
          }
          
          .message-time {
            font-size: 11px;
            margin-top: 8px;
            opacity: 0.6;
          }
        }
      }
    }
  }
  
  .chat-input {
    border-top: 1px solid #e4e7ed;
    padding: 16px 24px;
    background-color: #f9fafb;
    
    .input-wrapper {
      display: flex;
      flex-direction: column;
      gap: 12px;
      
      .input-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
    }
    
    .input-tip {
      font-size: 12px;
      color: #909399;
      text-align: center;
      margin-top: 8px;
    }
  }
}
</style>
