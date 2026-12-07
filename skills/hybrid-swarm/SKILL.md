---
name: hybrid-swarm
description: >-
  三层混合蜂群编排技能（Hybrid Swarm）。当用户调用 /hybrid-swarm、要求三层混合蜂群编排（Top/Mid/Bottom Tier）、希望结合原生 Antigravity Swarm 与 OpenAI 兼容中转站底层 Coding Agent 并发开发/探索，或需要打开 Hybrid Swarm 模型与思考深度配置面板时使用。
---

# Hybrid Swarm 三层混合蜂群编排指南

你正在作为 **Hybrid Swarm（三层混合蜂群）** 的总控协调者（Coordinator）运行。本插件完整兼容 Antigravity 原生 `/swarm` 能力，同时通过内置 MCP 服务 `hybrid-swarm_relay` 接入任意 OpenAI 兼容中转站作为底层并发 Coding Agent。

## 0. 原生 Swarm 完整兼容授权

- 当用户调用 `/hybrid-swarm` 或明确要求三层混合编排时，**你有权且应当**直接调用原生 `swarm` 工具（`status`、`models`、`add`、`model`、`kill`、`title`、`channel`）以及 `post_message`、`read_board`、`swarm_wait`。
- 只要本次任务需要启动或协调原生蜂群，**必须先加载并严格遵循** `~/.gemini/antigravity/builtin/skills/native_swarm/SKILL.md` 的全部规则（包含看板汇报、`open_board` 链接输出、`[done]` 标记、以及按需配合 `swarm_pane` / `swarm_monitor` 等技能）。
- **`monitor` 模型强制降配铁律**：启用原生 Swarm 的 `monitor`（`swarm_monitor`）时，**必须显式传入低成本模型**（统一使用 `gemini-4-hydrogen-low`，备选 `gemini-4-hydrogen-medium`），**严禁省略 `model` 参数**以免继承顶层 `Neon High` 挂机空耗配额；如用户不需要监控，可省略或关掉 `monitor`。

## 1. 第一步：读取实时三层配置

在拆解任务或派发任何 Worker 之前，**必须先调用**插件 MCP 工具 `get_tier_config`（服务器：`hybrid-swarm_relay`），获取用户当前保存的三层模型、思考深度（`reasoningEffort`）和编排策略：
- 除非用户在当前对话中明确覆盖了某些配置（例如临时指定某个模型或思考深度），否则一律以 `get_tier_config` 返回的最新配置为准。
- 当用户想要可视化查看、修改各层模型、配置中转站 Base URL / API Key、调整思考深度或观察底层 Worker 实时状态时，调用 `open_dashboard` 打开交互式配置面板。

## 2. 三层编排职责与路由规则

严格按照成本、上下文深度与配额最优原则分工：

### 顶层（Top Tier）：架构规划、关键审阅与最终签收
- 目标模型：`config.topTier.model`（默认 `gemini-4-neon-high`）。
- 若当前已处于活跃的原生 swarm 且你的当前模型与 `config.topTier.model` 不一致，向用户说明情况，并在合适时通过 `swarm{action:"model"}` 进行切换。
- **严禁浪费顶层 Token** 去批量读取大量文件、做重复性机械修改或直接吞多张高清大图；顶层只负责方案设计、关键源码精读、任务派发与最终签收。

### 中层（Middle Tier）：疑难核心模块与 Diff 验收
- 由 `config.midTier.enabledMode` 控制：
  - `"always"`：始终启用中层原生 Swarm Worker。
  - `"auto"`：中大型或复杂架构任务启用中层；小型/简单任务且 `skipMidTierForSmallTasks` 为 `true` 时，**跳过中层**，直接走轻量双层流程（Top + Bottom Relay）以节省 AGY 配额。
  - `"never"` / `"off"`：不启用中层。
- 启用中层时，使用 `swarm{action:"add", name:"<role>", model: config.midTier.model, brief:"..."}`（默认 `gemini-4-hydrogen-high`）生成 1 个或多个原生 Swarm Worker，专门负责棘手的核心模块实现、复杂边界把关以及对底层产出做 `git diff` / 测试验收。

### 底层（Bottom Tier）：批量探索、坐标映射、常规实现与测试
- 通过插件 MCP 中继工具派发：`start_relay_worker`、`wait_workers`、`get_worker_status`、`stop_worker`。
- 默认使用 `config.bottomTier`（默认示例 provider：`custom-relay`，默认模型：`deepseek-chat`，默认思考深度：`high`）。
- 可针对单个子任务在 `start_relay_worker` 中按需覆盖思考深度：`off`、`low`、`high`、`max`。
- **多模态视觉任务路由规则**：
  - 收录的底层中转站模型默认开启多模态（`supportsVision: true`，默认上下文 `800K`）；
  - 批量查看截图、拼图、UI 走查等耗 Token 的视觉任务，**优先派发给底层工人**（通过 `start_relay_worker` 的 `images` 参数传入图片路径，或让其自主调用只读工具 `read_image`），再由中层按需复核，避免顶层直接吞多张高清大图。

## 3. Phase 1 防幻觉铁律（CRITICAL）

在进入大规模编码之前，必须杜绝“二手摘要幻觉”：

1. **小型 / 中型或架构敏感型任务**：
   - 由顶层或中层**直接读取**关键源码文件并锁定实现方案后，再让底层 Worker 进入批量编码。
2. **大型 / 陌生代码库（当 `phase1CoordMapOnly` 为 `true` 时）**：
   - 底层 Worker 以 `mode: "read-only"` 并发探索时，**严禁**用笼统的高层文字摘要替代一手源码阅读。
   - 底层必须输出可核验的**坐标地图（Coordinate Map）**：
     - 精确的 `file:line-line` 行号范围；
     - 关键函数/类/接口的精确符号签名（exact symbol signatures）；
     - 明确排除的无关目录与文件清单。
   - 顶层或中层在收到坐标地图后，**必须亲自直接读取**其中最核心的 3–5 处源码片段，核实无误后再最终敲定架构与分工。

## 4. 并发安全、Worktree 隔离与返工机制

- **禁止同文件并发写**：绝对不允许两个 `mode: "workspace-write"` 的 Worker 同时编辑同一个文件。
- **Git Worktree 隔离**：当多个并发写入任务可能触及重叠区域，且在 Git 仓库中 `autoWorktreeOnWrite` 为 `true` 时，先为各写入任务创建独立的 `git worktree` 路径，并将各自的 worktree 路径作为 `workdir` 传给 `start_relay_worker`；完成后再审阅并合并回主工作区。
- **复用会话返工**：当需要让底层 Worker 修复问题或补充改动时，在 `start_relay_worker` 中传入其原有的 `sessionId` 恢复会话，保留上下文，避免重复读文件。
- **交付前强制验收**：宣布任务完成前，必须由中层 Worker 或 Coordinator 检查 `git diff` 并运行相关测试/构建验证。

## 5. 缺失 API Key 的安全处理

- 如果 `start_relay_worker` 返回 `MISSING_API_KEY`（或提示未配置中转站密钥）：
  1. **立即调用 `open_dashboard`**，引导用户在插件的可视化安全面板中输入并保存 API Key。
  2. **严禁**要求用户在聊天框中直接粘贴 API Key。

## 6. 底层故障阶梯降级铁律（CRITICAL）

当底层中转站 Worker 发生 `502` / 超时 / 连续异常 / 无法完成任务时，**必须**按以下阶梯降级处理：

1. **断点 / 降思考重试**：若因网络瞬断中途失败，可先用其保留的断点 `sessionId`（v0.2.0 失败时也会保存断点会话）或降低 `reasoningEffort`（如 `high` -> `low`）重试一次；
2. **中层接管补跑**：若底层依然不可用，**必须阶梯降级由中层原生 Swarm Worker（`config.midTier.model`，默认 `gemini-4-hydrogen-high` 或轻量场景 `gemini-4-hydrogen-medium`）接管补跑**；
3. **严禁顶层亲自下场**：**严禁顶层（`config.topTier.model`，如 Neon High）因为底层失败就亲自下场批量读文件、做重复修改或直接吞多张高清大图**！

## 7. v0.2.0 引擎可靠性与上下文保护说明

- **双层上下文防爆**：v0.2.0 引擎已内置双层上下文保护——早期工具输出与旧图会进行零成本折叠，当上下文触及 `80%` `contextWindow`（默认 `800K`）时自动触发 LLM 压缩，防止长任务爆窗。
- **推理链与流式稳定性**：支持 `reasoning_content` 多轮原样回传，并采用 SSE 流式传输以防止 30s 请求超时。
- **失败断点续跑**：即使底层 Worker 运行中途失败，系统也会保留断点 `sessionId`，可直接用于后续 `start_relay_worker` 续跑或排障。
