import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';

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

function DAGGraph({ graphData }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!graphData || !graphData.nodes) return;

    const width = 900;
    const height = 600;
    const nodeRadius = 35;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    svg.attr('width', width).attr('height', height);

    const g = svg.append('g');

    svg.call(d3.zoom().on('zoom', (event) => {
      g.attr('transform', event.transform);
    }));

    const nodes = graphData.nodes.map(d => ({ ...d }));
    const links = graphData.edges.map(d => ({ ...d }));

    const link = g.append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(links)
      .enter()
      .append('line')
      .attr('stroke', '#999')
      .attr('stroke-width', 2)
      .attr('stroke-opacity', 0.6)
      .attr('marker-end', 'url(#arrowhead)');

    svg.append('defs').append('marker')
      .attr('id', 'arrowhead')
      .attr('viewBox', '-0 -5 10 10')
      .attr('refX', nodeRadius + 8)
      .attr('refY', 0)
      .attr('orient', 'auto')
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .append('path')
      .attr('d', 'M 0,-5 L 10,0 L 0,5')
      .attr('fill', '#999');

    const node = g.append('g')
      .attr('class', 'nodes')
      .selectAll('g')
      .data(nodes)
      .enter()
      .append('g')
      .call(d3.drag()
        .on('start', dragstarted)
        .on('drag', dragged)
        .on('end', dragended));

    node.append('circle')
      .attr('r', nodeRadius)
      .attr('fill', d => statusColors[d.status] || '#9ca3af')
      .attr('stroke', '#fff')
      .attr('stroke-width', 3)
      .style('cursor', 'move');

    node.append('text')
      .attr('dy', '.35em')
      .attr('text-anchor', 'middle')
      .attr('fill', '#fff')
      .attr('font-size', '12px')
      .attr('font-weight', 'bold')
      .text(d => d.name.length > 8 ? d.name.substring(0, 8) + '...' : d.name);

    node.append('title')
      .text(d => {
        let title = `${d.name}\n状态: ${statusLabels[d.status]}`;
        if (d.retry_count !== undefined && d.max_retries !== undefined && d.status !== 'success') {
          title += `\n重试: ${d.retry_count}/${d.max_retries}`;
        }
        if (d.description) {
          title += `\n${d.description}`;
        }
        return title;
      });

    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(120).strength(0.5))
      .force('charge', d3.forceManyBody().strength(-400))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(nodeRadius + 20));

    simulation.on('tick', () => {
      link
        .attr('x1', d => d.source.x)
        .attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x)
        .attr('y2', d => d.target.y);

      node.attr('transform', d => `translate(${d.x},${d.y})`);
    });

    function dragstarted(event, d) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      d.fx = d.x;
      d.fy = d.y;
    }

    function dragged(event, d) {
      d.fx = event.x;
      d.fy = event.y;
    }

    function dragended(event, d) {
      if (!event.active) simulation.alphaTarget(0);
      d.fx = null;
      d.fy = null;
    }

  }, [graphData]);

  return (
    <div style={{ background: '#fff', borderRadius: '8px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
      <h3 style={{ marginTop: 0, marginBottom: '15px', color: '#333' }}>任务依赖图 (DAG)</h3>
      <div style={{ display: 'flex', gap: '20px', marginBottom: '15px', flexWrap: 'wrap' }}>
        {Object.entries(statusColors).map(([status, color]) => (
          <div key={status} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: color }}></div>
            <span style={{ fontSize: '13px', color: '#666' }}>{statusLabels[status]}</span>
          </div>
        ))}
      </div>
      <svg ref={svgRef} style={{ border: '1px solid #e5e7eb', borderRadius: '4px', width: '100%', maxWidth: '900px' }}></svg>
    </div>
  );
}

export default DAGGraph;
