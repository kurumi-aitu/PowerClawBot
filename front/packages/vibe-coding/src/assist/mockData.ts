import type { Version } from '@/types'

// mock 代码示例
export const MOCK_CODE = `import React, { useState } from 'react';

export default function TodoApp() {
  const [todos, setTodos] = useState([
    { id: 1, text: '完成产品需求文档', completed: true },
    { id: 2, text: '与设计团队确认 UI 规范', completed: false },
    { id: 3, text: '开发响应式前端页面', completed: false }
  ]);
  const [newTodo, setNewTodo] = useState('');

  const toggleTodo = (id) => {
    setTodos(todos.map(todo =>
      todo.id === id ? { ...todo, completed: !todo.completed } : todo
    ));
  };

  const addTodo = (e) => {
    e.preventDefault();
    if (!newTodo.trim()) return;
    setTodos([...todos, { id: Date.now(), text: newTodo, completed: false }]);
    setNewTodo('');
  };

  return (
    <div className="max-w-md mx-auto mt-10 p-6 bg-white rounded-xl shadow-sm border">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">我的待办</h1>
      <form onSubmit={addTodo} className="mb-6 flex gap-2">
        <input
          type="text"
          value={newTodo}
          onChange={(e) => setNewTodo(e.target.value)}
          placeholder="添加新任务..."
          className="flex-1 px-4 py-2 border rounded-lg"
        />
        <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg">
          添加
        </button>
      </form>
      <div className="space-y-3">
        {todos.map(todo => (
          <div key={todo.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
            <input
              type="checkbox"
              checked={todo.completed}
              onChange={() => toggleTodo(todo.id)}
            />
            <span className={todo.completed ? 'line-through text-gray-400' : 'text-gray-700'}>
              {todo.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}`

// 初始版本历史
export const INITIAL_VERSIONS: Version[] = [
  {
    id: 'v2',
    name: '优化暗色模式适配',
    desc: '调整了深色背景下的对比度，修复了部分边框看不清的问题。',
    time: '11:15 AM',
    active: true,
    code: MOCK_CODE
  },
  {
    id: 'v1',
    name: '初始版本',
    desc: '生成了基础的 Todo List 界面和 React 逻辑结构。',
    time: '10:02 AM',
    active: false,
    code: MOCK_CODE
  }
]
