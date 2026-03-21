import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/services/api'

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
}

export const useChatStore = defineStore('chat', () => {
  const messages = ref<ChatMessage[]>([])
  const loading = ref(false)
  const currentAgent = ref<string>('')

  const messageCount = computed(() => messages.value.length)

  async function sendMessage(content: string) {
    if (!content.trim()) return

    loading.value = true
    try {
      messages.value.push({
        role: 'user',
        content,
        timestamp: Date.now()
      })

      await api.post('/chat/send', { message: content })
    } catch (error) {
      console.error('Failed to send message:', error)
    } finally {
      loading.value = false
    }
  }

  async function loadHistory() {
    try {
      const response = await api.get('/chat/history')
      messages.value = response.history || []
    } catch (error) {
      console.error('Failed to load history:', error)
    }
  }

  async function newChat() {
    try {
      await api.post('/chat/new')
      messages.value = []
    } catch (error) {
      console.error('Failed to create new chat:', error)
    }
  }

  async function clearHistory() {
    try {
      await api.delete('/chat/history')
      messages.value = []
    } catch (error) {
      console.error('Failed to clear history:', error)
    }
  }

  return {
    messages,
    loading,
    currentAgent,
    messageCount,
    sendMessage,
    loadHistory,
    newChat,
    clearHistory
  }
})
