import { ChatProvider } from '@/context/ChatContext'
import MainLayout from '@/commonts/layout/MainLayout'

export default function App() {
  return (
    <ChatProvider>
      <MainLayout />
    </ChatProvider>
  )
}
