<template>
  <div class="overview-container">
    <el-row :gutter="20">
      <el-col :span="6">
        <el-card class="stat-card">
          <div class="stat-content">
            <div class="stat-icon" style="background-color: #409eff">
              <el-icon :size="32" color="#ffffff"><DataAnalysis /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.totalUsageCount }}</div>
              <div class="stat-label">总使用次数</div>
            </div>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="6">
        <el-card class="stat-card">
          <div class="stat-content">
            <div class="stat-icon" style="background-color: #67c23a">
              <el-icon :size="32" color="#ffffff"><Clock /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ formatTime(stats.totalUsageTime) }}</div>
              <div class="stat-label">总使用时间</div>
            </div>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="6">
        <el-card class="stat-card">
          <div class="stat-content">
            <div class="stat-icon" style="background-color: #e6a23c">
              <el-icon :size="32" color="#ffffff"><Coin /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.tokenUsage.toLocaleString() }}</div>
              <div class="stat-label">Token 使用量</div>
            </div>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="6">
        <el-card class="stat-card">
          <div class="stat-content">
            <div class="stat-icon" style="background-color: #f56c6c">
              <el-icon :size="32" color="#ffffff"><TrendCharts /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ Object.keys(stats.modelUsage).length }}</div>
              <div class="stat-label">模型数量</div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
    
    <el-row :gutter="20" style="margin-top: 20px">
      <el-col :span="16">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>使用趋势</span>
              <el-select v-model="trendDays" @change="loadTrendData" style="width: 120px">
                <el-option label="7天" :value="7" />
                <el-option label="14天" :value="14" />
                <el-option label="30天" :value="30" />
              </el-select>
            </div>
          </template>
          <div class="trend-chart">
            <div
              v-for="(item, index) in trendData"
              :key="index"
              class="trend-bar"
              :style="{ height: `${(item.count / maxTrendCount) * 100}%` }"
            >
              <el-tooltip :content="`${item.date}: ${item.count}次`" placement="top">
                <div class="bar-content" />
              </el-tooltip>
            </div>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="8">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>模型使用分布</span>
            </div>
          </template>
          <div class="model-usage">
            <div
              v-for="(count, model) in stats.modelUsage"
              :key="model"
              class="model-item"
            >
              <div class="model-name">{{ model }}</div>
              <div class="model-count">{{ count }}次</div>
            </div>
            <div v-if="Object.keys(stats.modelUsage).length === 0" class="empty-state">
              暂无数据
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
    
    <el-row style="margin-top: 20px">
      <el-col :span="24">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>最近使用记录</span>
              <el-button type="primary" :icon="Refresh" @click="loadRecentUsage">刷新</el-button>
            </div>
          </template>
          <el-table :data="recentUsage" stripe>
            <el-table-column prop="timestamp" label="时间" width="180">
              <template #default="{ row }">
                {{ formatDateTime(row.timestamp) }}
              </template>
            </el-table-column>
            <el-table-column prop="action" label="操作" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import api from '@/services/api'
import {
  DataAnalysis,
  Clock,
  Coin,
  TrendCharts,
  Refresh
} from '@element-plus/icons-vue'

interface UsageStats {
  totalUsageCount: number
  totalUsageTime: number
  recentUsage: Array<{
    timestamp: number
    action: string
  }>
  tokenUsage: number
  modelUsage: Record<string, number>
}

interface TrendData {
  date: string
  count: number
}

const stats = ref<UsageStats>({
  totalUsageCount: 0,
  totalUsageTime: 0,
  recentUsage: [],
  tokenUsage: 0,
  modelUsage: {}
})

const trendData = ref<TrendData[]>([])
const recentUsage = ref<Array<{ timestamp: number; action: string }>>([])
const trendDays = ref(7)

const maxTrendCount = computed(() => {
  return Math.max(...trendData.value.map(item => item.count), 1)
})

onMounted(() => {
  loadStats()
  loadTrendData()
  loadRecentUsage()
})

async function loadStats() {
  try {
    const response = await api.get('/overview/stats')
    stats.value = response.stats || stats.value
  } catch (error) {
    console.error('Failed to load stats:', error)
  }
}

async function loadTrendData() {
  try {
    const response = await api.get('/overview/trend', {
      params: { days: trendDays.value }
    })
    trendData.value = response.trend || []
  } catch (error) {
    console.error('Failed to load trend data:', error)
  }
}

async function loadRecentUsage() {
  try {
    const response = await api.get('/overview/recent', {
      params: { limit: 10 }
    })
    recentUsage.value = response.recentUsage || []
  } catch (error) {
    console.error('Failed to load recent usage:', error)
  }
}

function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  
  if (hours > 0) {
    return `${hours}小时${minutes}分`
  } else if (minutes > 0) {
    return `${minutes}分${secs}秒`
  } else {
    return `${secs}秒`
  }
}

function formatDateTime(timestamp: number) {
  return new Date(timestamp).toLocaleString('zh-CN')
}
</script>

<style scoped lang="scss">
.overview-container {
  .stat-card {
    .stat-content {
      display: flex;
      align-items: center;
      gap: 16px;
      
      .stat-icon {
        width: 60px;
        height: 60px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      
      .stat-info {
        flex: 1;
        
        .stat-value {
          font-size: 24px;
          font-weight: 600;
          color: #303133;
          margin-bottom: 4px;
        }
        
        .stat-label {
          font-size: 14px;
          color: #909399;
        }
      }
    }
  }
  
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 600;
  }
  
  .trend-chart {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    height: 200px;
    padding: 20px 0;
    
    .trend-bar {
      flex: 1;
      min-height: 4px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 4px 4px 0 0;
      transition: height 0.3s ease;
      cursor: pointer;
      
      &:hover {
        opacity: 0.8;
      }
      
      .bar-content {
        width: 100%;
        height: 100%;
      }
    }
  }
  
  .model-usage {
    display: flex;
    flex-direction: column;
    gap: 12px;
    
    .model-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px;
      background-color: #f5f7fa;
      border-radius: 8px;
      
      .model-name {
        font-weight: 500;
      }
      
      .model-count {
        color: #909399;
      }
    }
    
    .empty-state {
      text-align: center;
      color: #909399;
      padding: 40px 0;
    }
  }
}
</style>
