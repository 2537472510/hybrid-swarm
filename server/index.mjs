import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AGY_MODELS, HybridSwarmStore, getDefaultDataDir } from "./store.mjs";
import { RelayAgentManager } from "./agent.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_URI = "ui://hybrid-swarm/app.html";
const APP_MIME = "text/html;profile=mcp-app";
const MAX_STRUCTURED_BYTES = 850 * 1024; // 远低于 MCP App 1 MiB 上限

const PANE_META = {
  ui: { resourceUri: APP_URI },
  "com.google.antigravity/ui": {
    entrypoints: [
      { type: "aux_pane", title: "Hybrid Swarm" },
      { type: "global", title: "Hybrid Swarm" },
    ],
  },
};

const APP_ONLY_META = {
  ui: { visibility: ["app"] },
};

function parseCliArgs(argv) {
  let dataDir = null;
  let uiHtml = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === "--data-dir" || arg === "--data_dir") && i + 1 < argv.length) {
      dataDir = argv[++i];
    } else if (arg.startsWith("--data-dir=") || arg.startsWith("--data_dir=")) {
      dataDir = arg.slice(arg.indexOf("=") + 1);
    } else if ((arg === "--ui-html" || arg === "--ui_html") && i + 1 < argv.length) {
      uiHtml = argv[++i];
    } else if (arg.startsWith("--ui-html=") || arg.startsWith("--ui_html=")) {
      uiHtml = arg.slice(arg.indexOf("=") + 1);
    }
  }

  return {
    dataDir: dataDir || getDefaultDataDir(),
    uiHtml:
      process.env.HYBRID_SWARM_APP_HTML ||
      uiHtml ||
      path.resolve(__dirname, "../ui/dist/app.html"),
  };
}

function buildFallbackHtml(uiHtmlPath) {
  const safePath = String(uiHtmlPath || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Hybrid Swarm 控制台</title>
  <style>
    body {
      margin: 0;
      padding: 24px;
      font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
      background: var(--color-background-primary, #ffffff);
      color: var(--color-text-primary, #1f1f1f);
      line-height: 1.6;
    }
    .card {
      max-width: 560px;
      margin: 24px auto;
      padding: 20px;
      border-radius: 12px;
      border: 1px solid var(--color-border-primary, #e2e8f0);
      background: var(--color-background-secondary, #f8fafc);
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      word-break: break-all;
    }
  </style>
</head>
<body>
  <div class="card">
    <h2>Hybrid Swarm UI 尚未构建</h2>
    <p>未找到前端单文件产物：</p>
    <p><code>${safePath}</code></p>
    <p>请在插件 <code>ui/</code> 目录执行 <code>node build.mjs</code> 后重新打开面板。</p>
  </div>
</body>
</html>`;
}

function readUiHtml(uiHtmlPath) {
  try {
    if (uiHtmlPath && fs.existsSync(uiHtmlPath)) {
      const html = fs.readFileSync(uiHtmlPath, "utf8");
      if (html && html.trim().length > 0) {
        return html;
      }
    }
  } catch (err) {
    console.error(`[hybrid-swarm] 读取 UI HTML 失败 (${uiHtmlPath}): ${err.message}`);
  }
  return buildFallbackHtml(uiHtmlPath);
}

/**
 * 兜底控制 structuredContent 体积，防止超过 MCP App 1 MiB 限制
 */
function ensureWithinSizeBudget(payload) {
  let bytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
  if (bytes <= MAX_STRUCTURED_BYTES) return payload;

  // 若超限，先裁剪 workers 的 trace detail，再按需减少 trace 条数与 finalOutput 长度
  if (Array.isArray(payload.workers)) {
    const trimmed = {
      ...payload,
      workers: payload.workers.map((w) => ({
        ...w,
        finalOutput: typeof w.finalOutput === "string" ? w.finalOutput.slice(0, 2500) : "",
        trace: Array.isArray(w.trace)
          ? w.trace.slice(-15).map((t) => ({
              ts: t.ts,
              step: t.step,
              type: t.type,
              ...(t.tool ? { tool: t.tool } : {}),
              ...(t.summary ? { summary: String(t.summary).slice(0, 120) } : {}),
            }))
          : [],
      })),
    };
    bytes = Buffer.byteLength(JSON.stringify(trimmed), "utf8");
    if (bytes <= MAX_STRUCTURED_BYTES) return trimmed;

    return {
      ...trimmed,
      workers: trimmed.workers.slice(0, 15).map((w) => ({ ...w, trace: [] })),
    };
  }

  return payload;
}

function summarizeStateForModel(state) {
  const { config, providers, workers } = state;
  const activeProvider = providers.find((p) => p.id === config.bottomTier.providerId);
  const runningCount = workers.filter((w) => w.status === "running").length;
  const doneCount = workers.filter((w) => w.status === "done").length;

  return [
    "Hybrid Swarm 三层配置快照：",
    `- 顶层（规划与总控）: ${config.topTier.model} (${config.topTier.label})`,
    `- 中层（攻坚与验收）: ${config.midTier.model} [${config.midTier.enabledMode}]`,
    `- 底层（探路与实操）: provider=${config.bottomTier.providerId}, model=${config.bottomTier.model}, reasoning=${config.bottomTier.reasoningEffort}, defaultMode=${config.bottomTier.defaultMode}, maxConcurrency=${config.bottomTier.maxConcurrency}, maxSteps=${config.bottomTier.maxSteps}`,
    `- 底层中转站能力: ${
      activeProvider
        ? `contextWindow=${activeProvider.contextWindow}, maxTokens=${activeProvider.maxTokens}, supportsVision=${activeProvider.supportsVision}, maxRequestImages=${activeProvider.maxRequestImages}, key=${activeProvider.hasApiKey ? "已就绪" : "未配置"}(${activeProvider.keySource})`
        : "中转站不存在"
    }`,
    `- 策略: phase1CoordMapOnly=${config.strategies.phase1CoordMapOnly}, autoWorktreeOnWrite=${config.strategies.autoWorktreeOnWrite}, skipMidTierForSmallTasks=${config.strategies.skipMidTierForSmallTasks}`,
    `- 底层工人状态: 运行中 ${runningCount} / 已完成 ${doneCount} / 总计 ${workers.length}`,
  ].join("\n");
}

function makeToolError(message, structuredContent) {
  const res = {
    isError: true,
    content: [{ type: "text", text: message }],
  };
  if (structuredContent) {
    res.structuredContent = ensureWithinSizeBudget(structuredContent);
  }
  return res;
}

async function main() {
  const { dataDir, uiHtml } = parseCliArgs(process.argv.slice(2));
  const store = new HybridSwarmStore(dataDir);
  const agentManager = new RelayAgentManager(store);

  const server = new McpServer(
    {
      name: "hybrid-swarm-relay",
      version: "0.2.0",
    },
    {
      capabilities: {
        resources: {},
        tools: {},
      },
    }
  );

  // =========================================================
  // 1. MCP App UI Resource
  // =========================================================
  server.registerResource(
    "Hybrid Swarm Dashboard",
    APP_URI,
    {
      title: "Hybrid Swarm 控制台",
      description: "Hybrid Swarm 三层混合蜂群配置与底层工人实时看板 UI",
      mimeType: APP_MIME,
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: APP_MIME,
          text: readUiHtml(uiHtml),
          _meta: {
            ui: {
              prefersBorder: false,
            },
          },
        },
      ],
    })
  );

  // =========================================================
  // 2. Model + App Tools
  // =========================================================

  server.registerTool(
    "open_dashboard",
    {
      title: "Hybrid Swarm",
      description:
        "打开 Hybrid Swarm 三层混合蜂群控制台（支持配置顶/中/底层模型、思考深度、中转站 API Key，以及实时查看底层 Coding Agent 工人轨迹）。",
      inputSchema: z.object({}).passthrough(),
      _meta: PANE_META,
    },
    async () => {
      const state = ensureWithinSizeBudget(store.getDashboardState({ includeTrace: true }));
      return {
        content: [{ type: "text", text: summarizeStateForModel(state) }],
        structuredContent: state,
      };
    }
  );

  server.registerTool(
    "get_tier_config",
    {
      title: "读取三层编排配置",
      description:
        "读取当前持久化的 Hybrid Swarm 三层模型、思考深度、策略开关、脱敏后的中转站列表（含密钥状态，不含明文密钥）以及当前活跃工人数量。",
      inputSchema: z.object({}).passthrough(),
    },
    async () => {
      const config = store.getPublicConfig();
      const providers = store.getSanitizedProviders();
      const activeWorkers = store.workers.filter((w) => w.status === "running").length;
      const payload = {
        config,
        providers,
        agyModels: AGY_MODELS,
        activeWorkers,
      };
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(payload, null, 2),
          },
        ],
        structuredContent: payload,
      };
    }
  );

  server.registerTool(
    "start_relay_worker",
    {
      title: "启动底层中转工人",
      description:
        "使用配置的 OpenAI 兼容中转站启动一个内置多轮工具调用 Coding Agent 工人（支持 read-only 只读探路或 workspace-write 改码，默认支持多模态 read_image 与初始 images 传图，支持自定义 reasoningEffort 与 sessionId 断点续聊返工）。",
      inputSchema: {
        name: z.string().min(1).describe("工人角色名称，例如 repo-mapper、impl-auth"),
        task: z.string().min(1).describe("下发给底层工人的具体任务指令"),
        workdir: z.string().min(1).describe("严格沙箱化的工作目录绝对路径（并行写任务可传独立 git worktree 路径）"),
        mode: z.enum(["read-only", "workspace-write"]).optional().describe("工作模式：只读探路或允许改码执行命令"),
        providerId: z.string().optional().describe("中转站 ID，默认使用 bottomTier.providerId"),
        model: z.string().optional().describe("覆盖使用的模型名称"),
        reasoningEffort: z.enum(["off", "low", "high", "max"]).optional().describe("思考深度：off/low/high/max"),
        sessionId: z.string().optional().describe("复用先前会话 ID 以保留上下文并续聊返工"),
        maxSteps: z.number().int().min(1).max(60).optional().describe("最大工具调用轮数（1-60）"),
        images: z
          .array(z.string())
          .max(16)
          .optional()
          .describe("可选，初始任务附带的工作区图片路径列表（最多 16 张，需中转站启用 supportsVision）"),
        wait: z.boolean().optional().describe("是否同步等待该工人执行完成后再返回，默认 false"),
      },
    },
    async (args) => {
      try {
        const { worker, promise } = agentManager.startWorker(args);
        if (args.wait === true) {
          await promise;
        }
        const formatted = store.formatWorker(worker, { includeTrace: false });
        const summary =
          formatted.status === "running"
            ? `已启动底层工人 "${formatted.name}" (workerId=${formatted.id}, sessionId=${formatted.sessionId}, mode=${formatted.mode}, provider=${formatted.providerId}, model=${formatted.model}, reasoning=${formatted.reasoningEffort})。可用 wait_workers 或 get_worker_status 获取结果。`
            : `底层工人 "${formatted.name}" 已结束 (status=${formatted.status}, workerId=${formatted.id}, sessionId=${formatted.sessionId}, steps=${formatted.steps}, modifiedFiles=${formatted.modifiedFiles.length}):\n${formatted.error ? `错误: ${formatted.error}` : formatted.finalOutput}`;

        return {
          content: [{ type: "text", text: summary }],
          structuredContent: ensureWithinSizeBudget({
            worker: formatted,
          }),
        };
      } catch (err) {
        if (err?.code === "MISSING_API_KEY") {
          return makeToolError(err.message, {
            errorCode: "MISSING_API_KEY",
            providerId: err.providerId,
            message: err.message,
          });
        }
        return makeToolError(`启动底层工人失败: ${err.message}`, {
          errorCode: "START_WORKER_FAILED",
          message: err.message,
        });
      }
    }
  );

  server.registerTool(
    "get_worker_status",
    {
      title: "查询底层工人状态",
      description: "查询指定 workerId 的详细执行状态、输出与轨迹，或列出全部底层工人摘要。",
      inputSchema: {
        workerId: z.string().optional().describe("可选，指定单个工人 ID；留空返回全部工人摘要"),
        includeTrace: z.boolean().optional().describe("是否包含步骤级工具调用轨迹"),
      },
    },
    async (args) => {
      if (args.workerId) {
        const worker = store.getWorker(args.workerId);
        if (!worker) {
          return makeToolError(`未找到 workerId="${args.workerId}"`);
        }
        const includeTrace = args.includeTrace !== false;
        const formatted = store.formatWorker(worker, { includeTrace });
        return {
          content: [{ type: "text", text: JSON.stringify(formatted, null, 2) }],
          structuredContent: ensureWithinSizeBudget({ worker: formatted }),
        };
      }

      const includeTrace = args.includeTrace === true;
      const workers = store.workers.slice(0, 40).map((w) =>
        store.formatWorker(w, { includeTrace, maxTraceEntries: 25, maxOutputChars: 4000 })
      );
      const summary = {
        total: store.workers.length,
        running: store.workers.filter((w) => w.status === "running").length,
        workers,
      };
      return {
        content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
        structuredContent: ensureWithinSizeBudget(summary),
      };
    }
  );

  server.registerTool(
    "wait_workers",
    {
      title: "等待底层工人完成",
      description: "阻塞等待一组指定 workerIds 全部进入终态（done/error/aborted）或达到超时时间。",
      inputSchema: {
        workerIds: z.array(z.string().min(1)).min(1).describe("需要等待的 workerId 列表"),
        timeoutSeconds: z.number().min(1).max(600).optional().describe("超时秒数，默认 180 秒"),
      },
    },
    async (args) => {
      const result = await agentManager.waitWorkers(args.workerIds, args.timeoutSeconds);
      const safeResult = ensureWithinSizeBudget(result);
      const lines = [
        `wait_workers: completed=${safeResult.completed}, timedOut=${safeResult.timedOut}, pending=${safeResult.pendingIds.length}`,
      ];
      for (const w of safeResult.workers) {
        lines.push(
          `\n[${w.name} | ${w.id} | session=${w.sessionId} | ${w.status} | steps=${w.steps} | modified=${w.modifiedFiles.length}]\n${
            w.error ? `ERROR: ${w.error}` : w.finalOutput
          }`
        );
      }
      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: safeResult,
      };
    }
  );

  server.registerTool(
    "stop_worker",
    {
      title: "中止底层工人",
      description: "立即中止指定正在运行或排队的底层工人（取消进行中的 HTTP 请求与子命令进程）。",
      inputSchema: {
        workerId: z.string().min(1).describe("要中止的 workerId"),
      },
    },
    async (args) => {
      try {
        const worker = agentManager.stopWorker(args.workerId);
        const formatted = store.formatWorker(worker, { includeTrace: false });
        return {
          content: [{ type: "text", text: `已发送中止信号给工人 "${formatted.name}" (${formatted.id})。` }],
          structuredContent: ensureWithinSizeBudget({ ok: true, worker: formatted }),
        };
      } catch (err) {
        return makeToolError(err.message);
      }
    }
  );

  // =========================================================
  // 3. App-Only Tools (仅 UI 可调用，对模型隐藏)
  // =========================================================

  server.registerTool(
    "app_get_state",
    {
      title: "获取控制台完整状态",
      description: "App-Only：拉取最新配置、脱敏中转站列表、底层工人列表与 AGY 模型目录。",
      inputSchema: z
        .object({
          includeTrace: z.boolean().optional(),
        })
        .passthrough(),
      _meta: APP_ONLY_META,
    },
    async (args) => {
      const state = ensureWithinSizeBudget(
        store.getDashboardState({ includeTrace: args?.includeTrace !== false })
      );
      return {
        content: [{ type: "text", text: "ok" }],
        structuredContent: state,
      };
    }
  );

  server.registerTool(
    "app_save_config",
    {
      title: "保存三层配置",
      description: "App-Only：保存顶/中/底层模型、思考深度、并发数、最大步数与编排策略开关。",
      inputSchema: z.object({}).passthrough(),
      _meta: APP_ONLY_META,
    },
    async (args) => {
      try {
        store.saveConfig(args);
        const state = ensureWithinSizeBudget({
          ok: true,
          ...store.getDashboardState({ includeTrace: true }),
        });
        return {
          content: [{ type: "text", text: "配置已保存" }],
          structuredContent: state,
        };
      } catch (err) {
        return makeToolError(`保存配置失败: ${err.message}`);
      }
    }
  );

  server.registerTool(
    "app_upsert_provider",
    {
      title: "新增或更新中转站",
      description:
        "App-Only：新增或更新 OpenAI 兼容中转站（含 contextWindow、maxTokens、supportsVision、maxRequestImages），并安全写入本机 secrets.json（绝不返回明文密钥）。",
      inputSchema: z
        .object({
          contextWindow: z.union([z.number(), z.string(), z.null()]).optional(),
          maxTokens: z.union([z.number(), z.string(), z.null()]).optional(),
          supportsVision: z.boolean().optional(),
          maxRequestImages: z.union([z.number(), z.string(), z.null()]).optional(),
        })
        .passthrough(),
      _meta: APP_ONLY_META,
    },
    async (args) => {
      try {
        const provider = store.upsertProvider(args);
        const state = ensureWithinSizeBudget({
          ok: true,
          provider,
          ...store.getDashboardState({ includeTrace: true }),
        });
        return {
          content: [{ type: "text", text: `已保存中转站 ${provider.displayName} (${provider.id})` }],
          structuredContent: state,
        };
      } catch (err) {
        return makeToolError(`保存中转站失败: ${err.message}`);
      }
    }
  );

  server.registerTool(
    "app_delete_provider",
    {
      title: "删除中转站",
      description: "App-Only：删除指定中转站配置及其本机存储的密钥。",
      inputSchema: z
        .object({
          providerId: z.string().optional(),
          id: z.string().optional(),
        })
        .passthrough(),
      _meta: APP_ONLY_META,
    },
    async (args) => {
      try {
        const targetId = args?.providerId || args?.id;
        const deletedId = store.deleteProvider(targetId);
        const state = ensureWithinSizeBudget({
          ok: true,
          deletedId,
          ...store.getDashboardState({ includeTrace: true }),
        });
        return {
          content: [{ type: "text", text: `已删除中转站 ${deletedId}` }],
          structuredContent: state,
        };
      } catch (err) {
        return makeToolError(`删除中转站失败: ${err.message}`);
      }
    }
  );

  server.registerTool(
    "app_test_provider",
    {
      title: "测试中转站连通性",
      description: "App-Only：测试指定中转站的 /models 连通性与延迟，可选发送极简 /chat/completions 探测。",
      inputSchema: z
        .object({
          providerId: z.string().optional(),
          id: z.string().optional(),
          pingChat: z.boolean().optional(),
          model: z.string().optional(),
        })
        .passthrough(),
      _meta: APP_ONLY_META,
    },
    async (args) => {
      try {
        const targetId = args?.providerId || args?.id;
        const result = await agentManager.testProvider({
          providerId: targetId,
          pingChat: Boolean(args?.pingChat),
          model: args?.model,
        });
        return {
          content: [{ type: "text", text: result.message }],
          structuredContent: result,
        };
      } catch (err) {
        return makeToolError(`测试连通性失败: ${err.message}`, {
          ok: false,
          error: err.message,
          message: err.message,
        });
      }
    }
  );

  server.registerTool(
    "app_stop_worker",
    {
      title: "中止工人任务",
      description: "App-Only：从 UI 看板中止指定运行中的底层工人。",
      inputSchema: z
        .object({
          workerId: z.string().optional(),
          id: z.string().optional(),
        })
        .passthrough(),
      _meta: APP_ONLY_META,
    },
    async (args) => {
      try {
        const targetId = args?.workerId || args?.id;
        const worker = agentManager.stopWorker(targetId);
        const formatted = store.formatWorker(worker, { includeTrace: true });
        const state = ensureWithinSizeBudget({
          ok: true,
          worker: formatted,
          ...store.getDashboardState({ includeTrace: true }),
        });
        return {
          content: [{ type: "text", text: `已中止任务 ${targetId}` }],
          structuredContent: state,
        };
      } catch (err) {
        return makeToolError(`中止任务失败: ${err.message}`);
      }
    }
  );

  server.registerTool(
    "app_clear_finished_workers",
    {
      title: "清空已结束任务",
      description: "App-Only：清空所有非运行状态（done/error/aborted）的底层工人记录。",
      inputSchema: z.object({}).passthrough(),
      _meta: APP_ONLY_META,
    },
    async () => {
      const removedCount = store.clearFinishedWorkers();
      const state = ensureWithinSizeBudget({
        ok: true,
        removedCount,
        ...store.getDashboardState({ includeTrace: true }),
      });
      return {
        content: [{ type: "text", text: `已清空 ${removedCount} 条已结束任务记录` }],
        structuredContent: state,
      };
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[hybrid-swarm] MCP Server started (dataDir=${dataDir}, uiHtml=${uiHtml})`);
}

main().catch((err) => {
  console.error(`[hybrid-swarm] Fatal error: ${err?.stack || err}`);
  process.exit(1);
});
