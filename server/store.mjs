import fs from "node:fs";
import path from "node:path";
import os from "node:os";

/**
 * Antigravity 可选模型目录（严格对齐宿主支持列表）
 */
export const AGY_MODELS = [
  { id: "gemini-4-neon-xhigh", label: "Gemini 4 Neon (Extra High)", group: "Gemini 4 Neon" },
  { id: "gemini-4-neon-high", label: "Gemini 4 Neon (High)", group: "Gemini 4 Neon" },
  { id: "gemini-4-neon-medium", label: "Gemini 4 Neon (Medium)", group: "Gemini 4 Neon" },
  { id: "gemini-4-neon-low", label: "Gemini 4 Neon (Low)", group: "Gemini 4 Neon" },

  { id: "gemini-4-hydrogen-xhigh", label: "Gemini 4 Hydrogen (Extra High)", group: "Gemini 4 Hydrogen" },
  { id: "gemini-4-hydrogen-high", label: "Gemini 4 Hydrogen (High)", group: "Gemini 4 Hydrogen" },
  { id: "gemini-4-hydrogen-medium", label: "Gemini 4 Hydrogen (Medium)", group: "Gemini 4 Hydrogen" },
  { id: "gemini-4-hydrogen-low", label: "Gemini 4 Hydrogen (Low)", group: "Gemini 4 Hydrogen" },

  { id: "gemini-4-carbon-high", label: "Gemini 4 Carbon (High)", group: "Gemini 4 Carbon" },
  { id: "gemini-4-carbon-medium", label: "Gemini 4 Carbon (Medium)", group: "Gemini 4 Carbon" },
  { id: "gemini-4-carbon-low", label: "Gemini 4 Carbon (Low)", group: "Gemini 4 Carbon" },

  { id: "claude-opus-5-5-high", label: "Claude Opus 5.5 (High)", group: "Claude Opus 5.5" },
  { id: "claude-opus-5-5-medium", label: "Claude Opus 5.5 (Medium)", group: "Claude Opus 5.5" },
  { id: "claude-opus-5-5-low", label: "Claude Opus 5.5 (Low)", group: "Claude Opus 5.5" },

  { id: "claude-sonnet-5-5-high", label: "Claude Sonnet 5.5 (High)", group: "Claude Sonnet 5.5" },
  { id: "claude-sonnet-5-5-medium", label: "Claude Sonnet 5.5 (Medium)", group: "Claude Sonnet 5.5" },
  { id: "claude-sonnet-5-5-low", label: "Claude Sonnet 5.5 (Low)", group: "Claude Sonnet 5.5" },
];

const AGY_MODEL_MAP = new Map(AGY_MODELS.map((m) => [m.id, m.label]));

export const VALID_MID_MODES = new Set(["auto", "always", "off"]);
export const VALID_REASONING_EFFORTS = new Set(["off", "low", "high", "max"]);
export const VALID_WORKER_MODES = new Set(["read-only", "workspace-write"]);

export function getDefaultDataDir() {
  return path.join(os.homedir(), ".gemini", "config", "plugins", "hybrid-swarm", ".data");
}

export function createDefaultConfig() {
  return {
    topTier: {
      model: "gemini-4-neon-high",
      label: "Gemini 4 Neon (High)",
    },
    midTier: {
      enabledMode: "auto",
      model: "gemini-4-hydrogen-high",
      label: "Gemini 4 Hydrogen (High)",
    },
    bottomTier: {
      providerId: "custom-relay",
      model: "deepseek-chat",
      reasoningEffort: "high",
      defaultMode: "read-only",
      maxConcurrency: 4,
      maxSteps: 20,
    },
    strategies: {
      phase1CoordMapOnly: true,
      autoWorktreeOnWrite: true,
      skipMidTierForSmallTasks: true,
    },
    providers: [
      {
        id: "custom-relay",
        displayName: "OpenAI-Compatible Relay",
        baseURL: "https://api.example.com/v1",
        apiKeyEnv: "RELAY_API_KEY",
        defaultModel: "deepseek-chat",
        models: ["deepseek-chat", "deepseek-reasoner"],
        supportsReasoning: true,
        contextWindow: 800000,
        maxTokens: 16384,
        supportsVision: true,
        maxRequestImages: 16,
      },
    ],
  };
}

function clampInt(val, min, max, fallback) {
  if (val === undefined || val === null || val === "") return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeModelsList(rawModels, defaultModel) {
  let list = [];
  if (Array.isArray(rawModels)) {
    list = rawModels.map((s) => String(s ?? "").trim()).filter(Boolean);
  } else if (typeof rawModels === "string") {
    list = rawModels
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const seen = new Set();
  const unique = [];
  for (const m of list) {
    if (!seen.has(m)) {
      seen.add(m);
      unique.push(m);
    }
  }
  const trimmedDefault = typeof defaultModel === "string" ? defaultModel.trim() : "";
  if (trimmedDefault && !seen.has(trimmedDefault)) {
    unique.unshift(trimmedDefault);
  }
  return unique;
}

function normalizeProvider(raw, existing = null) {
  const id = String(raw?.id ?? "").trim();
  if (!id) throw new Error("Provider id 不能为空");
  if (!/^[a-zA-Z0-9._-]+$/.test(id)) {
    throw new Error("Provider id 仅支持字母、数字、点、下划线和连字符");
  }

  const baseURL = String(raw?.baseURL ?? "").trim().replace(/\/+$/, "");
  if (!baseURL) throw new Error("Provider baseURL 不能为空");
  let parsedUrl;
  try {
    parsedUrl = new URL(baseURL);
  } catch {
    throw new Error(`无效的 baseURL: ${baseURL}`);
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error("baseURL 必须使用 http:// 或 https:// 协议");
  }

  const displayName = String(raw?.displayName ?? "").trim() || id;
  const rawDefault = String(raw?.defaultModel ?? "").trim();
  const models = normalizeModelsList(raw?.models, rawDefault);
  const defaultModel = rawDefault || models[0] || "";
  const apiKeyEnv = String(raw?.apiKeyEnv ?? "").trim();
  const supportsReasoning =
    raw?.supportsReasoning !== undefined
      ? raw.supportsReasoning !== false
      : existing
        ? existing.supportsReasoning !== false
        : true;

  const defaultMaxTokens = 16384;
  const contextWindow = clampInt(
    raw?.contextWindow !== undefined && raw?.contextWindow !== null && raw?.contextWindow !== ""
      ? raw.contextWindow
      : existing?.contextWindow,
    4096,
    4000000,
    800000
  );
  const maxTokens = clampInt(
    raw?.maxTokens !== undefined && raw?.maxTokens !== null && raw?.maxTokens !== ""
      ? raw.maxTokens
      : existing?.maxTokens,
    256,
    256000,
    defaultMaxTokens
  );
  const supportsVision =
    raw?.supportsVision !== undefined
      ? raw.supportsVision !== false
      : existing
        ? existing.supportsVision !== false
        : true;
  const maxRequestImages = clampInt(
    raw?.maxRequestImages !== undefined && raw?.maxRequestImages !== null && raw?.maxRequestImages !== ""
      ? raw.maxRequestImages
      : existing?.maxRequestImages,
    1,
    64,
    16
  );

  return {
    id,
    displayName,
    baseURL,
    apiKeyEnv,
    defaultModel,
    models,
    supportsReasoning,
    contextWindow,
    maxTokens,
    supportsVision,
    maxRequestImages,
  };
}

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8");
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[hybrid-swarm:store] 读取 JSON 失败 (${path.basename(filePath)}): ${err.message}`);
    return fallback;
  }
}

function safeWriteJson(filePath, data, { secret = false } = {}) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const payload = JSON.stringify(data, null, 2) + "\n";
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, payload, { encoding: "utf8", mode: secret ? 0o600 : 0o644 });
    try {
      fs.renameSync(tmpPath, filePath);
    } catch {
      // Windows 上若目标文件短暂被占用则回退直接覆盖写入
      fs.writeFileSync(filePath, payload, { encoding: "utf8", mode: secret ? 0o600 : 0o644 });
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // 忽略临时文件清理失败
      }
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw err;
  }
}

function truncateText(text, maxChars) {
  if (typeof text !== "string") return text;
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars) + `\n... [已截断，原始长度 ${text.length} 字符]`;
}

export class HybridSwarmStore {
  constructor(dataDir) {
    this.dataDir = path.resolve(dataDir || getDefaultDataDir());
    this.configPath = path.join(this.dataDir, "config.json");
    this.secretsPath = path.join(this.dataDir, "secrets.json");
    this.workersPath = path.join(this.dataDir, "workers.json");
    this.sessionsDir = path.join(this.dataDir, "sessions");

    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.sessionsDir, { recursive: true });

    this.config = this._loadConfig();
    this.secrets = this._loadSecrets();
    this.workers = this._loadWorkers();
  }

  _loadConfig() {
    const defaults = createDefaultConfig();
    const raw = safeReadJson(this.configPath, null);
    if (!raw || typeof raw !== "object") {
      safeWriteJson(this.configPath, defaults);
      return defaults;
    }

    const topModel = String(raw.topTier?.model || defaults.topTier.model);
    const midModel = String(raw.midTier?.model || defaults.midTier.model);
    const midMode = VALID_MID_MODES.has(raw.midTier?.enabledMode)
      ? raw.midTier.enabledMode
      : defaults.midTier.enabledMode;

    const reasoningEffort = VALID_REASONING_EFFORTS.has(raw.bottomTier?.reasoningEffort)
      ? raw.bottomTier.reasoningEffort
      : defaults.bottomTier.reasoningEffort;

    const defaultMode = VALID_WORKER_MODES.has(raw.bottomTier?.defaultMode)
      ? raw.bottomTier.defaultMode
      : defaults.bottomTier.defaultMode;

    let providers = defaults.providers;
    if (Array.isArray(raw.providers) && raw.providers.length > 0) {
      const parsed = [];
      for (const p of raw.providers) {
        try {
          parsed.push(normalizeProvider(p));
        } catch (err) {
          console.error(`[hybrid-swarm:store] 跳过无效 provider 配置: ${err.message}`);
        }
      }
      if (parsed.length > 0) providers = parsed;
    }

    const merged = {
      topTier: {
        model: topModel,
        label: String(raw.topTier?.label || AGY_MODEL_MAP.get(topModel) || topModel),
      },
      midTier: {
        enabledMode: midMode,
        model: midModel,
        label: String(raw.midTier?.label || AGY_MODEL_MAP.get(midModel) || midModel),
      },
      bottomTier: {
        providerId: String(raw.bottomTier?.providerId || providers[0]?.id || defaults.bottomTier.providerId),
        model: String(raw.bottomTier?.model || defaults.bottomTier.model),
        reasoningEffort,
        defaultMode,
        maxConcurrency: clampInt(raw.bottomTier?.maxConcurrency, 1, 16, defaults.bottomTier.maxConcurrency),
        maxSteps: clampInt(raw.bottomTier?.maxSteps, 1, 60, defaults.bottomTier.maxSteps),
      },
      strategies: {
        phase1CoordMapOnly: raw.strategies?.phase1CoordMapOnly !== false,
        autoWorktreeOnWrite: raw.strategies?.autoWorktreeOnWrite !== false,
        skipMidTierForSmallTasks: raw.strategies?.skipMidTierForSmallTasks !== false,
      },
      providers,
    };

    return merged;
  }

  _loadSecrets() {
    const raw = safeReadJson(this.secretsPath, {});
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string" && v.trim()) {
        out[k] = v.trim();
      }
    }
    return out;
  }

  _loadWorkers() {
    const raw = safeReadJson(this.workersPath, []);
    if (!Array.isArray(raw)) return [];
    let dirty = false;
    const nowIso = new Date().toISOString();
    const normalized = raw.slice(0, 100).map((w) => {
      if (w && w.status === "running") {
        dirty = true;
        return {
          ...w,
          status: "aborted",
          finishedAt: nowIso,
          error: w.error || "服务已重启，先前运行中的任务已中断",
        };
      }
      return w;
    });
    if (dirty) {
      safeWriteJson(this.workersPath, normalized);
    }
    return normalized;
  }

  _persistConfig() {
    safeWriteJson(this.configPath, this.config);
  }

  _persistSecrets() {
    safeWriteJson(this.secretsPath, this.secrets, { secret: true });
  }

  persistWorkers() {
    if (this.workers.length > 100) {
      this.workers = this.workers.slice(0, 100);
    }
    safeWriteJson(this.workersPath, this.workers);
  }

  /**
   * 仅在服务端内部调用：按优先级解析 API Key（secrets.json > 环境变量），绝不对外暴露
   */
  resolveApiKey(provider) {
    if (!provider) return "";
    const stored = this.secrets[provider.id];
    if (typeof stored === "string" && stored.trim()) {
      return stored.trim();
    }
    if (provider.apiKeyEnv) {
      const envVal = process.env[provider.apiKeyEnv];
      if (typeof envVal === "string" && envVal.trim()) {
        return envVal.trim();
      }
    }
    return "";
  }

  getKeyStatus(provider) {
    const stored = this.secrets[provider.id];
    if (typeof stored === "string" && stored.trim()) {
      return { hasApiKey: true, keySource: "stored" };
    }
    if (provider.apiKeyEnv) {
      const envVal = process.env[provider.apiKeyEnv];
      if (typeof envVal === "string" && envVal.trim()) {
        return { hasApiKey: true, keySource: "env" };
      }
    }
    return { hasApiKey: false, keySource: "none" };
  }

  getProviderById(providerId) {
    return this.config.providers.find((p) => p.id === providerId) || null;
  }

  /**
   * 返回脱敏后的 provider 列表（只包含 hasApiKey 与 keySource，绝不含明文 key）
   */
  getSanitizedProviders() {
    return this.config.providers.map((p) => {
      const { hasApiKey, keySource } = this.getKeyStatus(p);
      const defaultMaxTokens = 16384;
      return {
        id: p.id,
        displayName: p.displayName,
        baseURL: p.baseURL,
        defaultModel: p.defaultModel,
        models: [...p.models],
        apiKeyEnv: p.apiKeyEnv || "",
        supportsReasoning: p.supportsReasoning !== false,
        contextWindow: clampInt(p.contextWindow, 4096, 4000000, 800000),
        maxTokens: clampInt(p.maxTokens, 256, 256000, defaultMaxTokens),
        supportsVision: p.supportsVision !== false,
        maxRequestImages: clampInt(p.maxRequestImages, 1, 64, 16),
        hasApiKey,
        keySource,
      };
    });
  }

  getPublicConfig() {
    return {
      topTier: { ...this.config.topTier },
      midTier: { ...this.config.midTier },
      bottomTier: { ...this.config.bottomTier },
      strategies: { ...this.config.strategies },
    };
  }

  saveConfig(input) {
    const patch = input && typeof input === "object" && input.config && typeof input.config === "object"
      ? input.config
      : input || {};

    if (patch.topTier && typeof patch.topTier === "object") {
      const model = String(patch.topTier.model ?? this.config.topTier.model).trim() || this.config.topTier.model;
      const label = AGY_MODEL_MAP.get(model) || String(patch.topTier.label ?? "").trim() || model;
      this.config.topTier = { model, label };
    }

    if (patch.midTier && typeof patch.midTier === "object") {
      const model = String(patch.midTier.model ?? this.config.midTier.model).trim() || this.config.midTier.model;
      const label = AGY_MODEL_MAP.get(model) || String(patch.midTier.label ?? "").trim() || model;
      const enabledMode = VALID_MID_MODES.has(patch.midTier.enabledMode)
        ? patch.midTier.enabledMode
        : this.config.midTier.enabledMode;
      this.config.midTier = { enabledMode, model, label };
    }

    if (patch.bottomTier && typeof patch.bottomTier === "object") {
      const bt = patch.bottomTier;
      const nextProviderId = String(bt.providerId ?? this.config.bottomTier.providerId).trim();
      const nextModel = String(bt.model ?? this.config.bottomTier.model).trim();
      this.config.bottomTier = {
        providerId: nextProviderId || this.config.bottomTier.providerId,
        model: nextModel || this.config.bottomTier.model,
        reasoningEffort: VALID_REASONING_EFFORTS.has(bt.reasoningEffort)
          ? bt.reasoningEffort
          : this.config.bottomTier.reasoningEffort,
        defaultMode: VALID_WORKER_MODES.has(bt.defaultMode)
          ? bt.defaultMode
          : this.config.bottomTier.defaultMode,
        maxConcurrency: clampInt(bt.maxConcurrency, 1, 16, this.config.bottomTier.maxConcurrency),
        maxSteps: clampInt(bt.maxSteps, 1, 60, this.config.bottomTier.maxSteps),
      };
    }

    if (patch.strategies && typeof patch.strategies === "object") {
      const st = patch.strategies;
      this.config.strategies = {
        phase1CoordMapOnly:
          typeof st.phase1CoordMapOnly === "boolean"
            ? st.phase1CoordMapOnly
            : this.config.strategies.phase1CoordMapOnly,
        autoWorktreeOnWrite:
          typeof st.autoWorktreeOnWrite === "boolean"
            ? st.autoWorktreeOnWrite
            : this.config.strategies.autoWorktreeOnWrite,
        skipMidTierForSmallTasks:
          typeof st.skipMidTierForSmallTasks === "boolean"
            ? st.skipMidTierForSmallTasks
            : this.config.strategies.skipMidTierForSmallTasks,
      };
    }

    this._persistConfig();
    return this.getPublicConfig();
  }

  upsertProvider(input) {
    const raw = input && typeof input === "object" && input.provider && typeof input.provider === "object"
      ? { ...input.provider, apiKey: input.apiKey ?? input.provider.apiKey, clearApiKey: input.clearApiKey ?? input.provider.clearApiKey }
      : input || {};

    const existing = this.getProviderById(String(raw?.id ?? "").trim());
    const normalized = normalizeProvider(raw, existing);
    const idx = this.config.providers.findIndex((p) => p.id === normalized.id);
    if (idx >= 0) {
      this.config.providers[idx] = normalized;
    } else {
      this.config.providers.push(normalized);
    }

    // 处理密钥更新：仅当提供非空 apiKey 时写入；留空则保留现有密钥；显式 clearApiKey 时清除
    if (raw.clearApiKey === true) {
      if (Object.prototype.hasOwnProperty.call(this.secrets, normalized.id)) {
        delete this.secrets[normalized.id];
        this._persistSecrets();
      }
    } else if (typeof raw.apiKey === "string" && raw.apiKey.trim().length > 0) {
      this.secrets[normalized.id] = raw.apiKey.trim();
      this._persistSecrets();
    }

    this._persistConfig();
    const { hasApiKey, keySource } = this.getKeyStatus(normalized);
    return {
      ...normalized,
      hasApiKey,
      keySource,
    };
  }

  deleteProvider(providerId) {
    const id = String(providerId ?? "").trim();
    if (!id) throw new Error("providerId 不能为空");
    const idx = this.config.providers.findIndex((p) => p.id === id);
    if (idx < 0) {
      throw new Error(`未找到中转站: ${id}`);
    }
    this.config.providers.splice(idx, 1);

    if (Object.prototype.hasOwnProperty.call(this.secrets, id)) {
      delete this.secrets[id];
      this._persistSecrets();
    }

    // 若当前底层选中了被删除的 provider，则自动切换到首个剩余 provider（若有）
    if (this.config.bottomTier.providerId === id && this.config.providers.length > 0) {
      const fallback = this.config.providers[0];
      this.config.bottomTier.providerId = fallback.id;
      if (fallback.defaultModel) {
        this.config.bottomTier.model = fallback.defaultModel;
      }
    }

    this._persistConfig();
    return id;
  }

  addWorker(worker) {
    this.workers.unshift(worker);
    this.persistWorkers();
  }

  getWorker(workerId) {
    return this.workers.find((w) => w.id === workerId) || null;
  }

  clearFinishedWorkers() {
    const before = this.workers.length;
    this.workers = this.workers.filter((w) => w.status === "running");
    const removedCount = before - this.workers.length;
    if (removedCount > 0) {
      this.persistWorkers();
    }
    return removedCount;
  }

  /**
   * 序列化单个 worker，严格限制体积防止超过 MCP App 1 MiB 上限
   */
  formatWorker(w, { includeTrace = true, maxTraceEntries = 60, maxTraceDetailChars = 600, maxOutputChars = 12000 } = {}) {
    const now = Date.now();
    const startedMs = w.startedAt ? Date.parse(w.startedAt) : now;
    const elapsedMs =
      w.status === "running"
        ? Math.max(0, now - startedMs)
        : (typeof w.elapsedMs === "number" ? w.elapsedMs : 0);

    const provider = this.getProviderById(w.providerId);
    const contextWindow = clampInt(w.contextWindow, 4096, 4000000, provider?.contextWindow || 800000);
    const lastPromptTokens =
      typeof w.lastPromptTokens === "number" && Number.isFinite(w.lastPromptTokens)
        ? Math.max(0, Math.round(w.lastPromptTokens))
        : 0;
    const contextUsagePct =
      typeof w.contextUsagePct === "number" && Number.isFinite(w.contextUsagePct)
        ? Math.min(100, Math.max(0, Math.round(w.contextUsagePct * 10) / 10))
        : lastPromptTokens > 0
          ? Math.min(100, Math.round((lastPromptTokens / contextWindow) * 1000) / 10)
          : 0;
    const compactions =
      typeof w.compactions === "number" && Number.isFinite(w.compactions)
        ? Math.max(0, Math.round(w.compactions))
        : 0;

    const out = {
      id: w.id,
      name: w.name,
      task: truncateText(w.task || "", 2000),
      status: w.status,
      mode: w.mode,
      providerId: w.providerId,
      model: w.model,
      reasoningEffort: w.reasoningEffort,
      workdir: w.workdir,
      sessionId: w.sessionId,
      startedAt: w.startedAt,
      finishedAt: w.finishedAt || null,
      elapsedMs,
      steps: w.steps || 0,
      maxSteps: w.maxSteps || 20,
      contextWindow,
      lastPromptTokens,
      contextUsagePct,
      compactions,
      usage: {
        promptTokens: w.usage?.promptTokens || 0,
        completionTokens: w.usage?.completionTokens || 0,
        totalTokens: w.usage?.totalTokens || 0,
      },
      modifiedFiles: Array.isArray(w.modifiedFiles) ? [...w.modifiedFiles] : [],
      finalOutput: truncateText(w.finalOutput || "", maxOutputChars),
      error: w.error ? truncateText(String(w.error), 1500) : null,
    };

    if (includeTrace) {
      const rawTrace = Array.isArray(w.trace) ? w.trace : [];
      const sliced = rawTrace.length > maxTraceEntries ? rawTrace.slice(-maxTraceEntries) : rawTrace;
      out.trace = sliced.map((entry) => ({
        ts: entry.ts,
        step: entry.step,
        type: entry.type,
        ...(entry.tool ? { tool: entry.tool } : {}),
        ...(entry.summary ? { summary: truncateText(String(entry.summary), 300) } : {}),
        ...(entry.detail ? { detail: truncateText(String(entry.detail), maxTraceDetailChars) } : {}),
      }));
    } else {
      out.trace = [];
    }

    return out;
  }

  /**
   * 构造 UI / open_dashboard / app_get_state 统一状态快照（严格控制在 1 MiB 以内）
   */
  getDashboardState({ includeTrace = true } = {}) {
    const workerCount = this.workers.length;
    // 动态控制每个 worker 的 trace 和 output 预算，确保整体 JSON 远小于 1 MiB
    const maxWorkersInView = 40;
    const maxTraceEntries = workerCount > 15 ? 25 : 50;
    const maxTraceDetailChars = workerCount > 15 ? 300 : 500;
    const maxOutputChars = workerCount > 15 ? 4000 : 10000;

    return {
      config: this.getPublicConfig(),
      providers: this.getSanitizedProviders(),
      workers: this.workers.slice(0, maxWorkersInView).map((w) =>
        this.formatWorker(w, {
          includeTrace,
          maxTraceEntries,
          maxTraceDetailChars,
          maxOutputChars,
        })
      ),
      agyModels: AGY_MODELS,
    };
  }

  _sessionFilePath(sessionId) {
    const safeId = String(sessionId || "").replace(/[^a-zA-Z0-9._-]/g, "_");
    if (!safeId) throw new Error("无效的 sessionId");
    return path.join(this.sessionsDir, `${safeId}.json`);
  }

  loadSession(sessionId) {
    if (!sessionId) return null;
    try {
      const filePath = this._sessionFilePath(sessionId);
      return safeReadJson(filePath, null);
    } catch {
      return null;
    }
  }

  saveSession(sessionId, sessionData) {
    const filePath = this._sessionFilePath(sessionId);
    safeWriteJson(filePath, {
      ...sessionData,
      sessionId,
      updatedAt: new Date().toISOString(),
    });
  }
}
