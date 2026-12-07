# Hybrid Swarm

**Hybrid Swarm (v0.2.0)** 是一款面向 Antigravity 的三层混合蜂群编排插件：完整集成 Antigravity 原生 `/swarm` 多代理协同能力，同时内置支持任意 OpenAI 兼容中转站（`/v1/chat/completions`）的底层 Coding Agent 引擎与单文件交互式配置/监控面板（MCP App）。

## 核心特性

- **三层混合编排架构**
  - **顶层（Top Tier — 规划与总控）**：默认 `gemini-4-neon-high`，负责需求拆解、关键源码精读、架构边界把控与最终签收，不浪费高阶配额批量读文件或吞多张高清大图。
  - **中层（Middle Tier — 攻坚与验收）**：默认 `gemini-4-hydrogen-high`（基于原生 Swarm Worker），负责疑难核心模块开发及对底层产出的 `git diff` / 测试验收；支持 `auto`（小任务自动跳过中层省配额）、`always` 或 `off`。
  - **底层（Bottom Tier — 探路与实操）**：通过内置 MCP 服务 `hybrid-swarm_relay` 驱动，支持对接任意 OpenAI 兼容 API（如 DeepSeek、OpenRouter、本地路由或自建中转站），默认示例配置为 `custom-relay` / `deepseek-chat`（思考深度默认 `high`，可按任务切换 `off` / `low` / `high` / `max`）。
- **大上下文窗口与默认多模态支持（v0.2.0）**
  - 中转站默认配置 `800K` 上下文窗口（`contextWindow: 800000`）与自定义最大输出配额（`maxTokens`，默认 `16384`），支持在控制台面板中按中转站灵活配置。
  - 默认开启多模态视觉能力（`supportsVision: true`，单请求默认上限 `maxRequestImages: 16`）：支持通过 `start_relay_worker` 的 `images` 参数传入工作区图片，或由底层工人自主调用只读工具 `read_image` 处理批量截图、拼图与 UI 走查，再由中层按需复核。
- **SSE 流式传输、推理链原样回传与双层上下文防爆（v0.2.0）**
  - 底层引擎默认采用 SSE 流式传输（并自动兼容非流式 `application/json` 响应），避免长思考请求触发 30s 超时；多轮工具调用严格原样回传 `reasoning_content`，续聊新轮次自动剥离历史推理链以遵循协议并节省 Token。
  - 内置双层上下文防爆机制：**Tier 1** 零成本折叠 4 步之前的长工具输出与历史图片；**Tier 2** 当上下文估算触及 `80%` `contextWindow` 时自动触发无工具 LLM 压缩并完整保留 `tool_calls`/`tool` 配对。
  - 单文件读取与单行长度均受严格字节上限保护（单行 16KB / 单次 32KB / 单文件 20MB 防 OOM）。
- **瞬态重试、断点会话与底层故障阶梯降级（v0.2.0）**
  - 遇 `429/502/503/504/524` 或网络流中断自动执行最多 2 次退避重试（可随时中止）；任务中途失败或中止时自动清理未闭合 `tool_calls` 并持久化断点 `sessionId`，可直接续跑或降低 `reasoningEffort` 重试。
  - 若底层持续不可用，编排规范强制阶梯降级由中层原生 Swarm Worker（`gemini-4-hydrogen-high` / `gemini-4-hydrogen-medium`）接管补跑，严禁顶层亲自下场批量读文件或重复改码。
- **可视化 MCP App 控制台**：支持在 Antigravity 侧边栏与全局导航中打开，一站式配置三层模型、思考深度、编排策略、多中转站（含上下文/输出上限、多模态开关与连通性/延迟测试），并实时查看底层工人的上下文占用率、压缩/重试事件与步骤级轨迹。
- **Phase 1 防幻觉与并发安全**：内置「先输出 `file:line` 坐标地图，核心原文由上层亲读」与并发写入 `git worktree` 隔离建议；底层工作区工具严格沙箱化，拒绝任何路径穿越越界。
- **API Key 本机安全直存**：密钥仅保存在插件本地数据目录（`${PLUGIN_DATA}/secrets.json`）或读取用户本机环境变量（如 `RELAY_API_KEY`），绝不进入对话上下文，绝不在工具返回值中回显明文。

## 安装步骤

前置要求：已安装 **Node.js 18+**（推荐 Node.js 20/24+）与 Antigravity。

1. **克隆本仓库**
   ```bash
   git clone <repository-url> hybrid-swarm
   ```
2. **拷贝到 Antigravity 插件目录**
   - macOS / Linux：
     ```bash
     mkdir -p ~/.gemini/config/plugins
     cp -R hybrid-swarm ~/.gemini/config/plugins/hybrid-swarm
     ```
   - Windows (PowerShell)：
     ```powershell
     New-Item -ItemType Directory -Force -Path "$HOME\.gemini\config\plugins" | Out-Null
     Copy-Item -Recurse -Force .\hybrid-swarm "$HOME\.gemini\config\plugins\hybrid-swarm"
     ```
3. **安装 MCP Server 依赖**
   ```bash
   cd ~/.gemini/config/plugins/hybrid-swarm/server
   npm install
   ```
   > 仓库已附带预构建的单文件 `ui/dist/app.html`，开箱即用。如需二次开发前端界面，可在 `ui/` 目录执行 `npm install` 与 `node build.mjs` 重新生成。
4. **重启或刷新 Antigravity 插件**：Antigravity 会自动发现 `~/.gemini/config/plugins/hybrid-swarm` 并加载 `hybrid-swarm` 技能与 `hybrid-swarm_relay` MCP 服务。

## 快速上手

1. **配置中转站与 API Key**
   - 在 Antigravity 侧边栏 / 辅助面板点击 **Hybrid Swarm**，或在对话中输入「打开 Hybrid Swarm 配置面板」。
   - 在「中转站管理」中编辑默认的 `custom-relay` 或新增中转站，填写你的 **Base URL**（如 `https://api.example.com/v1`）、**模型列表**、**最大上下文 / 最大输出**、**多模态看图开关** 与 **API Key**（或在系统中设置对应环境变量名，例如 `RELAY_API_KEY`），点击「测试连通」确认延迟与可用性。
2. **按需调整三层模型与思考深度**
   - 在「梯队与模型配置」标签页中分别选择顶层/中层基础模型与思考深度，以及底层中转站、模型、思考深度（`off` / `low` / `high` / `max`）、并发数与单任务最大步数，点击保存即时生效。
3. **发起三层混合蜂群任务**
   - 在对话中直接输入 `/hybrid-swarm` 并描述你的开发、重构或大型代码库探索任务。
   - 若底层中转站尚未配置密钥，助手会自动调用 `open_dashboard` 引导你在安全面板中录入，而不会要求你在聊天框粘贴密钥。

## 目录结构

```text
hybrid-swarm/
├── plugin.json                  # Antigravity 插件清单（v0.2.0）
├── mcp_config.json              # MCP Server 启动配置
├── assets/logo.svg              # 插件图标
├── skills/hybrid-swarm/SKILL.md # 三层混合蜂群编排技能指令
├── server/                      # Node.js ESM MCP Server 与内置 Coding Agent 引擎
│   ├── index.mjs                # MCP stdio 入口与工具/资源注册
│   ├── store.mjs                # 配置、脱敏中转站、密钥与会话持久化
│   ├── agent.mjs                # SSE 流式多轮工具调用、双层压缩、重试与断点保存
│   └── workspace-tools.mjs      # 沙箱化文件读写、图片加载（read_image）、搜索与命令执行
└── ui/                          # 单文件 MCP App 前端控制台
    ├── build.mjs                # esbuild 单文件打包脚本
    ├── src/                     # 前端源码（app.js / styles.css）
    └── dist/app.html            # 预构建零外部请求单文件 HTML
```

## 与原生 `/swarm` 的关系

- 本插件完整兼容并遵循 Antigravity 原生 `/swarm` 协议（共享消息板、进度监控、Worktree / Share 隔离）。
- 中层 Worker 由原生 Swarm 驱动，底层并发探索/改码工人由内置 `hybrid-swarm_relay` 驱动，二者可通过各自看板协同配合。
- **低成本 `monitor` 规则**：启用原生 `swarm_monitor` 时必须显式传入低成本模型（统一使用 `gemini-4-hydrogen-low`，备选 `gemini-4-hydrogen-medium`），严禁省略 `model` 参数以免继承顶层高阶模型空耗配额；如不需要监控可省略或关掉 `monitor`。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
