// 消息类型
export interface Message {
  id: number
  role: 'user' | 'ai'
  content: string
  time: string
  hasArtifact?: boolean
  artifactTitle?: string
}

// 版本快照类型
export interface Version {
  id: string
  name: string
  desc: string
  time: string
  active: boolean
  code: string
}
