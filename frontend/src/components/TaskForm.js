import React, { useState } from 'react';

function TaskForm({ tasks, onSubmit }) {
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [description, setDescription] = useState('');
  const [selectedDeps, setSelectedDeps] = useState([]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !command.trim()) {
      alert('请填写任务名和命令');
      return;
    }
    onSubmit({
      name: name.trim(),
      command: command.trim(),
      description: description.trim(),
      depends_on: selectedDeps,
    });
    setName('');
    setCommand('');
    setDescription('');
    setSelectedDeps([]);
  };

  const handleDepChange = (taskId) => {
    setSelectedDeps(prev => {
      if (prev.includes(taskId)) {
        return prev.filter(id => id !== taskId);
      }
      return [...prev, taskId];
    });
  };

  return (
    <div style={{ background: '#fff', borderRadius: '8px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
      <h3 style={{ marginTop: 0, marginBottom: '15px', color: '#333' }}>添加新任务</h3>
      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: '12px' }}>
          <label style={{ display: 'block', marginBottom: '4px', fontSize: '14px', color: '#374151', fontWeight: 500 }}>
            任务名称 *
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如: 数据预处理"
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '14px',
              boxSizing: 'border-box',
            }}
          />
        </div>
        <div style={{ marginBottom: '12px' }}>
          <label style={{ display: 'block', marginBottom: '4px', fontSize: '14px', color: '#374151', fontWeight: 500 }}>
            执行命令 *
          </label>
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="例如: echo hello && sleep 2"
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '14px',
              boxSizing: 'border-box',
              fontFamily: 'monospace',
            }}
          />
        </div>
        <div style={{ marginBottom: '12px' }}>
          <label style={{ display: 'block', marginBottom: '4px', fontSize: '14px', color: '#374151', fontWeight: 500 }}>
            描述
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="任务描述（可选）"
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '14px',
              boxSizing: 'border-box',
            }}
          />
        </div>
        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151', fontWeight: 500 }}>
            前置依赖（选择需要先完成的任务）
          </label>
          <div style={{
            maxHeight: '120px',
            overflowY: 'auto',
            border: '1px solid #e5e7eb',
            borderRadius: '6px',
            padding: '8px',
          }}>
            {tasks.length === 0 ? (
              <div style={{ color: '#9ca3af', fontSize: '13px', padding: '4px' }}>
                暂无可用任务
              </div>
            ) : (
              tasks.map(task => (
                <label key={task.id} style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '4px 6px',
                  cursor: 'pointer',
                  borderRadius: '4px',
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = '#f3f4f6'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <input
                    type="checkbox"
                    checked={selectedDeps.includes(task.id)}
                    onChange={() => handleDepChange(task.id)}
                  />
                  <span style={{ fontSize: '13px', color: '#374151' }}>{task.name}</span>
                </label>
              ))
            )}
          </div>
        </div>
        <button
          type="submit"
          style={{
            width: '100%',
            padding: '10px',
            border: 'none',
            borderRadius: '6px',
            background: '#10b981',
            color: '#fff',
            fontSize: '14px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          添加任务
        </button>
      </form>
    </div>
  );
}

export default TaskForm;
