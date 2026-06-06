import React, { useState, useEffect, useCallback } from 'react';
import { api } from './services/api';
import DAGFlow from './components/DAGFlow';
import TaskTable from './components/TaskTable';
import TaskForm from './components/TaskForm';
import TaskTimeline from './components/TaskTimeline';

function App() {
  const [tasks, setTasks] = useState([]);
  const [graphData, setGraphData] = useState({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [tasksRes, graphRes] = await Promise.all([
        api.getAllTasks(),
        api.getGraph(),
      ]);
      setTasks(tasksRes.data.tasks || []);
      setGraphData(graphRes.data || { nodes: [], edges: [] });
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleCreateTask = async (data) => {
    try {
      await api.createTask(data);
      fetchData();
    } catch (error) {
      alert('创建任务失败: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleTriggerTask = async (taskId) => {
    try {
      await api.triggerTask(taskId);
      fetchData();
    } catch (error) {
      alert('触发任务失败: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleCancelTask = async (taskId) => {
    try {
      await api.cancelTask(taskId);
      fetchData();
    } catch (error) {
      alert('取消任务失败: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('确定要删除此任务吗？')) return;
    try {
      await api.deleteTask(taskId);
      fetchData();
    } catch (error) {
      alert('删除任务失败: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleResetBlocked = async (taskId) => {
    try {
      await api.resetBlocked(taskId);
      fetchData();
    } catch (error) {
      alert('重置阻塞失败: ' + (error.response?.data?.error || error.message));
    }
  };

  const handleTriggerAll = async () => {
    try {
      await api.triggerAll();
      fetchData();
    } catch (error) {
      alert('触发全部失败: ' + (error.response?.data?.error || error.message));
    }
  };

  if (loading) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        fontSize: '18px',
        color: '#6b7280',
      }}>
        加载中...
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', padding: '20px' }}>
      <div style={{ maxWidth: '1600px', margin: '0 auto' }}>
        <header style={{ marginBottom: '24px' }}>
          <h1 style={{
            fontSize: '28px',
            color: '#111827',
            marginBottom: '8px',
            marginTop: 0,
          }}>
            📋 分布式任务调度器
          </h1>
          <p style={{ color: '#6b7280', marginTop: 0 }}>
            基于 etcd 的分布式任务调度系统，支持依赖配置、DAG 可视化和执行时间线
          </p>
          <button
            onClick={handleTriggerAll}
            style={{
              marginTop: '10px',
              padding: '8px 20px',
              border: 'none',
              borderRadius: '6px',
              background: '#3b82f6',
              color: '#fff',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            ▶️ 触发全部任务
          </button>
        </header>

        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 350px',
          gap: '20px',
          marginBottom: '20px',
        }}>
          <DAGFlow graphData={graphData} />
          <TaskForm tasks={tasks} onSubmit={handleCreateTask} />
        </div>

        <div style={{ marginBottom: '20px' }}>
          <TaskTimeline tasks={tasks} />
        </div>

        <TaskTable
          tasks={tasks}
          onTrigger={handleTriggerTask}
          onCancel={handleCancelTask}
          onDelete={handleDeleteTask}
          onResetBlocked={handleResetBlocked}
        />
      </div>
    </div>
  );
}

export default App;
