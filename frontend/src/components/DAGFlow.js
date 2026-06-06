import React, { useCallback, useMemo, useRef, useEffect } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  MarkerType,
  ReactFlowProvider,
  useReactFlow,
} from 'reactflow';
import 'reactflow/dist/style.css';
import dagre from 'dagre';

const statusColors = {
  pending: { bg: '#9ca3af', border: '#6b7280', text: '#fff' },
  running: { bg: '#3b82f6', border: '#2563eb', text: '#fff' },
  success: { bg: '#10b981', border: '#059669', text: '#fff' },
  failed: { bg: '#ef4444', border: '#dc2626', text: '#fff' },
  cancelled: { bg: '#f59e0b', border: '#d97706', text: '#fff' },
  blocked: { bg: '#8b5cf6', border: '#7c3aed', text: '#fff' },
};

const statusLabels = {
  pending: '等待',
  running: '运行中',
  success: '成功',
  failed: '失败',
  cancelled: '已取消',
  blocked: '阻塞',
};

const nodeWidth = 160;
const nodeHeight = 60;

const getLayoutedElements = (nodes, edges, direction = 'TB') => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  const isHorizontal = direction === 'LR';
  dagreGraph.setGraph({ rankdir: direction, ranksep: 80, nodesep: 60 });

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  nodes.forEach((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    node.targetPosition = isHorizontal ? 'left' : 'top';
    node.sourcePosition = isHorizontal ? 'right' : 'bottom';
    node.position = {
      x: nodeWithPosition.x - nodeWidth / 2,
      y: nodeWithPosition.y - nodeHeight / 2,
    };
    return node;
  });

  return { nodes, edges };
};

const CustomNode = ({ data }) => {
  const colors = statusColors[data.status] || statusColors.pending;
  return (
    <div
      style={{
        padding: '10px 12px',
        borderRadius: '8px',
        border: `2px solid ${colors.border}`,
        backgroundColor: colors.bg,
        color: colors.text,
        fontSize: '12px',
        minWidth: '120px',
        textAlign: 'center',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      }}
    >
      <div style={{ fontWeight: 'bold', marginBottom: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {data.label}
      </div>
      <div style={{ fontSize: '10px', opacity: 0.9 }}>
        {statusLabels[data.status]}
        {data.retryCount !== undefined && data.status !== 'success' && (
          <span style={{ marginLeft: '4px' }}>({data.retryCount}/{data.maxRetries})</span>
        )}
      </div>
    </div>
  );
};

const nodeTypes = {
  custom: CustomNode,
};

function DAGFlowInner({ graphData }) {
  const reactFlowWrapper = useRef(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const { fitView } = useReactFlow();

  const onLayout = useCallback((direction) => {
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      nodes,
      edges,
      direction
    );
    setNodes([...layoutedNodes]);
    setEdges([...layoutedEdges]);
    setTimeout(() => fitView({ padding: 0.2 }), 50);
  }, [nodes, edges, setNodes, setEdges, fitView]);

  useEffect(() => {
    if (!graphData || !graphData.nodes) return;

    const newNodes = graphData.nodes.map((task) => ({
      id: task.id,
      type: 'custom',
      data: {
        label: task.name,
        status: task.status,
        retryCount: task.retry_count,
        maxRetries: task.max_retries || 3,
        description: task.description,
      },
      position: { x: 0, y: 0 },
    }));

    const newEdges = graphData.edges.map((edge, idx) => ({
      id: `e-${edge.source}-${edge.target}-${idx}`,
      source: edge.source,
      target: edge.target,
      animated: true,
      style: { stroke: '#94a3b8', strokeWidth: 2 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: '#94a3b8',
      },
    }));

    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      newNodes,
      newEdges,
      'TB'
    );

    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
    setTimeout(() => fitView({ padding: 0.2 }), 100);
  }, [graphData, setNodes, setEdges, fitView]);

  return (
    <div style={{ background: '#fff', borderRadius: '8px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
        <h3 style={{ marginTop: 0, marginBottom: 0, color: '#333' }}>任务依赖图 (DAG)</h3>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => onLayout('TB')}
            style={{
              padding: '6px 12px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              background: '#fff',
              color: '#374151',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            从上到下
          </button>
          <button
            onClick={() => onLayout('LR')}
            style={{
              padding: '6px 12px',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              background: '#fff',
              color: '#374151',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            从左到右
          </button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '16px', marginBottom: '12px', flexWrap: 'wrap' }}>
        {Object.entries(statusColors).map(([status, colors]) => (
          <div key={status} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div style={{ width: '14px', height: '14px', borderRadius: '3px', backgroundColor: colors.bg, border: `2px solid ${colors.border}` }}></div>
            <span style={{ fontSize: '12px', color: '#666' }}>{statusLabels[status]}</span>
          </div>
        ))}
      </div>
      <div ref={reactFlowWrapper} style={{ height: '500px', border: '1px solid #e5e7eb', borderRadius: '6px' }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          fitView
          attributionPosition="bottom-right"
          panOnScroll
          selectionOnDrag
          minZoom={0.2}
          maxZoom={2}
        >
          <Background color="#e5e7eb" gap={16} />
          <Controls showInteractive={false} />
          <MiniMap
            nodeColor={(node) => {
              const status = node.data?.status || 'pending';
              return statusColors[status]?.bg || '#9ca3af';
            }}
            maskColor="rgba(255,255,255,0.7)"
          />
        </ReactFlow>
      </div>
    </div>
  );
}

function DAGFlow(props) {
  return (
    <ReactFlowProvider>
      <DAGFlowInner {...props} />
    </ReactFlowProvider>
  );
}

export default DAGFlow;
