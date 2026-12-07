import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { getOpenAiToolSchemas, executeWorkspaceTool } from "./workspace-tools.mjs";
import { VALID_REASONING_EFFORTS, VALID_WORKER_MODES } from "./store.mjs";

const REASONING_SEND_VALUES = new Set(["low", "high", "max"]);

function buildSystemPrompt(mode, workdir) {
  if (mode === "read-only") {
    return [
      "你是 Hybrid Swarm 底层只读探路与分析工人（Read-Only Coding Agent）。",
      `当前工作目录（严格沙箱）：${workdir}`,
      "可用工具：list_dir、read_file、grep_search（严禁尝试修改文件或运行命令）。",
      "核心要求：",
      "1. 所有结论必须基于工具实际读取到的源码事实，绝不可凭空猜测文件名、符号名或行号。",
      "2. 输出结构化的坐标地图（Coordinate Map）：精确列出相关文件路径、起止行号（file:line-line）、核心符号签名、调用关系，以及排查后确认无关的目录/文件。",
      "3. 保持精炼、高信息密度，方便上层架构师直接定位并亲读核心源码段落。",
    ].join("\n");
  }

  return [
    "你是 Hybrid Swarm 底层实操改码工人（Workspace-Write Coding Agent）。",
    `当前工作目录（严格沙箱）：${workdir}`,
    "可用工具：list_dir、read_file、grep_search、write_file、edit_file、run_command。",
    "核心要求：",
    "1. 修改任何文件前先用 read_file / grep_search 核对上下文与项目约定，严禁盲改。",
    "2. 优先使用 edit_file 执行小而精准的定向修改，避免无必要地重写整文件。",
    "3. 修改完成后，尽量通过 run_command（如语法检查、构建、单测）或 read_file 核验改动结果。",
    "4. 最终回复中清晰列出：修改的文件列表、关键改动摘要、验证命令与结果。",
  ].join("\n");
}

function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
}

function summarizeToolCall(name, args) {
  if (!args || typeof args !== "object") return name;
  switch (name) {
    case "list_dir":
      return `list_dir(${args.path || "."})`;
    case "read_file":
      return `read_file(${args.path || ""}${args.startLine ? `:${args.startLine}-${args.endLine || ""}` : ""})`;
    case "grep_search":
      return `grep_search("${args.pattern || ""}" in ${args.path || "."})`;
    case "write_file":
      return `write_file(${args.path || ""})`;
    case "edit_file":
      return `edit_file(${args.path || ""})`;
    case "run_command":
      return `run_command(${String(args.command || "").slice(0, 80)})`;
    default:
      return name;
  }
}

function extractReasoningText(msg) {
  if (!msg || typeof msg !== "object") return "";
  if (typeof msg.reasoning_content === "string" && msg.reasoning_content.trim()) {
    return msg.reasoning_content.trim();
  }
  if (typeof msg.reasoning === "string" && msg.reasoning.trim()) {
    return msg.reasoning.trim();
  }
  return "";
}

function extractMessageContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part.text === "string") return part.text;
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

export class RelayAgentManager {
  constructor(store) {
    this.store = store;
    this.events = new EventEmitter();
    this.events.setMaxListeners(100);
    // workerId -> { controller: AbortController, promise: Promise<void> }
    this.activeJobs = new Map();
    this.runningCount = 0;
    this.waitQueue = [];
  }

  _acquireSlot(signal) {
    const limit = Math.max(1, this.store.config.bottomTier.maxConcurrency || 4);
    if (this.runningCount < limit) {
      this.runningCount++;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error("任务在排队期间已中止"));
        return;
      }
      const entry = {
        resolve: () => {
          signal?.removeEventListener("abort", onAbort);
          this.runningCount++;
          resolve();
        },
        reject,
      };
      const onAbort = () => {
        const idx = this.waitQueue.indexOf(entry);
        if (idx >= 0) this.waitQueue.splice(idx, 1);
        reject(new Error("任务在排队期间已中止"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      this.waitQueue.push(entry);
    });
  }

  _releaseSlot() {
    this.runningCount = Math.max(0, this.runningCount - 1);
    const limit = Math.max(1, this.store.config.bottomTier.maxConcurrency || 4);
    while (this.runningCount < limit && this.waitQueue.length > 0) {
      const next = this.waitQueue.shift();
      next.resolve();
    }
  }

  /**
   * 测试中转站连通性（GET /models，可选极简 POST /chat/completions），绝不泄露明文密钥
   */
  async testProvider({ providerId, pingChat = false, model } = {}) {
    const provider = this.store.getProviderById(providerId);
    if (!provider) {
      throw new Error(`未找到中转站: ${providerId}`);
    }

    const { hasApiKey, keySource } = this.store.getKeyStatus(provider);
    const apiKey = this.store.resolveApiKey(provider);
    const base = provider.baseURL.replace(/\/+$/, "");

    const headers = { Accept: "application/json" };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const startedAt = Date.now();
    let statusCode = 0;
    let ok = false;
    let modelsCount = 0;
    let sampleModels = [];
    let error = null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${base}/models`, {
        method: "GET",
        headers,
        signal: controller.signal,
      });
      statusCode = res.status;
      const bodyText = await res.text();
      if (res.ok) {
        ok = true;
        try {
          const json = JSON.parse(bodyText);
          const list = Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : [];
          modelsCount = list.length;
          sampleModels = list
            .slice(0, 30)
            .map((m) => (typeof m === "string" ? m : m?.id || m?.name || ""))
            .filter(Boolean);
        } catch {
          // 某些中转站 /models 返回非标准 JSON，但状态码 200 仍视为连通
        }
      } else {
        error = `HTTP ${res.status}: ${bodyText.slice(0, 300)}`;
      }
    } catch (err) {
      error = err?.name === "AbortError" ? "请求 /models 超时（15s）" : `连接失败: ${err.message}`;
    } finally {
      clearTimeout(timer);
    }
    const latencyMs = Date.now() - startedAt;

    const result = {
      ok,
      providerId: provider.id,
      hasApiKey,
      keySource,
      statusCode,
      latencyMs,
      modelsCount,
      sampleModels,
      message: ok
        ? `连通正常 (HTTP ${statusCode}, ${latencyMs}ms${modelsCount ? `, 发现 ${modelsCount} 个模型` : ""})`
        : error || `连通失败 (HTTP ${statusCode})`,
      ...(error ? { error } : {}),
    };

    if (pingChat) {
      const targetModel = String(model || provider.defaultModel || provider.models[0] || "").trim();
      const chatStart = Date.now();
      const chatCtrl = new AbortController();
      const chatTimer = setTimeout(() => chatCtrl.abort(), 20000);
      try {
        const chatRes = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: targetModel,
            messages: [{ role: "user", content: "Reply with OK only." }],
            max_tokens: 16,
          }),
          signal: chatCtrl.signal,
        });
        result.chatStatusCode = chatRes.status;
        result.chatLatencyMs = Date.now() - chatStart;
        const chatText = await chatRes.text();
        if (chatRes.ok) {
          result.chatOk = true;
          result.ok = true;
          result.message = `${result.message}；对话测试通过 (HTTP ${chatRes.status}, ${result.chatLatencyMs}ms)`;
        } else {
          result.chatOk = false;
          result.chatError = `HTTP ${chatRes.status}: ${chatText.slice(0, 300)}`;
          result.ok = false;
          result.message = `对话测试失败: ${result.chatError}`;
        }
      } catch (err) {
        result.chatOk = false;
        result.chatStatusCode = 0;
        result.chatLatencyMs = Date.now() - chatStart;
        result.chatError = err?.name === "AbortError" ? "对话测试超时（20s）" : err.message;
        result.ok = false;
        result.message = `对话测试失败: ${result.chatError}`;
      } finally {
        clearTimeout(chatTimer);
      }
    }

    return result;
  }

  /**
   * 启动一个底层 Coding Agent Worker
   */
  startWorker(params) {
    const name = String(params?.name || "").trim();
    const task = String(params?.task || "").trim();
    const workdirRaw = String(params?.workdir || "").trim();

    if (!name) throw new Error("start_relay_worker 缺少必填参数 name");
    if (!task) throw new Error("start_relay_worker 缺少必填参数 task");
    if (!workdirRaw) throw new Error("start_relay_worker 缺少必填参数 workdir");

    const workdir = path.resolve(workdirRaw);
    if (!fs.existsSync(workdir) || !fs.statSync(workdir).isDirectory()) {
      throw new Error(`workdir 不存在或不是目录: ${workdir}`);
    }

    const bt = this.store.config.bottomTier;
    const providerId = String(params.providerId || bt.providerId || "").trim();
    const provider = this.store.getProviderById(providerId);
    if (!provider) {
      throw new Error(`未找到中转站 providerId="${providerId}"，请在 Hybrid Swarm 面板中配置。`);
    }

    const apiKey = this.store.resolveApiKey(provider);
    if (!apiKey) {
      const err = new Error(
        `MISSING_API_KEY: 中转站 "${provider.displayName}" (${provider.id}) 尚未配置 API Key。请调用 open_dashboard 让用户在插件面板中安全输入密钥，或设置环境变量 ${provider.apiKeyEnv || "(未指定)"}。`
      );
      err.code = "MISSING_API_KEY";
      err.providerId = provider.id;
      throw err;
    }

    const mode = VALID_WORKER_MODES.has(params.mode) ? params.mode : bt.defaultMode;
    const model = String(params.model || bt.model || provider.defaultModel || provider.models[0] || "").trim();
    if (!model) {
      throw new Error(`中转站 "${provider.id}" 未指定可用模型，请传入 model 或在面板配置默认模型。`);
    }

    const reasoningEffort = VALID_REASONING_EFFORTS.has(params.reasoningEffort)
      ? params.reasoningEffort
      : bt.reasoningEffort;

    const maxSteps = Math.max(1, Math.min(60, Math.round(Number(params.maxSteps) || bt.maxSteps || 20)));
    const sessionId = String(params.sessionId || "").trim() || makeId("sess");
    const workerId = makeId("w");
    const startedAt = new Date().toISOString();

    const worker = {
      id: workerId,
      name,
      task,
      status: "running",
      mode,
      providerId: provider.id,
      model,
      reasoningEffort,
      workdir,
      sessionId,
      startedAt,
      finishedAt: null,
      elapsedMs: 0,
      steps: 0,
      maxSteps,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      modifiedFiles: [],
      finalOutput: "",
      error: null,
      trace: [],
    };

    this.store.addWorker(worker);

    const controller = new AbortController();
    const promise = this._runWorkerLoop({
      worker,
      provider,
      apiKey,
      controller,
    });
    this.activeJobs.set(workerId, { controller, promise });

    return { worker, promise };
  }

  async _runWorkerLoop({ worker, provider, apiKey, controller }) {
    const startTs = Date.now();
    const modifiedFiles = new Set(worker.modifiedFiles);
    let slotAcquired = false;

    const pushTrace = (entry) => {
      worker.trace.push({
        ts: new Date().toISOString(),
        step: worker.steps,
        ...entry,
      });
      if (worker.trace.length > 200) {
        worker.trace = worker.trace.slice(-200);
      }
      worker.elapsedMs = Date.now() - startTs;
      this.store.persistWorkers();
    };

    try {
      await this._acquireSlot(controller.signal);
      slotAcquired = true;

      // 加载或初始化会话历史
      const priorSession = this.store.loadSession(worker.sessionId);
      let messages;
      const systemPrompt = buildSystemPrompt(worker.mode, worker.workdir);

      if (priorSession && Array.isArray(priorSession.messages) && priorSession.messages.length > 0) {
        messages = [...priorSession.messages];
        if (messages[0]?.role === "system") {
          messages[0] = { role: "system", content: systemPrompt };
        } else {
          messages.unshift({ role: "system", content: systemPrompt });
        }
        messages.push({ role: "user", content: worker.task });
      } else {
        messages = [
          { role: "system", content: systemPrompt },
          { role: "user", content: worker.task },
        ];
      }

      const tools = getOpenAiToolSchemas(worker.mode);
      const endpoint = `${provider.baseURL.replace(/\/+$/, "")}/chat/completions`;

      let completed = false;
      for (let step = 1; step <= worker.maxSteps; step++) {
        if (controller.signal.aborted) {
          throw Object.assign(new Error("任务已被用户或编排器中止"), { isAbort: true });
        }

        worker.steps = step;
        const body = {
          model: worker.model,
          messages,
          tools,
          tool_choice: "auto",
        };

        // 仅在 reasoningEffort 为 low/high/max 且中转站支持推理深度时发送 reasoning_effort；off 时严格省略
        if (
          provider.supportsReasoning !== false &&
          REASONING_SEND_VALUES.has(worker.reasoningEffort)
        ) {
          body.reasoning_effort = worker.reasoningEffort;
        }

        const response = await this._callChatCompletions(endpoint, apiKey, body, controller.signal);

        if (response.usage) {
          worker.usage.promptTokens += Number(response.usage.prompt_tokens || 0);
          worker.usage.completionTokens += Number(response.usage.completion_tokens || 0);
          worker.usage.totalTokens += Number(
            response.usage.total_tokens ||
              Number(response.usage.prompt_tokens || 0) + Number(response.usage.completion_tokens || 0)
          );
        }

        const choice = response.choices?.[0];
        const msg = choice?.message;
        if (!msg) {
          throw new Error("中转站响应缺少 choices[0].message");
        }

        const reasoningText = extractReasoningText(msg);
        if (reasoningText) {
          pushTrace({
            type: "thinking",
            summary: reasoningText.slice(0, 140),
            detail: reasoningText.slice(0, 1200),
          });
        }

        const assistantText = extractMessageContent(msg.content);
        const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

        if (toolCalls.length === 0) {
          messages.push({ role: "assistant", content: assistantText });
          worker.finalOutput = assistantText || "(模型未返回文本输出)";
          pushTrace({
            type: "assistant",
            summary: (assistantText || "(空输出)").slice(0, 160),
            detail: assistantText.slice(0, 1200),
          });
          completed = true;
          break;
        }

        // 记录带 tool_calls 的 assistant 消息
        messages.push({
          role: "assistant",
          content: assistantText || null,
          tool_calls: toolCalls,
        });

        if (assistantText) {
          pushTrace({
            type: "assistant",
            summary: assistantText.slice(0, 160),
            detail: assistantText.slice(0, 800),
          });
        }

        // 顺序执行本轮工具调用
        for (const tc of toolCalls) {
          if (controller.signal.aborted) {
            throw Object.assign(new Error("任务已被用户或编排器中止"), { isAbort: true });
          }

          const toolName = tc?.function?.name || "";
          const rawArgs = tc?.function?.arguments || "{}";
          let parsedArgs = {};
          let parseErr = null;
          try {
            parsedArgs = typeof rawArgs === "string" ? JSON.parse(rawArgs || "{}") : rawArgs || {};
          } catch (e) {
            parseErr = `参数 JSON 解析失败: ${e.message}`;
          }

          pushTrace({
            type: "tool_call",
            tool: toolName,
            summary: summarizeToolCall(toolName, parsedArgs),
            detail: typeof rawArgs === "string" ? rawArgs.slice(0, 600) : JSON.stringify(parsedArgs).slice(0, 600),
          });

          let toolOutput;
          if (parseErr) {
            toolOutput = `ERROR: ${parseErr}`;
          } else {
            try {
              toolOutput = await executeWorkspaceTool({
                mode: worker.mode,
                workdir: worker.workdir,
                toolName,
                args: parsedArgs,
                signal: controller.signal,
                modifiedFiles,
              });
            } catch (err) {
              if (controller.signal.aborted) {
                throw Object.assign(new Error("任务已被用户或编排器中止"), { isAbort: true });
              }
              toolOutput = `ERROR: ${err.message}`;
            }
          }

          worker.modifiedFiles = Array.from(modifiedFiles);
          const outputStr = String(toolOutput ?? "");
          pushTrace({
            type: "tool_result",
            tool: toolName,
            summary: outputStr.split(/\r?\n/)[0]?.slice(0, 160) || "(ok)",
            detail: outputStr.slice(0, 1000),
          });

          messages.push({
            role: "tool",
            tool_call_id: tc.id || makeId("call"),
            name: toolName,
            content: outputStr.length > 32000 ? outputStr.slice(0, 32000) + "\n... [工具输出已截断]" : outputStr,
          });
        }
      }

      // 若达到 maxSteps 仍未自然结束，做一次无工具收尾总结
      if (!completed && !controller.signal.aborted) {
        messages.push({
          role: "user",
          content: "已达到最大工具调用步数限制。请不再调用工具，立即基于已收集的事实给出完整总结。",
        });
        const wrapBody = {
          model: worker.model,
          messages,
        };
        if (
          provider.supportsReasoning !== false &&
          REASONING_SEND_VALUES.has(worker.reasoningEffort)
        ) {
          wrapBody.reasoning_effort = worker.reasoningEffort;
        }
        try {
          const wrapRes = await this._callChatCompletions(endpoint, apiKey, wrapBody, controller.signal);
          if (wrapRes.usage) {
            worker.usage.promptTokens += Number(wrapRes.usage.prompt_tokens || 0);
            worker.usage.completionTokens += Number(wrapRes.usage.completion_tokens || 0);
            worker.usage.totalTokens += Number(wrapRes.usage.total_tokens || 0);
          }
          const finalText = extractMessageContent(wrapRes.choices?.[0]?.message?.content);
          messages.push({ role: "assistant", content: finalText });
          worker.finalOutput = finalText || `[达到最大步数 ${worker.maxSteps}，已完成工具探索]`;
        } catch (wrapErr) {
          worker.finalOutput = `[达到最大步数 ${worker.maxSteps}，收尾汇总失败: ${wrapErr.message}]`;
        }
      }

      worker.modifiedFiles = Array.from(modifiedFiles);
      worker.status = "done";
      worker.finishedAt = new Date().toISOString();
      worker.elapsedMs = Date.now() - startTs;

      // 持久化会话上下文，供后续基于 sessionId 续聊返工
      this.store.saveSession(worker.sessionId, {
        workdir: worker.workdir,
        mode: worker.mode,
        providerId: worker.providerId,
        model: worker.model,
        messages,
      });
      this.store.persistWorkers();
    } catch (err) {
      const isAbort = err?.isAbort || err?.name === "AbortError" || controller.signal.aborted;
      worker.modifiedFiles = Array.from(modifiedFiles);
      worker.status = isAbort ? "aborted" : "error";
      worker.error = isAbort ? "任务已被中止" : String(err?.message || err);
      worker.finishedAt = new Date().toISOString();
      worker.elapsedMs = Date.now() - startTs;
      pushTrace({
        type: "error",
        summary: worker.error.slice(0, 160),
        detail: worker.error,
      });
      this.store.persistWorkers();
    } finally {
      if (slotAcquired) {
        this._releaseSlot();
      }
      this.activeJobs.delete(worker.id);
      this.events.emit("worker_done", worker.id);
    }
  }

  async _callChatCompletions(endpoint, apiKey, body, signal) {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
    });

    const rawText = await res.text();
    if (!res.ok) {
      // 严禁把 Authorization 或密钥带入错误信息
      throw new Error(`中转站请求失败 (HTTP ${res.status}): ${rawText.slice(0, 500)}`);
    }

    try {
      return JSON.parse(rawText);
    } catch (err) {
      throw new Error(`中转站返回非 JSON 响应: ${err.message} (${rawText.slice(0, 200)})`);
    }
  }

  stopWorker(workerId) {
    const worker = this.store.getWorker(workerId);
    if (!worker) {
      throw new Error(`未找到任务: ${workerId}`);
    }
    const job = this.activeJobs.get(workerId);
    if (job) {
      job.controller.abort();
    } else if (worker.status === "running") {
      worker.status = "aborted";
      worker.finishedAt = new Date().toISOString();
      worker.error = "任务已被中止";
      this.store.persistWorkers();
      this.events.emit("worker_done", workerId);
    }
    return worker;
  }

  async waitWorkers(workerIds, timeoutSeconds = 180) {
    const ids = Array.isArray(workerIds) ? workerIds.map((x) => String(x).trim()).filter(Boolean) : [];
    const timeoutMs = Math.max(1000, Math.min(600000, Number(timeoutSeconds || 180) * 1000));

    const getPending = () =>
      ids.filter((id) => {
        const w = this.store.getWorker(id);
        return w && w.status === "running";
      });

    if (getPending().length === 0) {
      return {
        completed: true,
        timedOut: false,
        pendingIds: [],
        workers: ids
          .map((id) => this.store.getWorker(id))
          .filter(Boolean)
          .map((w) => this.store.formatWorker(w, { includeTrace: false })),
      };
    }

    let timedOut = false;
    await new Promise((resolve) => {
      const checkDone = () => {
        if (getPending().length === 0) {
          cleanup();
          resolve();
        }
      };
      const timer = setTimeout(() => {
        timedOut = true;
        cleanup();
        resolve();
      }, timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        this.events.off("worker_done", checkDone);
      };
      this.events.on("worker_done", checkDone);
      checkDone();
    });

    const pendingIds = getPending();
    return {
      completed: pendingIds.length === 0,
      timedOut: timedOut && pendingIds.length > 0,
      pendingIds,
      workers: ids
        .map((id) => this.store.getWorker(id))
        .filter(Boolean)
        .map((w) => this.store.formatWorker(w, { includeTrace: false })),
    };
  }
}
