import React from 'react';

const statusStyles = {
  pending: { bg: '#f3f4f6', color: '#4b5563', label: '等待' },
  running: { bg: '#dbeafe', color: '#1e40af', label: '运行中' },
  success: { bg: '#d1fae5', color: '#065f46', label: '成功' },
  failed: { bg: '#fee2e2', color: '#991b1b', label: '失败' },
  cancelled: { bg: '#fef3c7', color: '#92400e', label: '已取消' },
  blocked: { bg: '#ede9fe', color: '#6d28d9', label: '阻塞' },
};

function TaskTable({ tasks, onTrigger, onCancel, onDelete, onResetBlocked }) {
  return (
    <div style={{ background: '#fff', borderRadius: '8px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
      <h3 style={{ marginTop: 0, marginBottom: '15px', color: '#333' }}>任务列表</h3>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
              <th style={{ textAlign: 'left', padding: '12px 8px', color: '#374151' }}>任务名</th>
              <th style={{ textAlign: 'left', padding: '12px 8px', color: '#374151' }}>命令</th>
              <th style={{ textAlign: 'left', padding: '12px 8px', color: '#374151' }}>依赖任务</th>
              <th style={{ textAlign: 'left', padding: '12px 8px', color: '#374151' }}>状态</th>
              <th style={{ textAlign: 'left', padding: '12px 8px', color: '#374151' }}>重试</th>
              <th style={{ textAlign: 'left', padding: '12px 8px', color: '#374151' }}>创建时间</th>
              <th style={{ textAlign: 'left', padding: '12px 8px', color: '#374151' }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {tasks.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '30px', textAlign: 'center', color: '#9ca3af' }}>
                  暂无任务，请添加新任务
                </td>
              </tr>
            ) : (
              tasks.map(task => {
                const style = statusStyles[task.status] || statusStyles.pending;
                return (
                  <tr key={task.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '12px 8px' }}>
                      <div style={{ fontWeight: 500, color: '#111827' }}>{task.name}</div>
                      {task.description && (
                        <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '2px' }}>
                          {task.description}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <code style={{
                        background: '#f3f4f6',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '12px',
                        color: '#374151',
                      }}>
                        {task.command.length > 30 ? task.command.substring(0, 30) + '...' : task.command}
                      </code>
                    </td>
                    <td style={{ padding: '12px 8px', color: '#6b7280' }}>
                      {task.depends_on && task.depends_on.length > 0
                        ? task.depends_on.map(depId => {
                            const depTask = tasks.find(t => t.id === depId);
                            return depTask ? depTask.name : depId;
                          }).join(', ')
                        : <span style={{ color: '#d1d5db' }}>无</span>
                      }
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '12px',
                        fontSize: '12px',
                        fontWeight: 500,
                        backgroundColor: style.bg,
                        color: style.color,
                      }}>
                        {style.label}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px', color: '#6b7280', fontSize: '13px' }}>
                      {task.status === 'success' ? '-' : `${task.retry_count || 0}/${task.max_retries || 3}`}
                    </td>
                    <td style={{ padding: '12px 8px', color: '#6b7280', fontSize: '13px' }}>
                      {new Date(task.created_at).toLocaleString('zh-CN')}
                    </td>
                    <td style={{ padding: '12px 8px' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {task.status !== 'running' && (
                          <button
                            onClick={() => onTrigger(task.id)}
                            style={{
                              padding: '5px 12px',
                              border: 'none',
                              borderRadius: '4px',
                              background: '#3b82f6',
                              color: '#fff',
                              cursor: 'pointer',
                              fontSize: '12px',
                            }}
                          >
                            触发
                          </button>
                        )}
                        {task.status === 'running' && (
                          <button
                            onClick={() => onCancel(task.id)}
                            style={{
                              padding: '5px 12px',
                              border: 'none',
                              borderRadius: '4px',
                              background: '#f59e0b',
                              color: '#fff',
                              cursor: 'pointer',
                              fontSize: '12px',
                            }}
                          >
                            取消
                          </button>
                        )}
                        {task.status === 'failed' && (
                          <button
                            onClick={() => onResetBlocked(task.id)}
                            style={{
                              padding: '5px 12px',
                              border: 'none',
                              borderRadius: '4px',
                              background: '#8b5cf6',
                              color: '#fff',
                              cursor: 'pointer',
                              fontSize: '12px',
                            }}
                          >
                            重置下游
                          </button>
                        )}
                        <button
                          onClick={() => onDelete(task.id)}
                          style={{
                            padding: '5px 12px',
                            border: 'none',
                            borderRadius: '4px',
                            background: '#ef4444',
                            color: '#fff',
                            cursor: 'pointer',
                            fontSize: '12px',
                          }}
                        >
                          删除
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default TaskTable;
