import { useState } from 'react'
import { Check } from 'lucide-react'

/** Preview 标签页中渲染的 Mock Todo 应用 */
export default function MockPreview() {
  const [todos, setTodos] = useState([
    { id: 1, text: '完善用户登录注册流程', completed: true },
    { id: 2, text: '实现暗色模式切换功能', completed: false },
    { id: 3, text: '优化首页加载速度 (LCP < 2.5s)', completed: false },
    { id: 4, text: '撰写 API 接口文档', completed: false }
  ])
  const [newTodo, setNewTodo] = useState('')

  const toggleTodo = (id: number) => {
    setTodos(todos.map(todo =>
      todo.id === id ? { ...todo, completed: !todo.completed } : todo
    ))
  }

  const addTodo = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTodo.trim()) return
    setTodos([...todos, { id: Date.now(), text: newTodo, completed: false }])
    setNewTodo('')
  }

  return (
    <div className="w-full h-full p-6 lg:p-10 flex flex-col items-center bg-gray-50">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-gray-800">任务清单</h1>
          <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">
            {todos.filter(t => !t.completed).length} 未完成
          </span>
        </div>

        <form onSubmit={addTodo} className="flex gap-2 mb-8">
          <input
            type="text"
            value={newTodo}
            onChange={(e) => setNewTodo(e.target.value)}
            placeholder="添加新任务..."
            className="flex-1 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
          />
          <button
            type="submit"
            className="px-5 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 transition-colors shadow-sm"
          >
            添加
          </button>
        </form>

        <div className="space-y-3">
          {todos.map(todo => (
            <div
              key={todo.id}
              className="flex items-center gap-3 p-3.5 bg-white border border-gray-100 rounded-xl hover:shadow-sm transition-all cursor-pointer group"
              onClick={() => toggleTodo(todo.id)}
            >
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                todo.completed ? 'bg-blue-500 border-blue-500' : 'border-gray-300 group-hover:border-blue-400'
              }`}>
                {todo.completed && <Check size={12} className="text-white" />}
              </div>
              <span className={`flex-1 text-sm transition-all ${
                todo.completed ? 'line-through text-gray-400' : 'text-gray-700'
              }`}>
                {todo.text}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
