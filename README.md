# 分布式任务调度器

基于 Go + etcd + React + ReactFlow 的分布式任务调度系统，支持任务依赖配置、DAG 可视化和执行时间线。

## 功能特性

- ✅ 分布式协调：使用 etcd 实现任务存储和状态同步
- ✅ 依赖调度：支持任务前置依赖配置，按拓扑顺序执行
- ✅ Watch 机制：使用 etcd watch 实时监听任务状态变化
- ✅ DAG 可视化：React + D3.js 绘制有向无环图，实时显示任务状态
- ✅ 任务管理：支持任务的增删改查、触发、取消操作
- ✅ 状态监控：等待、运行中、成功、失败、已取消五种状态

## 项目结构

```
wa45/
├── backend/                    # Go 后端
│   ├── cmd/
│   │   └── scheduler/
│   │       └── main.go        # 程序入口
│   ├── pkg/
│   │   ├── api/               # HTTP API 层
│   │   │   └── handler.go
│   │   ├── etcd/              # etcd 客户端封装
│   │   │   └── client.go
│   │   ├── executor/          # 命令执行器
│   │   │   └── executor.go
│   │   ├── graph/             # DAG 图和拓扑排序
│   │   │   └── dag.go
│   │   ├── models/            # 数据模型
│   │   │   └── task.go
│   │   └── scheduler/         # 调度器核心
│   │       └── scheduler.go
│   └── go.mod
└── frontend/                   # React 前端
    ├── public/
    │   └── index.html
    ├── src/
    │   ├── components/
    │   │   ├── DAGGraph.js    # D3.js DAG 图组件
    │   │   ├── TaskForm.js    # 任务表单组件
    │   │   └── TaskTable.js   # 任务表格组件
    │   ├── services/
    │   │   └── api.js         # API 调用
    │   ├── App.js             # 主应用组件
    │   └── index.js           # 入口文件
    └── package.json
```

## 快速开始

### 前置要求

- Go 1.21+
- Node.js 16+
- etcd 3.5+

### 1. 启动 etcd

```bash
# 使用 Docker 启动 etcd
docker run -d --name etcd \
  -p 2379:2379 \
  -p 2380:2380 \
  quay.io/coreos/etcd:v3.5.10 \
  /usr/local/bin/etcd \
  --advertise-client-urls http://0.0.0.0:2379 \
  --listen-client-urls http://0.0.0.0:2379
```

或者从官网下载 etcd 并本地启动：
```bash
etcd
```

### 2. 启动后端服务

```bash
cd backend
go mod download
go run cmd/scheduler/main.go
```

后端服务将在 `http://localhost:8080` 启动。

### 3. 启动前端服务

```bash
cd frontend
npm install
npm start
```

前端将在 `http://localhost:3000` 启动。

## 使用说明

### 添加任务

1. 在右侧"添加新任务"表单中填写：
   - **任务名称**：任务的显示名称
   - **执行命令**：任意命令行脚本（如 `echo hello && sleep 2`）
   - **描述**（可选）：任务说明
   - **前置依赖**：勾选需要先完成的任务

2. 点击"添加任务"

### 查看 DAG 图

左侧的 DAG 图实时显示所有任务及其依赖关系：
- 灰色：等待中
- 蓝色：运行中
- 绿色：成功
- 红色：失败
- 橙色：已取消

支持鼠标拖拽节点，滚轮缩放。

### 管理任务

在任务表格中可以：
- **触发**：手动触发任务执行
- **取消**：取消运行中的任务
- **删除**：删除任务

### 依赖调度示例

创建四个任务 A → B → C → D：
1. 创建任务 A，不依赖任何任务
2. 创建任务 B，依赖任务 A
3. 创建任务 C，依赖任务 B
4. 创建任务 D，依赖任务 C

点击"触发全部任务"，调度器将按 A → B → C → D 的顺序依次执行。

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/tasks | 获取所有任务 |
| GET | /api/tasks/:id | 获取单个任务 |
| POST | /api/tasks | 创建任务 |
| PUT | /api/tasks/:id | 更新任务 |
| DELETE | /api/tasks/:id | 删除任务 |
| POST | /api/tasks/:id/trigger | 触发任务 |
| POST | /api/tasks/:id/cancel | 取消任务 |
| POST | /api/tasks/:id/reset-blocked | 重置该任务下游的阻塞状态 |
| GET | /api/graph | 获取 DAG 图数据 |
| POST | /api/trigger-all | 触发全部任务 |

## 核心实现原理

### 调度器架构

1. **任务存储**：所有任务数据存储在 etcd 的 `/scheduler/tasks/` 前缀下
2. **Watch 监听**：调度器监听 etcd 中任务的变化，实时更新内存中的依赖图
3. **拓扑排序**：使用 Kahn 算法进行拓扑排序，检测循环依赖
4. **依赖检查**：任务执行前检查所有前置依赖是否都已成功完成
5. **触发机制**：任务完成后自动检查并触发其依赖任务
6. **自动重试**：任务失败后自动重试，最多 3 次，采用指数退避策略
7. **下游阻断**：重试耗尽后使用 BFS 遍历所有下游任务并标记为阻塞

### 状态流转

```
pending → running → success
                   → failed (retry < 3) → pending (重试)
                   → failed (retry >= 3) → 下游任务 blocked
         → cancelled
blocked → pending (手动重置)
```

### 重试机制

- 默认最大重试次数：3 次
- 重试延迟策略：指数退避（第 n 次重试等待 n*2 秒）
- 重试时重置任务状态为 pending，保留重试计数
- 手动触发任务会重置重试计数为 0

## 注意事项

- 确保 etcd 服务正常运行
- 任务命令执行有 5 分钟超时限制（可在代码中配置）
- 删除任务不会自动删除其依赖关系，需手动更新相关任务
- 前端每 3 秒自动刷新数据

## 技术栈

**后端**：
- Go 1.21
- etcd client v3
- Gin Web 框架
- google/uuid

**前端**：
- React 18
- ReactFlow 11（DAG 图可视化，高性能渲染）
- dagre（自动布局算法）
- Axios
- Create React App
