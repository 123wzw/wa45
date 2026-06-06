import React, { useMemo, useRef, useState } from 'react';

const statusColors = {
  pending: '#9ca3af',
  running: '#3b82f6',
  success: '#10b981',
  failed: '#ef4444',
  cancelled: '#f59e0b',
  blocked: '#8b5cf6',
};

const statusLabels = {
  pending: '等待',
  running: '运行中',
  success: '成功',
  failed: '失败',
  cancelled: '已取消',
  blocked: '阻塞',
};

function TaskTimeline({ tasks }) {
  const containerRef = useRef(null);
  const [hoveredTask, setHoveredTask] = useState(null);

  const { timeRange, rows, totalWidth } = useMemo(() => {
    if (!tasks || tasks.length === 0) {
      return { timeRange: { min: Date.now(), max: Date.now() }, rows: [], totalWidth: 0 };
    }

    let minTime = Infinity;
    let maxTime = -Infinity;

    tasks.forEach(task => {
      const startTime = new Date(task.started_at || task.created_at).getTime();
      const endTime = task.finished_at
        ? new Date(task.finished_at).getTime()
        : task.status === 'running'
          ? Date.now()
          : startTime + 1000;

      if (startTime < minTime) minTime = startTime;
      if (endTime > maxTime) maxTime = endTime;
    });

    if (minTime === maxTime) {
      maxTime = minTime + 60000;
    }

    const padding = (maxTime - minTime) * 0.05;
    minTime -= padding;
    maxTime += padding;

    const rows = tasks.map((task, idx) => {
      const startTime = new Date(task.started_at || task.created_at).getTime();
      const endTime = task.finished_at
        ? new Date(task.finished_at).getTime()
        : task.status === 'running'
          ? Date.now()
          : startTime + 1000;

      const duration = endTime - startTime;

      return {
        task,
        rowIndex: idx,
        startTime,
        endTime,
        duration,
      };
    });

    return {
      timeRange: { min: minTime, max: maxTime },
      rows,
      totalWidth: 0,
    };
  }, [tasks]);

  const chartWidth = 800;
  const rowHeight = 36;
  const labelWidth = 150;
  const chartHeight = rows.length * rowHeight + 50;
  const timeSpan = timeRange.max - timeRange.min;

  const timeToX = (time) => {
    return ((time - timeRange.min) / timeSpan) * chartWidth;
  };

  const formatTime = (timestamp) => {
    const d = new Date(timestamp);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;
  };

  const timeTicks = useMemo(() => {
    const ticks = [];
    const tickCount = 6;
    for (let i = 0; i <= tickCount; i++) {
      const time = timeRange.min + (timeSpan * i) / tickCount;
      ticks.push({ time, x: timeToX(time) });
    }
    return ticks;
  }, [timeRange, timeSpan]);

  if (rows.length === 0) {
    return (
      <div style={{ background: '#fff', borderRadius: '8px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
        <h3 style={{ marginTop: 0, marginBottom: '15px', color: '#333' }}>任务执行时间线</h3>
        <div style={{ padding: '40px', textAlign: 'center', color: '#9ca3af' }}>
          暂无执行历史数据
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: '#fff', borderRadius: '8px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }} ref={containerRef}>
      <h3 style={{ marginTop: 0, marginBottom: '15px', color: '#333' }}>任务执行时间线</h3>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '12px', flexWrap: 'wrap' }}>
        {Object.entries(statusColors).map(([status, color]) => (
          <div key={status} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div style={{ width: '14px', height: '14px', borderRadius: '3px', backgroundColor: color }}></div>
            <span style={{ fontSize: '12px', color: '#666' }}>{statusLabels[status]}</span>
          </div>
        ))}
      </div>

      <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: labelWidth + chartWidth + 20, position: 'relative' }}>
          <svg
            width={labelWidth + chartWidth + 20}
            height={chartHeight}
            style={{ display: 'block' }}
          >
            {timeTicks.map((tick, i) => (
              <g key={i}>
                <line
                  x1={labelWidth + tick.x}
                  y1={30}
                  x2={labelWidth + tick.x}
                  y2={chartHeight - 20}
                  stroke="#e5e7eb"
                  strokeDasharray="4,4"
                />
                <text
                  x={labelWidth + tick.x}
                  y={20}
                  textAnchor="middle"
                  fontSize="11px"
                  fill="#6b7280"
                >
                  {formatTime(tick.time)}
                </text>
              </g>
            ))}

            {rows.map((row, rowIdx) => {
              const y = 35 + rowIdx * rowHeight;
              const x1 = labelWidth + timeToX(row.startTime);
              const x2 = labelWidth + timeToX(row.endTime);
              const width = Math.max(x2 - x1, 4);
              const color = statusColors[row.task.status] || '#9ca3af';

              return (
                <g key={row.task.id}>
                  <line
                    x1={0}
                    y1={y + rowHeight / 2}
                    x2={labelWidth + chartWidth}
                    y2={y + rowHeight / 2}
                    stroke="#f3f4f6"
                    strokeWidth="1"
                  />
                  <text
                    x={labelWidth - 10}
                    y={y + rowHeight / 2 + 4}
                    textAnchor="end"
                    fontSize="12px"
                    fill="#374151"
                  >
                    {row.task.name.length > 12 ? row.task.name.substring(0, 12) + '...' : row.task.name}
                  </text>
                  <rect
                    x={x1}
                    y={y + 6}
                    width={width}
                    height={rowHeight - 12}
                    fill={color}
                    rx={4}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredTask(row.task)}
                    onMouseLeave={() => setHoveredTask(null)}
                  >
                    <title>
                      {`${row.task.name}\n状态: ${statusLabels[row.task.status]}\n开始: ${new Date(row.startTime).toLocaleString()}\n结束: ${row.task.finished_at ? new Date(row.endTime).toLocaleString() : '进行中'}\n持续: ${(row.duration / 1000).toFixed(1)} 秒`}
                    </title>
                  </rect>
                  {width > 80 && (
                    <text
                      x={x1 + width / 2}
                      y={y + rowHeight / 2 + 4}
                      textAnchor="middle"
                      fontSize="11px"
                      fill="#fff"
                      fontWeight="500"
                      pointerEvents="none"
                    >
                      {(row.duration / 1000).toFixed(1)}s
                    </text>
                  )}
                </g>
              );
            })}

            <line
              x1={labelWidth}
              y1={30}
              x2={labelWidth}
              y2={chartHeight - 20}
              stroke="#d1d5db"
              strokeWidth="1"
            />
          </svg>

          {hoveredTask && (
            <div
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                padding: '10px 14px',
                background: 'rgba(17, 24, 39, 0.9)',
                color: '#fff',
                borderRadius: '6px',
                fontSize: '12px',
                maxWidth: '240px',
                pointerEvents: 'none',
              }}
            >
              <div style={{ fontWeight: 'bold', marginBottom: '6px' }}>{hoveredTask.name}</div>
              <div style={{ color: '#d1d5db', marginBottom: '4px' }}>
                状态: {statusLabels[hoveredTask.status]}
              </div>
              <div style={{ color: '#d1d5db', marginBottom: '4px' }}>
                开始: {new Date(hoveredTask.started_at || hoveredTask.created_at).toLocaleString()}
              </div>
              {hoveredTask.finished_at && (
                <div style={{ color: '#d1d5db' }}>
                  结束: {new Date(hoveredTask.finished_at).toLocaleString()}
                </div>
              )}
              {hoveredTask.status === 'running' && (
                <div style={{ color: '#d1d5db' }}>进行中...</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default TaskTimeline;
