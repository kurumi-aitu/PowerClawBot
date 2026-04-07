<template>
  <div class="skills-container">
    <div class="skills-header">
      <h3>{{ t('skills.list') }}</h3>
      <el-button type="primary" size="default">
        <el-icon><Plus /></el-icon>
        {{ t('skills.create') }}
      </el-button>
    </div>

    <el-scrollbar class="skills-content">
      <div class="config-grid">
        <el-card
          v-for="skill in skills"
          :key="skill.name"
          class="skill-card"
          :class="{ 'is-disabled': skill.isEnabled === false }"
          shadow="hover"
        >
          <div class="card-header">
            <div class="card-info">
              <div class="card-icon">
                <el-icon><MagicStick /></el-icon>
              </div>
              <div class="card-text">
                <h4 class="card-title">{{ skill.name }}</h4>
                <p class="card-description">{{ skill.describe }}</p>
                <el-tag v-if="skill.global" size="small" type="success" style="margin-top: 8px;">
                  {{ t('skills.global') }}
                </el-tag>
              </div>
            </div>
            <el-switch
              :model-value="skill.isEnabled !== false"
              @change="(value: boolean) => toggleSkillEnabled(skill.name, value)"
            />
          </div>
        </el-card>
      </div>
    </el-scrollbar>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { ElMessage } from 'element-plus';
import { Plus, MagicStick } from '@element-plus/icons-vue';
import { skillsApi } from '../../api/skills.js';
import type { ISkill } from '@xyxandwxx/common';

const { t } = useI18n();
const skills = ref<ISkill[]>([]);

onMounted(async () => {
  await loadSkills();
});

const loadSkills = async () => {
  try {
    const res = await skillsApi.getAll();
    if (res.success && res.data) {
      skills.value = res.data;
    }
  } catch (error) {
    console.error('Failed to load skills:', error);
    ElMessage.error(t('common.error'));
  }
};

const toggleSkillEnabled = async (name: string, enabled: boolean) => {
  try {
    const res = await skillsApi.disable(name, !enabled);
    if (res.success) {
      ElMessage.success(t(enabled ? 'skills.enabled_success' : 'skills.disabled_success'));
      await loadSkills();
    }
  } catch (error) {
    console.error('Failed to toggle skill:', error);
    ElMessage.error(t('common.error'));
  }
};
</script>

<style scoped>
.skills-container {
  padding: 24px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.skills-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.skills-header h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.skills-content {
  flex: 1;
  overflow-y: auto;
}

.config-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
}

.skill-card {
  transition: all 0.3s ease;
  border: 2px solid transparent;
}

.skill-card:hover {
  transform: translateY(-2px);
}

.skill-card.is-disabled {
  opacity: 0.5;
}

.skill-card.is-disabled .card-title {
  text-decoration: line-through;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.card-info {
  display: flex;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.card-icon {
  font-size: 24px;
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.card-text {
  flex: 1;
  min-width: 0;
}

.card-title {
  margin: 0 0 4px 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-description {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
