import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps/app-with-deps';

const FALLBACK_AGY_MODELS = [
  { id: 'gemini-4-neon-xhigh', label: 'Gemini 4 Neon (XHigh)', group: 'Gemini 4 Neon' },
  { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)', group: 'Gemini 4 Neon' },
  { id: 'gemini-4-neon-medium', label: 'Gemini 4 Neon (Medium)', group: 'Gemini 4 Neon' },
  { id: 'gemini-4-neon-low', label: 'Gemini 4 Neon (Low)', group: 'Gemini 4 Neon' },
  { id: 'gemini-4-hydrogen-xhigh', label: 'Gemini 4 Hydrogen (XHigh)', group: 'Gemini 4 Hydrogen' },
  { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)', group: 'Gemini 4 Hydrogen' },
  { id: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen (Medium)', group: 'Gemini 4 Hydrogen' },
  { id: 'gemini-4-hydrogen-low', label: 'Gemini 4 Hydrogen (Low)', group: 'Gemini 4 Hydrogen' },
  { id: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)', group: 'Gemini 4 Carbon' },
  { id: 'gemini-4-carbon-medium', label: 'Gemini 4 Carbon (Medium)', group: 'Gemini 4 Carbon' },
  { id: 'gemini-4-carbon-low', label: 'Gemini 4 Carbon (Low)', group: 'Gemini 4 Carbon' },
  { id: 'claude-opus-5-5-high', label: 'Claude Opus 5.5 (High)', group: 'Claude 5.5' },
  { id: 'claude-opus-5-5-medium', label: 'Claude Opus 5.5 (Medium)', group: 'Claude 5.5' },
  { id: 'claude-opus-5-5-low', label: 'Claude Opus 5.5 (Low)', group: 'Claude 5.5' },
  { id: 'claude-sonnet-5-5-high', label: 'Claude Sonnet 5.5 (High)', group: 'Claude 5.5' },
  { id: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)', group: 'Claude 5.5' },
  { id: 'claude-sonnet-5-5-low', label: 'Claude Sonnet 5.5 (Low)', group: 'Claude 5.5' },
];

const AGY_BASE_FALLBACK_ORDER = [
  { baseId: 'gemini-4-neon', label: 'Gemini 4 Neon', efforts: ['low', 'medium', 'high', 'xhigh'] },
  { baseId: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', efforts: ['low', 'medium', 'high', 'xhigh'] },
  { baseId: 'gemini-4-carbon', label: 'Gemini 4 Carbon', efforts: ['low', 'medium', 'high'] },
  { baseId: 'claude-opus-5-5', label: 'Claude Opus 5.5', efforts: ['low', 'medium', 'high'] },
  { baseId: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', efforts: ['low', 'medium', 'high'] },
];

const AGY_EFFORT_ORDER = ['low', 'medium', 'high', 'xhigh'];
const AGY_EFFORT_META = {
  low: { zh: '低', en: 'Low', fullEn: 'Low' },
  medium: { zh: '中', en: 'Med', fullEn: 'Medium' },
  high: { zh: '高', en: 'High', fullEn: 'High' },
  xhigh: { zh: '极高', en: 'XHigh', fullEn: 'XHigh' },
};

const DEFAULT_CONFIG = {
  topTier: { model: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' },
  midTier: { enabledMode: 'auto', model: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)' },
  bottomTier: {
    providerId: 'custom-relay',
    model: 'deepseek-chat',
    reasoningEffort: 'high',
    defaultMode: 'read-only',
    maxConcurrency: 4,
    maxSteps: 20,
  },
  strategies: {
    phase1CoordMapOnly: true,
    autoWorktreeOnWrite: true,
    skipMidTierForSmallTasks: true,
  },
};

const REASONING_OPTIONS = [
  { value: 'off', zh: '关闭', en: 'Off' },
  { value: 'low', zh: '低', en: 'Low' },
  { value: 'high', zh: '高', en: 'High' },
  { value: 'max', zh: '极高', en: 'Max' },
];

const MID_MODE_OPTIONS = [
  { value: 'auto', label: '智能按复杂度' },
  { value: 'always', label: '始终启用' },
  { value: 'off', label: '关闭' },
];

const WORKER_MODE_OPTIONS = [
  { value: 'read-only', label: '只读探路' },
  { value: 'workspace-write', label: '可写修改' },
];

const STATUS_META = {
  running: { label: '运行中', cls: 'pill-success', pulse: true },
  done: { label: '已完成', cls: 'pill-info', pulse: false },
  error: { label: '失败', cls: 'pill-danger', pulse: false },
  aborted: { label: '已中止', cls: 'pill-warning', pulse: false },
};

const TRACE_TYPE_META = {
  thinking: { label: '思考', cls: 'pill-info' },
  tool_call: { label: '工具调用', cls: 'pill-warning' },
  tool_result: { label: '工具结果', cls: 'pill-success' },
  assistant: { label: '回复', cls: 'pill-info' },
  compaction: { label: '自动压缩', cls: 'pill-info' },
  retry: { label: '重试', cls: 'pill-warning' },
  error: { label: '错误', cls: 'pill-danger' },
};

// Runtime UI state
const ui = {
  connected: false,
  loading: true,
  refreshing: false,
  savingConfig: false,
  errorBanner: '',
  activeTab: 'config', // 'config' | 'workers'
  hostCapabilities: {},
  serverState: {
    config: structuredClone(DEFAULT_CONFIG),
    providers: [],
    workers: [],
    agyModels: FALLBACK_AGY_MODELS,
  },
  draftConfig: structuredClone(DEFAULT_CONFIG),
  isConfigDirty: false,
  customModelMode: false,

  // Launch drawer
  launchOpen: false,
  launchTask: '',
  launchBusy: false,

  // Provider form & actions
  providerFormOpen: false,
  providerFormMode: 'create', // 'create' | 'edit'
  providerForm: createEmptyProviderForm(),
  providerFormBusy: false,
  showApiKeyText: false,
  confirmDeleteProviderId: null,
  testingProviderIds: new Set(),
  testResults: {}, // providerId -> result object
  testPingChat: {}, // providerId -> boolean

  // Workers board
  autoPoll: true,
  pollTimer: null,
  pollInFlight: false,
  clearingWorkers: false,
  stoppingWorkerIds: new Set(),
  expandedWorkerIds: new Set(),
  reworkWorkerId: null,
  reworkPromptMap: {}, // workerId -> text
  reworkBusy: false,

  // Toasts
  toasts: [],
};

let hasReceivedState = false;
let toastSeq = 0;

function createEmptyProviderForm() {
  return {
    id: '',
    displayName: '',
    baseURL: '',
    modelsText: '',
    defaultModel: '',
    apiKeyEnv: '',
    apiKey: '',
    clearApiKey: false,
    supportsReasoning: true,
    contextWindow: 800000,
    maxTokens: 16384,
    supportsVision: true,
    maxRequestImages: 16,
    hasStoredKey: false,
  };
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '-';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(1)}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  return `${mins}m ${secs}s`;
}

function computeElapsedMs(worker) {
  if (worker.status === 'running' && worker.startedAt) {
    const start = typeof worker.startedAt === 'number'
      ? worker.startedAt
      : Date.parse(worker.startedAt);
    if (Number.isFinite(start)) {
      return Math.max(0, Date.now() - start);
    }
  }
  return typeof worker.elapsedMs === 'number' ? worker.elapsedMs : 0;
}

function formatTimeShort(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('zh-CN', { hour12: false });
}

function formatNumber(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  return n.toLocaleString('en-US');
}

function formatCompactTokens(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1000000) {
    const val = Math.round((n / 1000000) * 10) / 10;
    return `${val}M`;
  }
  if (n >= 1000) {
    const val = Math.round((n / 1000) * 10) / 10;
    return `${val}K`;
  }
  return String(Math.round(n));
}

// ---------- AGY Base Model + Effort Helpers ----------

function getAgyBaseModelFamilies() {
  const models = Array.isArray(ui.serverState.agyModels) && ui.serverState.agyModels.length > 0
    ? ui.serverState.agyModels
    : FALLBACK_AGY_MODELS;

  const map = new Map();

  for (const m of models) {
    if (!m || typeof m.id !== 'string') continue;
    const match = /^(.+)-(low|medium|high|xhigh)$/.exec(m.id);
    if (match) {
      const baseId = match[1];
      const effort = match[2];
      const cleanLabel = (m.label || baseId).replace(/\s*\([^)]*\)\s*$/, '').trim() || baseId;
      if (!map.has(baseId)) {
        map.set(baseId, {
          baseId,
          label: cleanLabel,
          efforts: [],
          entries: {},
        });
      }
      const fam = map.get(baseId);
      if (!fam.efforts.includes(effort)) fam.efforts.push(effort);
      fam.entries[effort] = { id: m.id, label: m.label || `${cleanLabel} (${AGY_EFFORT_META[effort].fullEn})` };
    } else {
      if (!map.has(m.id)) {
        map.set(m.id, {
          baseId: m.id,
          label: m.label || m.id,
          efforts: [],
          entries: { default: { id: m.id, label: m.label || m.id } },
        });
      }
    }
  }

  if (map.size === 0) {
    for (const f of AGY_BASE_FALLBACK_ORDER) {
      const entries = {};
      for (const eff of f.efforts) {
        entries[eff] = {
          id: `${f.baseId}-${eff}`,
          label: `${f.label} (${AGY_EFFORT_META[eff].fullEn})`,
        };
      }
      map.set(f.baseId, {
        baseId: f.baseId,
        label: f.label,
        efforts: [...f.efforts],
        entries,
      });
    }
  }

  const families = Array.from(map.values()).map((fam) => ({
    ...fam,
    efforts: fam.efforts.sort(
      (a, b) => AGY_EFFORT_ORDER.indexOf(a) - AGY_EFFORT_ORDER.indexOf(b)
    ),
  }));

  const preferredOrder = AGY_BASE_FALLBACK_ORDER.map((x) => x.baseId);
  families.sort((a, b) => {
    const ia = preferredOrder.indexOf(a.baseId);
    const ib = preferredOrder.indexOf(b.baseId);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.baseId.localeCompare(b.baseId);
  });

  return families;
}

function parseAgyModelChoice(fullModelId, families) {
  const id = typeof fullModelId === 'string' ? fullModelId.trim() : '';
  const match = /^(.+)-(low|medium|high|xhigh)$/.exec(id);
  if (match) {
    const fam = families.find((f) => f.baseId === match[1]);
    if (fam) {
      return { baseId: fam.baseId, effort: match[2], family: fam };
    }
  }
  const direct = families.find((f) => f.baseId === id);
  if (direct) {
    const fallbackEffort = direct.efforts.includes('high')
      ? 'high'
      : (direct.efforts[direct.efforts.length - 1] || null);
    return { baseId: direct.baseId, effort: fallbackEffort, family: direct };
  }
  if (id) {
    return {
      baseId: id,
      effort: null,
      family: { baseId: id, label: id, efforts: [], entries: { default: { id, label: id } } },
      isCustom: true,
    };
  }
  const first = families[0];
  const fallbackEffort = first?.efforts.includes('high') ? 'high' : (first?.efforts[0] || null);
  return { baseId: first?.baseId || '', effort: fallbackEffort, family: first };
}

function buildAgyModelFromBaseAndEffort(baseId, desiredEffort, families) {
  const fam = families.find((f) => f.baseId === baseId);
  if (!fam) {
    return { model: baseId, label: baseId };
  }
  if (!fam.efforts.length) {
    const entry = fam.entries.default || { id: fam.baseId, label: fam.label };
    return { model: entry.id, label: entry.label };
  }
  let effort = desiredEffort;
  if (!effort || !fam.efforts.includes(effort)) {
    // Graceful fallback: e.g. xhigh -> high when switching to a model without xhigh
    if (fam.efforts.includes('high')) {
      effort = 'high';
    } else {
      effort = fam.efforts[fam.efforts.length - 1];
    }
  }
  const entry = fam.entries[effort];
  if (entry) {
    return { model: entry.id, label: entry.label };
  }
  const meta = AGY_EFFORT_META[effort] || { fullEn: effort };
  return {
    model: `${fam.baseId}-${effort}`,
    label: `${fam.label} (${meta.fullEn})`,
  };
}

function findAgyModelLabel(modelId) {
  const found = (ui.serverState.agyModels || FALLBACK_AGY_MODELS).find((m) => m.id === modelId);
  if (found) return found.label;
  const families = getAgyBaseModelFamilies();
  const parsed = parseAgyModelChoice(modelId, families);
  if (parsed.family && parsed.effort && parsed.family.entries[parsed.effort]) {
    return parsed.family.entries[parsed.effort].label;
  }
  return modelId;
}

// ---------- Safe Markdown ----------

function renderMarkdownSafe(text) {
  if (!text) return '<span class="field-hint">暂无输出</span>';
  const raw = String(text);
  const blocks = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = fenceRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', content: raw.slice(lastIndex, match.index) });
    }
    blocks.push({ type: 'code', lang: match[1] || '', content: match[2] || '' });
    lastIndex = fenceRegex.lastIndex;
  }
  if (lastIndex < raw.length) {
    blocks.push({ type: 'text', content: raw.slice(lastIndex) });
  }

  return blocks
    .map((block) => {
      if (block.type === 'code') {
        return `<pre><code>${escapeHtml(block.content.trimEnd())}</code></pre>`;
      }
      const lines = block.content.split(/\r?\n/);
      let html = '';
      let inList = false;

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          if (inList) {
            html += '</ul>';
            inList = false;
          }
          continue;
        }
        const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
        if (headingMatch) {
          if (inList) {
            html += '</ul>';
            inList = false;
          }
          const level = headingMatch[1].length;
          html += `<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`;
          continue;
        }
        const listMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
        if (listMatch) {
          if (!inList) {
            html += '<ul>';
            inList = true;
          }
          html += `<li>${renderInlineMarkdown(listMatch[1])}</li>`;
          continue;
        }
        if (inList) {
          html += '</ul>';
          inList = false;
        }
        html += `<p>${renderInlineMarkdown(line)}</p>`;
      }
      if (inList) html += '</ul>';
      return html;
    })
    .join('');
}

function renderInlineMarkdown(line) {
  let escaped = escapeHtml(line);
  escaped = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
  escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return escaped;
}

// ---------- Toasts & State Sync ----------

function showToast(message, type = 'info') {
  const id = ++toastSeq;
  ui.toasts.push({ id, message, type });
  renderToastsOnly();
  setTimeout(() => {
    ui.toasts = ui.toasts.filter((t) => t.id !== id);
    renderToastsOnly();
  }, 3200);
}

function renderToastsOnly() {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  container.innerHTML = ui.toasts
    .map((t) => `<div class="toast toast-${escapeHtml(t.type)}">${escapeHtml(t.message)}</div>`)
    .join('');
}

function normalizeStatePayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cfg = raw.config || {};
  const mergedConfig = {
    topTier: {
      ...DEFAULT_CONFIG.topTier,
      ...(cfg.topTier || {}),
    },
    midTier: {
      ...DEFAULT_CONFIG.midTier,
      ...(cfg.midTier || {}),
    },
    bottomTier: {
      ...DEFAULT_CONFIG.bottomTier,
      ...(cfg.bottomTier || {}),
    },
    strategies: {
      ...DEFAULT_CONFIG.strategies,
      ...(cfg.strategies || {}),
    },
  };

  return {
    config: mergedConfig,
    providers: Array.isArray(raw.providers) ? raw.providers : [],
    workers: Array.isArray(raw.workers) ? raw.workers : [],
    agyModels: Array.isArray(raw.agyModels) && raw.agyModels.length > 0
      ? raw.agyModels
      : FALLBACK_AGY_MODELS,
  };
}

function extractStructuredPayload(result) {
  if (!result || typeof result !== 'object') return null;
  if (result.structuredContent && typeof result.structuredContent === 'object') {
    return result.structuredContent;
  }
  const textBlock = Array.isArray(result.content)
    ? result.content.find((c) => c && c.type === 'text' && typeof c.text === 'string')
    : null;
  if (textBlock) {
    try {
      const parsed = JSON.parse(textBlock.text);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // plain text
    }
  }
  return null;
}

function extractErrorText(result, fallback = '操作失败') {
  if (!result) return fallback;
  const structured = result.structuredContent;
  if (structured && typeof structured.error === 'string' && structured.error) {
    return structured.error;
  }
  if (structured && typeof structured.message === 'string' && structured.message) {
    return structured.message;
  }
  const textBlock = Array.isArray(result.content)
    ? result.content.find((c) => c && c.type === 'text' && typeof c.text === 'string')
    : null;
  if (textBlock && textBlock.text) return textBlock.text;
  return fallback;
}

function applyServerState(payload, { forceSyncDraft = false } = {}) {
  const normalized = normalizeStatePayload(payload);
  if (!normalized) return;

  hasReceivedState = true;
  ui.loading = false;
  ui.errorBanner = '';
  ui.serverState = normalized;

  if (forceSyncDraft || !ui.isConfigDirty) {
    ui.draftConfig = structuredClone(normalized.config);
    ui.isConfigDirty = false;
    syncCustomModelMode();
  }

  syncPolling();
  render();
}

function syncCustomModelMode() {
  const provider = getSelectedProvider();
  const model = ui.draftConfig.bottomTier.model || '';
  const list = provider && Array.isArray(provider.models) ? provider.models : [];
  ui.customModelMode = Boolean(model) && list.length > 0 && !list.includes(model);
}

function getSelectedProvider() {
  const pid = ui.draftConfig.bottomTier.providerId;
  return ui.serverState.providers.find((p) => p.id === pid) || ui.serverState.providers[0] || null;
}

function reasoningLabel(effort) {
  const found = REASONING_OPTIONS.find((r) => r.value === effort);
  return found ? found.zh : effort || '高';
}

function hasRunningWorkers() {
  return ui.serverState.workers.some((w) => w.status === 'running');
}

function syncPolling() {
  const shouldPoll = ui.connected && ui.autoPoll && hasRunningWorkers();
  if (shouldPoll && !ui.pollTimer) {
    ui.pollTimer = setInterval(() => {
      if (!ui.pollInFlight && ui.autoPoll && hasRunningWorkers()) {
        refreshState({ silent: true });
      }
    }, 2500);
  } else if (!shouldPoll && ui.pollTimer) {
    clearInterval(ui.pollTimer);
    ui.pollTimer = null;
  }
}

setInterval(() => {
  if (ui.activeTab !== 'workers' || !hasRunningWorkers()) return;
  const nodes = document.querySelectorAll('[data-live-elapsed]');
  for (const el of nodes) {
    const workerId = el.getAttribute('data-live-elapsed');
    const worker = ui.serverState.workers.find((w) => w.id === workerId);
    if (worker && worker.status === 'running') {
      el.textContent = formatDuration(computeElapsedMs(worker));
    }
  }
}, 1000);

// MCP App instance — handlers MUST be registered BEFORE app.connect()
const app = new App({ name: 'Hybrid Swarm 控制台', version: '0.2.0' }, {});

app.ontoolinput = () => {
  if (!hasReceivedState) {
    ui.loading = true;
    render();
  }
};

app.ontoolresult = (result) => {
  if (result?.isError) {
    ui.loading = false;
    ui.errorBanner = extractErrorText(result, '加载控制台状态失败');
    render();
    return;
  }
  const payload = extractStructuredPayload(result);
  if (payload && (payload.config || payload.providers || payload.workers)) {
    applyServerState(payload);
  }
};

app.ontoolcancelled = () => {
  ui.loading = false;
  render();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function callTool(name, args = {}) {
  const result = await app.callServerTool({ name, arguments: args });
  if (result?.isError) {
    throw new Error(extractErrorText(result, `调用 ${name} 失败`));
  }
  return result;
}

async function refreshState({ silent = false } = {}) {
  if (ui.pollInFlight) return;
  ui.pollInFlight = true;
  if (!silent) {
    ui.refreshing = true;
    render();
  }
  try {
    const result = await callTool('app_get_state', {});
    const payload = extractStructuredPayload(result);
    if (payload) {
      applyServerState(payload);
    }
  } catch (err) {
    if (!silent) {
      showToast(err.message || '刷新状态失败', 'error');
    }
  } finally {
    ui.pollInFlight = false;
    ui.refreshing = false;
    syncPolling();
    if (!silent) render();
  }
}

async function saveConfig() {
  ui.savingConfig = true;
  render();
  try {
    const payload = {
      topTier: {
        model: ui.draftConfig.topTier.model,
        label: findAgyModelLabel(ui.draftConfig.topTier.model),
      },
      midTier: {
        enabledMode: ui.draftConfig.midTier.enabledMode,
        model: ui.draftConfig.midTier.model,
        label: findAgyModelLabel(ui.draftConfig.midTier.model),
      },
      bottomTier: {
        providerId: ui.draftConfig.bottomTier.providerId,
        model: (ui.draftConfig.bottomTier.model || '').trim(),
        reasoningEffort: ui.draftConfig.bottomTier.reasoningEffort,
        defaultMode: ui.draftConfig.bottomTier.defaultMode,
        maxConcurrency: clampInt(ui.draftConfig.bottomTier.maxConcurrency, 1, 16, 4),
        maxSteps: clampInt(ui.draftConfig.bottomTier.maxSteps, 1, 100, 20),
      },
      strategies: {
        phase1CoordMapOnly: Boolean(ui.draftConfig.strategies.phase1CoordMapOnly),
        autoWorktreeOnWrite: Boolean(ui.draftConfig.strategies.autoWorktreeOnWrite),
        skipMidTierForSmallTasks: Boolean(ui.draftConfig.strategies.skipMidTierForSmallTasks),
      },
    };

    const result = await callTool('app_save_config', payload);
    const data = extractStructuredPayload(result);
    if (data && data.config) {
      applyServerState(data, { forceSyncDraft: true });
    } else {
      ui.isConfigDirty = false;
      await refreshState({ silent: true });
    }
    showToast('梯队与策略配置已保存', 'success');
  } catch (err) {
    showToast(`保存失败：${err.message}`, 'error');
  } finally {
    ui.savingConfig = false;
    render();
  }
}

async function submitProviderForm() {
  const f = ui.providerForm;
  const id = f.id.trim();
  const displayName = f.displayName.trim();
  const baseURL = f.baseURL.trim();

  if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) {
    showToast('中转站 ID 仅支持字母、数字、点、下划线和短横线', 'error');
    return;
  }
  if (!displayName) {
    showToast('请填写显示名称', 'error');
    return;
  }
  if (!baseURL || !/^https?:\/\//i.test(baseURL)) {
    showToast('Base URL 必须以 http:// 或 https:// 开头', 'error');
    return;
  }

  const models = f.modelsText
    .split(/[\n,，]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const uniqueModels = [...new Set(models)];
  const defaultModel = f.defaultModel.trim() || uniqueModels[0] || '';
  if (defaultModel && !uniqueModels.includes(defaultModel)) {
    uniqueModels.unshift(defaultModel);
  }

  const defaultMaxTokens = 16384;
  const contextWindow = clampInt(f.contextWindow, 4096, 4000000, 800000);
  const maxTokens = clampInt(f.maxTokens, 256, 256000, defaultMaxTokens);
  const supportsVision = Boolean(f.supportsVision);
  const maxRequestImages = clampInt(f.maxRequestImages, 1, 64, 16);

  const args = {
    id,
    displayName,
    baseURL,
    models: uniqueModels,
    defaultModel,
    apiKeyEnv: f.apiKeyEnv.trim(),
    supportsReasoning: Boolean(f.supportsReasoning),
    contextWindow,
    maxTokens,
    supportsVision,
    maxRequestImages,
  };

  if (f.apiKey.trim()) {
    args.apiKey = f.apiKey.trim();
  } else if (f.clearApiKey) {
    args.clearApiKey = true;
  }

  ui.providerFormBusy = true;
  render();
  try {
    const result = await callTool('app_upsert_provider', args);
    const data = extractStructuredPayload(result);
    ui.providerFormOpen = false;
    ui.providerForm = createEmptyProviderForm();
    ui.showApiKeyText = false;
    if (data && data.providers) {
      applyServerState(data);
    } else {
      await refreshState({ silent: true });
    }
    showToast(`中转站「${displayName}」已保存`, 'success');
  } catch (err) {
    showToast(`保存中转站失败：${err.message}`, 'error');
  } finally {
    ui.providerFormBusy = false;
    render();
  }
}

async function deleteProvider(providerId) {
  try {
    const result = await callTool('app_delete_provider', { providerId });
    const data = extractStructuredPayload(result);
    ui.confirmDeleteProviderId = null;
    delete ui.testResults[providerId];
    if (data && data.providers) {
      applyServerState(data);
    } else {
      await refreshState({ silent: true });
    }
    showToast(`已删除中转站 ${providerId}`, 'success');
  } catch (err) {
    showToast(`删除失败：${err.message}`, 'error');
  }
}

async function testProvider(providerId) {
  ui.testingProviderIds.add(providerId);
  render();
  try {
    const pingChat = Boolean(ui.testPingChat[providerId]);
    const result = await callTool('app_test_provider', { providerId, pingChat });
    const data = extractStructuredPayload(result) || { ok: true, message: '连通测试完成' };
    ui.testResults[providerId] = data;
    if (data.ok) {
      showToast(`${providerId} 连通正常 (${data.latencyMs ?? '-'}ms)`, 'success');
    } else {
      showToast(`${providerId} 连通异常：${data.error || data.message || '请检查配置'}`, 'error');
    }
  } catch (err) {
    ui.testResults[providerId] = {
      ok: false,
      error: err.message || '测试请求失败',
    };
    showToast(`连通测试失败：${err.message}`, 'error');
  } finally {
    ui.testingProviderIds.delete(providerId);
    render();
  }
}

async function stopWorker(workerId) {
  ui.stoppingWorkerIds.add(workerId);
  render();
  try {
    const result = await callTool('app_stop_worker', { workerId });
    const data = extractStructuredPayload(result);
    if (data && data.workers) {
      applyServerState(data);
    } else {
      await refreshState({ silent: true });
    }
    showToast('已发送中止指令', 'info');
  } catch (err) {
    showToast(`中止失败：${err.message}`, 'error');
  } finally {
    ui.stoppingWorkerIds.delete(workerId);
    render();
  }
}

async function clearFinishedWorkers() {
  ui.clearingWorkers = true;
  render();
  try {
    const result = await callTool('app_clear_finished_workers', {});
    const data = extractStructuredPayload(result);
    if (data && data.workers) {
      applyServerState(data);
    } else {
      await refreshState({ silent: true });
    }
    showToast('已清空已结束任务', 'success');
  } catch (err) {
    showToast(`清空失败：${err.message}`, 'error');
  } finally {
    ui.clearingWorkers = false;
    render();
  }
}

async function sendHybridSwarmLaunch() {
  if (!ui.hostCapabilities?.message) return;
  const task = ui.launchTask.trim();
  const promptText = task
    ? `/hybrid-swarm ${task}`
    : '/hybrid-swarm 请读取当前三层梯队配置，向我确认方案后启动三层混合蜂群协作。';

  ui.launchBusy = true;
  render();
  try {
    const res = await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text: promptText }],
    });
    if (res?.isError) {
      showToast('宿主拒绝发送消息', 'error');
    } else {
      ui.launchOpen = false;
      ui.launchTask = '';
      showToast('已在对话中发起 /hybrid-swarm', 'success');
    }
  } catch (err) {
    showToast(`发送失败：${err.message}`, 'error');
  } finally {
    ui.launchBusy = false;
    render();
  }
}

async function sendRework(worker, mode = 'message') {
  const note = (ui.reworkPromptMap[worker.id] || '').trim();
  const instruction = note || '请基于上次输出继续检查并完善实现。';
  const promptText = [
    `请针对底层工人「${worker.name}」进行续聊返工：`,
    `- sessionId: ${worker.sessionId || '(无)'}`,
    `- 工作目录: ${worker.workdir || '(默认)'}`,
    `- 中转站/模型: ${worker.providerId || ''}/${worker.model || ''} (reasoning: ${worker.reasoningEffort || 'high'})`,
    `- 返工要求: ${instruction}`,
    '请直接调用 `start_relay_worker` 并传入上述 `sessionId` 延续上下文执行。',
  ].join('\n');

  ui.reworkBusy = true;
  render();
  try {
    if (mode === 'context' && ui.hostCapabilities?.updateModelContext) {
      await app.updateModelContext({
        content: [{ type: 'text', text: promptText }],
      });
      ui.reworkWorkerId = null;
      showToast('已将返工上下文附加到你的下一条对话消息', 'success');
    } else if (ui.hostCapabilities?.message) {
      const res = await app.sendMessage({
        role: 'user',
        content: [{ type: 'text', text: promptText }],
      });
      if (res?.isError) {
        showToast('宿主拒绝发送消息', 'error');
      } else {
        ui.reworkWorkerId = null;
        delete ui.reworkPromptMap[worker.id];
        showToast('已发送续聊返工指令到对话', 'success');
      }
    }
  } catch (err) {
    showToast(`发送返工失败：${err.message}`, 'error');
  } finally {
    ui.reworkBusy = false;
    render();
  }
}

function clampInt(val, min, max, fallback) {
  const n = Number.parseInt(val, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function copyText(text, label = '内容') {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(`已复制 ${label}`, 'info'))
      .catch(() => fallbackCopy(text, label));
  } else {
    fallbackCopy(text, label);
  }
}

function fallbackCopy(text, label) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(`已复制 ${label}`, 'info');
  } catch {
    showToast('当前环境不支持剪贴板复制', 'error');
  }
}

// ---------- Inline SVG Icons ----------

function renderBrandIcon() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="12 2 20 6.5 20 17.5 12 22 4 17.5 4 6.5 12 2"></polygon>
    <line x1="12" y1="2" x2="12" y2="12"></line>
    <line x1="12" y1="12" x2="20" y2="17.5"></line>
    <line x1="12" y1="12" x2="4" y2="17.5"></line>
  </svg>`;
}

function renderSelectChevron() {
  return `<span class="select-chevron" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 8 10 12 14 8"></polyline></svg></span>`;
}

// ---------- Render Templates ----------

function renderTopBar() {
  const cfg = ui.serverState.config;
  const activeProvider = ui.serverState.providers.find((p) => p.id === cfg.bottomTier.providerId);
  const providerLabel = activeProvider ? activeProvider.id : (cfg.bottomTier.providerId || '未设置');
  const modelLabel = cfg.bottomTier.model || '未选择模型';
  const effort = reasoningLabel(cfg.bottomTier.reasoningEffort);

  const totalWorkers = ui.serverState.workers.length;
  const runningWorkers = ui.serverState.workers.filter((w) => w.status === 'running').length;
  const canMessage = Boolean(ui.hostCapabilities?.message);

  return `
    <header class="topbar">
      <div class="topbar-brand">
        <div class="brand-icon">${renderBrandIcon()}</div>
        <div class="brand-text">
          <h1 class="brand-title">Hybrid Swarm 控制台</h1>
          <div class="status-summary">
            <span class="status-item mono" title="当前生效底层中转站与模型">
              ${escapeHtml(providerLabel)} / ${escapeHtml(modelLabel)} · ${escapeHtml(effort)}
            </span>
            <span class="status-sep" aria-hidden="true">·</span>
            <span class="status-item" title="运行中 / 全部底层工人">
              ${runningWorkers > 0 ? '<span class="pulse-dot"></span>' : '<span class="dot"></span>'}
              工人 ${runningWorkers}/${totalWorkers}
            </span>
          </div>
        </div>
      </div>
      <div class="topbar-actions">
        <button type="button" class="btn btn-sm" data-action="refresh" ${ui.refreshing ? 'disabled' : ''}>
          ${ui.refreshing ? '刷新中…' : '刷新'}
        </button>
        ${canMessage ? `
          <button type="button" class="btn btn-primary btn-sm" data-action="toggle-launch">
            发起 /hybrid-swarm
          </button>
        ` : ''}
      </div>
    </header>
    ${canMessage && ui.launchOpen ? renderLaunchDrawer() : ''}
  `;
}

function renderLaunchDrawer() {
  return `
    <section class="launch-drawer">
      <div class="launch-drawer-header">
        <span>在当前对话发起 /hybrid-swarm 协作</span>
        <button type="button" class="btn btn-ghost btn-xs" data-action="close-launch">关闭</button>
      </div>
      <textarea
        id="launch-task-input"
        class="textarea"
        rows="2"
        data-bind="launch-task"
        placeholder="输入要交由三层混合蜂群执行的任务（留空则仅触发读取配置并等待指令）…"
      >${escapeHtml(ui.launchTask)}</textarea>
      <div class="launch-drawer-actions">
        <button type="button" class="btn btn-sm" data-action="close-launch">取消</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="send-launch" ${ui.launchBusy ? 'disabled' : ''}>
          ${ui.launchBusy ? '发送中…' : '发送 /hybrid-swarm'}
        </button>
      </div>
    </section>
  `;
}

function renderTabs() {
  const totalWorkers = ui.serverState.workers.length;
  const runningWorkers = ui.serverState.workers.filter((w) => w.status === 'running').length;

  return `
    <div class="tabbar-row">
      <nav class="tabbar" role="tablist" aria-label="控制台分页">
        <button
          type="button"
          role="tab"
          aria-selected="${ui.activeTab === 'config'}"
          class="tab-btn ${ui.activeTab === 'config' ? 'active' : ''}"
          data-action="switch-tab"
          data-tab="config"
        >
          梯队与模型配置
          ${ui.isConfigDirty ? '<span class="dirty-dot" title="有未保存的更改"></span>' : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="${ui.activeTab === 'workers'}"
          class="tab-btn ${ui.activeTab === 'workers' ? 'active' : ''}"
          data-action="switch-tab"
          data-tab="workers"
        >
          底层工人看板
          <span class="tab-count ${runningWorkers > 0 ? 'running' : ''}">${runningWorkers > 0 ? `${runningWorkers}/${totalWorkers}` : totalWorkers}</span>
        </button>
      </nav>
    </div>
  `;
}

function renderAgyTierControls(tierKey, currentFullModelId, disabled = false) {
  const families = getAgyBaseModelFamilies();
  const parsed = parseAgyModelChoice(currentFullModelId, families);
  const supportedEfforts = parsed.family?.efforts || [];

  return `
    <div class="field">
      <span class="field-label">基础模型</span>
      <div class="select-wrap">
        <select
          class="select"
          data-agy-base="${tierKey}"
          ${disabled ? 'disabled' : ''}
        >
          ${parsed.isCustom ? `<option value="${escapeHtml(parsed.baseId)}" selected>${escapeHtml(parsed.baseId)} (自定义)</option>` : ''}
          ${families.map((fam) => `
            <option value="${escapeHtml(fam.baseId)}" ${fam.baseId === parsed.baseId ? 'selected' : ''}>
              ${escapeHtml(fam.label)}
            </option>
          `).join('')}
        </select>
        ${renderSelectChevron()}
      </div>
    </div>

    ${supportedEfforts.length > 0 ? `
      <div class="field">
        <span class="field-label">思考深度</span>
        <div class="segmented" role="group" aria-label="${tierKey === 'topTier' ? '顶层' : '中层'}思考深度">
          ${supportedEfforts.map((eff) => {
            const meta = AGY_EFFORT_META[eff] || { zh: eff, en: eff };
            return `
              <button
                type="button"
                class="seg-btn ${parsed.effort === eff ? 'active' : ''}"
                data-action="set-agy-effort"
                data-tier="${tierKey}"
                data-value="${eff}"
                ${disabled ? 'disabled' : ''}
              >
                <span>${meta.zh}</span>
                <span class="seg-sub">${meta.en}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}
  `;
}

function renderKeyStatusBadge(provider) {
  if (!provider) return '<span class="pill pill-danger">未选择中转站</span>';
  if (provider.keySource === 'stored') {
    return '<span class="pill pill-success"><span class="dot dot-success"></span>已保存本地密钥</span>';
  }
  if (provider.keySource === 'env') {
    const envName = provider.apiKeyEnv ? ` (${escapeHtml(provider.apiKeyEnv)})` : '';
    return `<span class="pill pill-info"><span class="dot dot-info"></span>环境变量${envName}</span>`;
  }
  return '<span class="pill pill-danger"><span class="dot dot-danger"></span>未配置密钥</span>';
}

function renderConfigTab() {
  const cfg = ui.draftConfig;
  const providers = ui.serverState.providers;
  const selectedProvider = getSelectedProvider();
  const providerModels = selectedProvider && Array.isArray(selectedProvider.models)
    ? selectedProvider.models
    : [];
  const currentBottomModel = cfg.bottomTier.model || '';
  const showCustomModelInput = ui.customModelMode || providerModels.length === 0;
  const midDisabled = cfg.midTier.enabledMode === 'off';

  return `
    <div class="section">
      <div class="section-header">
        <div class="section-title-group">
          <h2 class="section-title">三层梯队配置</h2>
          <span class="section-subtitle">高阶规划由 AGY 模型负责，高吞吐探路与实操修改交给底层中转模型</span>
        </div>
      </div>

      <div class="tier-stack">
        <!-- T1 Top Tier -->
        <section class="tier-card">
          <div class="tier-head">
            <div class="tier-identity">
              <div class="tier-title-line">
                <span class="tier-badge"><span class="dot dot-info"></span>T1 顶层</span>
                <span class="tier-name">规划与总控</span>
              </div>
              <span class="tier-desc">负责全局架构规划、关键源码亲读与最终验收拍板</span>
            </div>
            <div class="tier-head-meta">
              <span class="pill pill-subtle pill-mono">${escapeHtml(cfg.topTier.model)}</span>
            </div>
          </div>
          <div class="tier-body">
            ${renderAgyTierControls('topTier', cfg.topTier.model, false)}
          </div>
        </section>

        <!-- T2 Mid Tier -->
        <section class="tier-card ${midDisabled ? 'tier-dimmed' : ''}">
          <div class="tier-head">
            <div class="tier-identity">
              <div class="tier-title-line">
                <span class="tier-badge"><span class="dot dot-warning"></span>T2 中层</span>
                <span class="tier-name">攻坚与验收</span>
              </div>
              <span class="tier-desc">负责复杂核心模块攻坚与代码 Diff 验收；小任务可自动跳过</span>
            </div>
            <div class="tier-head-meta">
              <span class="pill pill-subtle pill-mono">${midDisabled ? '已关闭' : escapeHtml(cfg.midTier.model)}</span>
            </div>
          </div>
          <div class="tier-body">
            <div class="tier-body tier-body-dimmable">
              ${renderAgyTierControls('midTier', cfg.midTier.model, midDisabled)}
            </div>
            <div class="tier-divider"></div>
            <div class="field">
              <span class="field-label">中层启用策略</span>
              <div class="segmented segmented-compact" role="group" aria-label="中层启用模式">
                ${MID_MODE_OPTIONS.map((opt) => `
                  <button
                    type="button"
                    class="seg-btn ${cfg.midTier.enabledMode === opt.value ? 'active' : ''}"
                    data-action="set-mid-mode"
                    data-value="${opt.value}"
                  >${opt.label}</button>
                `).join('')}
              </div>
            </div>
          </div>
        </section>

        <!-- T3 Bottom Tier -->
        <section class="tier-card">
          <div class="tier-head">
            <div class="tier-identity">
              <div class="tier-title-line">
                <span class="tier-badge"><span class="dot dot-success"></span>T3 底层</span>
                <span class="tier-name">探路与实操修改</span>
              </div>
              <span class="tier-desc">内置 Coding Agent 驱动任意 OpenAI 兼容中转站，并发检索与改代码</span>
            </div>
            <div class="tier-head-meta">
              ${selectedProvider ? renderKeyStatusBadge(selectedProvider) : ''}
            </div>
          </div>

          <div class="tier-body">
            <div class="form-grid">
              <div class="field">
                <span class="field-label">中转站 Provider</span>
                <div class="select-wrap">
                  <select class="select" data-config="bottomTier.providerId">
                    ${providers.length === 0
                      ? '<option value="">请先在下方新增中转站</option>'
                      : providers.map((p) => `
                        <option value="${escapeHtml(p.id)}" ${p.id === cfg.bottomTier.providerId ? 'selected' : ''}>
                          ${escapeHtml(p.displayName)} (${escapeHtml(p.id)})
                        </option>
                      `).join('')}
                  </select>
                  ${renderSelectChevron()}
                </div>
              </div>

              <div class="field">
                <span class="field-label">
                  <span>底层模型</span>
                  ${providerModels.length > 0 ? `
                    <button type="button" class="btn btn-ghost btn-xs" data-action="toggle-custom-model">
                      ${showCustomModelInput ? '从列表选择' : '自定义输入'}
                    </button>
                  ` : ''}
                </span>
                ${showCustomModelInput ? `
                  <input
                    id="bottom-model-input"
                    type="text"
                    class="input input-mono"
                    data-config="bottomTier.model"
                    value="${escapeHtml(currentBottomModel)}"
                    placeholder="例如 deepseek-chat"
                  />
                ` : `
                  <div class="select-wrap">
                    <select class="select input-mono" data-config="bottomTier.model">
                      ${providerModels.map((m) => `
                        <option value="${escapeHtml(m)}" ${m === currentBottomModel ? 'selected' : ''}>${escapeHtml(m)}</option>
                      `).join('')}
                    </select>
                    ${renderSelectChevron()}
                  </div>
                `}
              </div>
            </div>

            <div class="field">
              <span class="field-label">
                <span>思考深度 <span class="field-hint mono">reasoning_effort</span></span>
                ${selectedProvider && selectedProvider.supportsReasoning === false
                  ? '<span class="field-hint">当前中转站已标记不支持</span>'
                  : ''}
              </span>
              <div class="segmented" role="group" aria-label="底层思考深度">
                ${REASONING_OPTIONS.map((opt) => `
                  <button
                    type="button"
                    class="seg-btn ${cfg.bottomTier.reasoningEffort === opt.value ? 'active' : ''}"
                    data-action="set-reasoning"
                    data-value="${opt.value}"
                  >
                    <span>${opt.zh}</span>
                    <span class="seg-sub">${opt.en}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="tier-divider"></div>

            <div class="field">
              <span class="field-label">默认执行模式</span>
              <div class="segmented segmented-compact" role="group" aria-label="默认执行模式">
                ${WORKER_MODE_OPTIONS.map((opt) => `
                  <button
                    type="button"
                    class="seg-btn ${cfg.bottomTier.defaultMode === opt.value ? 'active' : ''}"
                    data-action="set-default-mode"
                    data-value="${opt.value}"
                  >${opt.label}</button>
                `).join('')}
              </div>
            </div>

            <div class="form-grid">
              <label class="field">
                <span class="field-label">最大并发工人数</span>
                <input
                  type="number"
                  min="1"
                  max="16"
                  class="input input-mono"
                  data-config="bottomTier.maxConcurrency"
                  value="${escapeHtml(cfg.bottomTier.maxConcurrency)}"
                />
                <span class="field-hint">同时并行运行的底层中转工人数上限，默认 4</span>
              </label>

              <label class="field">
                <span class="field-label">单任务最大步数</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  class="input input-mono"
                  data-config="bottomTier.maxSteps"
                  value="${escapeHtml(cfg.bottomTier.maxSteps)}"
                />
                <span class="field-hint">防死循环熔断上限：底层每调一次工具（读/改/跑命令）算 1 步，默认 20</span>
              </label>
            </div>
          </div>
        </section>
      </div>

      <!-- Strategy Switches -->
      <section class="card">
        <div class="section-header" style="margin-bottom:4px;">
          <div class="section-title-group">
            <h3 class="section-title">编排策略</h3>
          </div>
        </div>
        <div class="switch-list">
          ${renderStrategySwitch(
            'strategies.phase1CoordMapOnly',
            '第一阶段大仓库仅输出 file:line 坐标地图，核心原文由上层亲读',
            '防止底层总结产生幻觉：探路阶段强制输出可核验文件路径与行号范围',
            cfg.strategies.phase1CoordMapOnly
          )}
          ${renderStrategySwitch(
            'strategies.autoWorktreeOnWrite',
            '多任务并行改代码自动使用 git worktree 隔离',
            '并行写入涉及重叠区域时隔离工作副本，避免多工人互相覆盖改动',
            cfg.strategies.autoWorktreeOnWrite
          )}
          ${renderStrategySwitch(
            'strategies.skipMidTierForSmallTasks',
            '轻量小任务跳过中层，直接顶层 + 底层两级执行',
            '中层处于「智能按复杂度」时生效，进一步节省 AGY 主额度',
            cfg.strategies.skipMidTierForSmallTasks
          )}
        </div>
      </section>

      <!-- Save Bar -->
      <div class="save-bar ${ui.isConfigDirty ? 'dirty' : ''}">
        <div class="save-status">
          ${ui.isConfigDirty
            ? '<span class="dot dot-warning"></span><span>有未保存的更改，保存后立即同步到插件配置</span>'
            : '<span class="dot dot-success"></span><span>配置已同步，/hybrid-swarm 将按当前梯队执行</span>'}
        </div>
        <div class="save-actions">
          ${ui.isConfigDirty ? '<button type="button" class="btn btn-sm" data-action="reset-config">还原</button>' : ''}
          <button type="button" class="btn btn-primary btn-sm" data-action="save-config" ${ui.savingConfig ? 'disabled' : ''}>
            ${ui.savingConfig ? '保存中…' : '保存配置'}
          </button>
        </div>
      </div>

      <!-- Relay Providers Management -->
      ${renderProvidersSection()}
    </div>
  `;
}

function renderStrategySwitch(key, title, subtitle, checked) {
  return `
    <label class="switch-row">
      <div class="switch-copy">
        <span class="switch-title">${escapeHtml(title)}</span>
        <span class="switch-sub">${escapeHtml(subtitle)}</span>
      </div>
      <span class="switch">
        <input type="checkbox" data-config="${key}" ${checked ? 'checked' : ''} />
        <span class="switch-track"></span>
      </span>
    </label>
  `;
}

function renderProvidersSection() {
  const providers = ui.serverState.providers;
  const activeId = ui.draftConfig.bottomTier.providerId;

  return `
    <section class="section" style="margin-top:4px;">
      <div class="section-header">
        <div class="section-title-group">
          <h2 class="section-title">中转站管理</h2>
          <span class="section-subtitle">OpenAI 兼容接口 · 密钥仅存本机插件数据，绝不进入对话上下文</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-add-provider">
          + 新增中转站
        </button>
      </div>

      ${ui.providerFormOpen ? renderProviderForm() : ''}

      <div class="provider-list">
        ${providers.length === 0 ? `
          <div class="empty-state">
            <div class="empty-state-title">尚未配置任何中转站</div>
            <div class="empty-state-desc">点击右上角「+ 新增中转站」添加任意 OpenAI 兼容 API（如本地路由、DeepSeek、OpenRouter 等）。</div>
          </div>
        ` : providers.map((p) => renderProviderCard(p, p.id === activeId)).join('')}
      </div>
    </section>
  `;
}

function renderProviderCard(p, isActive) {
  const isTesting = ui.testingProviderIds.has(p.id);
  const testRes = ui.testResults[p.id];
  const isConfirmDelete = ui.confirmDeleteProviderId === p.id;
  const pingChat = Boolean(ui.testPingChat[p.id]);
  const ctxWindow = typeof p.contextWindow === 'number' && p.contextWindow > 0 ? p.contextWindow : 800000;
  const maxOut = typeof p.maxTokens === 'number' && p.maxTokens > 0
    ? p.maxTokens
    : 16384;
  const supportsVision = p.supportsVision !== false;
  const maxReqImages = typeof p.maxRequestImages === 'number' && p.maxRequestImages > 0 ? p.maxRequestImages : 16;

  return `
    <article class="provider-card ${isActive ? 'active-provider' : ''}">
      <div class="provider-top">
        <div class="provider-info">
          <div class="provider-title-row">
            <span class="provider-name">${escapeHtml(p.displayName || p.id)}</span>
            <span class="pill pill-subtle pill-mono">${escapeHtml(p.id)}</span>
            ${isActive ? '<span class="pill pill-info">当前底层</span>' : ''}
            ${renderKeyStatusBadge(p)}
            <span class="pill pill-subtle pill-num" title="最大上下文窗口：${formatNumber(ctxWindow)} tokens">${escapeHtml(formatCompactTokens(ctxWindow))} 上下文</span>
            <span class="pill pill-subtle pill-num" title="单次回复最大输出：${formatNumber(maxOut)} tokens">${escapeHtml(formatCompactTokens(maxOut))} 输出</span>
            ${supportsVision ? `<span class="pill pill-subtle" title="支持多模态看图（单次最多 ${escapeHtml(maxReqImages)} 张）">多模态</span>` : ''}
          </div>
          <div class="provider-url">${escapeHtml(p.baseURL)}</div>
          <div class="provider-meta">
            <span class="mono">默认模型: ${escapeHtml(p.defaultModel || '-')}</span>
            <span>${p.supportsReasoning === false ? '不传 reasoning_effort' : '支持 reasoning_effort'}</span>
            ${Array.isArray(p.models) && p.models.length > 0 ? `<span>${p.models.length} 个模型</span>` : ''}
            ${p.apiKeyEnv ? `<span class="mono">ENV: ${escapeHtml(p.apiKeyEnv)}</span>` : ''}
          </div>
        </div>

        <div class="provider-actions">
          <label class="checkbox-inline" title="同时发送最小 /chat/completions 探测请求">
            <input type="checkbox" data-action="toggle-ping-chat" data-provider-id="${escapeHtml(p.id)}" ${pingChat ? 'checked' : ''} />
            <span>测对话</span>
          </label>
          <button
            type="button"
            class="btn btn-sm"
            data-action="test-provider"
            data-provider-id="${escapeHtml(p.id)}"
            ${isTesting ? 'disabled' : ''}
          >
            ${isTesting ? '测试中…' : '测试连通'}
          </button>
          <button
            type="button"
            class="btn btn-sm"
            data-action="edit-provider"
            data-provider-id="${escapeHtml(p.id)}"
          >编辑</button>
          ${isConfirmDelete ? `
            <button
              type="button"
              class="btn btn-danger btn-sm"
              data-action="confirm-delete-provider"
              data-provider-id="${escapeHtml(p.id)}"
            >确认删除</button>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              data-action="cancel-delete-provider"
            >取消</button>
          ` : `
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              data-action="ask-delete-provider"
              data-provider-id="${escapeHtml(p.id)}"
            >删除</button>
          `}
        </div>
      </div>

      ${testRes ? renderTestResult(testRes) : ''}
    </article>
  `;
}

function renderTestResult(res) {
  const ok = Boolean(res.ok);
  const parts = [];
  if (res.statusCode !== undefined && res.statusCode !== null) {
    parts.push(`HTTP ${res.statusCode}`);
  }
  if (typeof res.latencyMs === 'number') {
    parts.push(`${res.latencyMs}ms`);
  }
  if (typeof res.modelsCount === 'number') {
    parts.push(`发现 ${res.modelsCount} 个模型`);
  }
  if (res.chatStatusCode !== undefined && res.chatStatusCode !== null) {
    parts.push(`Chat HTTP ${res.chatStatusCode} (${res.chatLatencyMs ?? '-'}ms)`);
  }
  const detail = res.error || res.message || (ok ? '连接成功' : '连接失败');

  return `
    <div class="test-result ${ok ? 'ok' : 'err'}">
      <strong>${ok ? '连通成功' : '连通失败'}</strong>
      ${parts.length > 0 ? `<span class="mono">${escapeHtml(parts.join(' · '))}</span>` : ''}
      <span>${escapeHtml(detail)}</span>
    </div>
  `;
}

function renderProviderForm() {
  const f = ui.providerForm;
  const isEdit = ui.providerFormMode === 'edit';

  return `
    <form class="provider-form-card" id="provider-form">
      <div class="provider-form-header">
        <h3 class="provider-form-title">${isEdit ? `编辑中转站：${escapeHtml(f.id)}` : '新增 OpenAI 兼容中转站'}</h3>
        <button type="button" class="btn btn-ghost btn-xs" data-action="close-provider-form">关闭</button>
      </div>

      <div class="form-grid">
        <label class="field">
          <span class="field-label">中转站 ID <span class="field-hint">英文/数字/-/_</span></span>
          <input
            type="text"
            class="input input-mono"
            data-pform="id"
            value="${escapeHtml(f.id)}"
            placeholder="例如 custom-relay / openrouter / relay-cn"
            ${isEdit ? 'readonly disabled' : ''}
            required
          />
        </label>

        <label class="field">
          <span class="field-label">显示名称</span>
          <input
            type="text"
            class="input"
            data-pform="displayName"
            value="${escapeHtml(f.displayName)}"
            placeholder="例如 OpenAI-Compatible Relay"
            required
          />
        </label>

        <label class="field field-full">
          <span class="field-label">Base URL <span class="field-hint">通常以 /v1 结尾</span></span>
          <input
            type="url"
            class="input input-mono"
            data-pform="baseURL"
            value="${escapeHtml(f.baseURL)}"
            placeholder="https://api.example.com/v1"
            required
          />
        </label>

        <label class="field field-full">
          <span class="field-label">模型列表 <span class="field-hint">英文逗号分隔</span></span>
          <input
            type="text"
            class="input input-mono"
            data-pform="modelsText"
            value="${escapeHtml(f.modelsText)}"
            placeholder="deepseek-chat, deepseek-reasoner"
          />
        </label>

        <label class="field">
          <span class="field-label">默认模型</span>
          <input
            type="text"
            class="input input-mono"
            data-pform="defaultModel"
            value="${escapeHtml(f.defaultModel)}"
            placeholder="deepseek-chat"
          />
        </label>

        <label class="field">
          <span class="field-label">环境变量名（可选）</span>
          <input
            type="text"
            class="input input-mono"
            data-pform="apiKeyEnv"
            value="${escapeHtml(f.apiKeyEnv)}"
            placeholder="例如 RELAY_API_KEY"
          />
        </label>

        <div class="field field-full">
          <span class="field-label">
            <span>API Key（本机安全直存）</span>
            ${isEdit && f.hasStoredKey ? `
              <label class="checkbox-inline">
                <input type="checkbox" data-pform="clearApiKey" ${f.clearApiKey ? 'checked' : ''} />
                <span>清除已存本地密钥</span>
              </label>
            ` : ''}
          </span>
          <div class="input-row">
            <input
              type="${ui.showApiKeyText ? 'text' : 'password'}"
              class="input input-mono"
              data-pform="apiKey"
              value="${escapeHtml(f.apiKey)}"
              autocomplete="off"
              placeholder="留空则保留现有密钥；直存本机插件数据，不进对话上下文"
            />
            <button type="button" class="btn btn-sm" data-action="toggle-apikey-visible">
              ${ui.showApiKeyText ? '隐藏' : '显示'}
            </button>
          </div>
        </div>

        <label class="field">
          <span class="field-label">最大上下文 (tokens)</span>
          <input
            type="number"
            min="4096"
            max="4000000"
            step="1024"
            class="input input-mono"
            data-pform="contextWindow"
            value="${escapeHtml(f.contextWindow)}"
            placeholder="800000"
          />
          <span class="field-hint">默认 800K；达到 80% 时自动触发上下文压缩</span>
        </label>

        <label class="field">
          <span class="field-label">最大输出 (tokens)</span>
          <input
            type="number"
            min="256"
            max="256000"
            step="256"
            class="input input-mono"
            data-pform="maxTokens"
            value="${escapeHtml(f.maxTokens)}"
            placeholder="64000"
          />
          <span class="field-hint">单次回复最大输出 tokens</span>
        </label>
      </div>

      <div class="provider-form-switches">
        <label class="switch-row">
          <div class="switch-copy">
            <span class="switch-title">支持 reasoning_effort 参数</span>
            <span class="switch-sub">开启后，当思考深度设为低/高/极高时会自动随请求发送 reasoning_effort</span>
          </div>
          <span class="switch">
            <input type="checkbox" data-pform="supportsReasoning" ${f.supportsReasoning ? 'checked' : ''} />
            <span class="switch-track"></span>
          </span>
        </label>

        <div class="vision-switch-group">
          <label class="switch-row">
            <div class="switch-copy">
              <span class="switch-title">支持多模态看图</span>
              <span class="switch-sub">默认开启；允许底层工人调用 read_image 或直接传入图片分析</span>
            </div>
            <span class="switch">
              <input type="checkbox" data-pform="supportsVision" ${f.supportsVision ? 'checked' : ''} />
              <span class="switch-track"></span>
            </span>
          </label>
          ${f.supportsVision ? `
            <label class="vision-sub-row">
              <div class="vision-sub-copy">
                <span class="vision-sub-label">单次最大图片数</span>
                <span class="field-hint">单次请求允许附带的图片上限（1–64），默认 16</span>
              </div>
              <input
                type="number"
                min="1"
                max="64"
                class="input input-mono input-compact"
                data-pform="maxRequestImages"
                value="${escapeHtml(f.maxRequestImages)}"
                placeholder="16"
              />
            </label>
          ` : ''}
        </div>
      </div>

      <div class="launch-drawer-actions">
        <button type="button" class="btn btn-sm" data-action="close-provider-form">取消</button>
        <button type="submit" class="btn btn-primary btn-sm" ${ui.providerFormBusy ? 'disabled' : ''}>
          ${ui.providerFormBusy ? '保存中…' : (isEdit ? '更新中转站' : '保存中转站')}
        </button>
      </div>
    </form>
  `;
}

function renderWorkersTab() {
  const workers = [...ui.serverState.workers].sort((a, b) => {
    if (a.status === 'running' && b.status !== 'running') return -1;
    if (b.status === 'running' && a.status !== 'running') return 1;
    const ta = a.startedAt ? Date.parse(a.startedAt) || Number(a.startedAt) || 0 : 0;
    const tb = b.startedAt ? Date.parse(b.startedAt) || Number(b.startedAt) || 0 : 0;
    return tb - ta;
  });

  const running = workers.filter((w) => w.status === 'running').length;
  const done = workers.filter((w) => w.status === 'done').length;
  const error = workers.filter((w) => w.status === 'error').length;
  const aborted = workers.filter((w) => w.status === 'aborted').length;
  const finishedCount = done + error + aborted;

  return `
    <div class="section">
      <div class="board-toolbar">
        <div class="board-stats">
          <span class="pill ${running > 0 ? 'pill-success' : ''}">
            ${running > 0 ? '<span class="pulse-dot"></span>' : '<span class="dot"></span>'}运行中 ${running}
          </span>
          <span class="pill pill-subtle">已完成 ${done}</span>
          ${error > 0 ? `<span class="pill pill-danger">失败 ${error}</span>` : ''}
          ${aborted > 0 ? `<span class="pill pill-warning">已中止 ${aborted}</span>` : ''}
        </div>

        <div class="board-controls">
          <label class="poll-toggle" title="有运行中工人时每 2.5 秒自动刷新一次状态">
            <span class="switch">
              <input type="checkbox" data-action="toggle-autopoll" ${ui.autoPoll ? 'checked' : ''} />
              <span class="switch-track"></span>
            </span>
            <span>自动轮询 (2.5s)</span>
          </label>
          <button
            type="button"
            class="btn btn-sm"
            data-action="clear-finished"
            ${finishedCount === 0 || ui.clearingWorkers ? 'disabled' : ''}
          >
            ${ui.clearingWorkers ? '清空中…' : '清空已结束任务'}
          </button>
        </div>
      </div>

      ${workers.length === 0 ? `
        <div class="empty-state">
          <div class="empty-state-title">当前没有底层工人任务</div>
          <div class="empty-state-desc">
            在对话中发起 <code>/hybrid-swarm</code> 或由上层代理调用 <code>start_relay_worker</code> 后，所有底层中转工人的实时状态、工具调用轨迹与产物都会展示在这里。
          </div>
        </div>
      ` : `
        <div class="worker-list">
          ${workers.map(renderWorkerCard).join('')}
        </div>
      `}
    </div>
  `;
}

function renderWorkerCard(w) {
  const statusInfo = STATUS_META[w.status] || { label: w.status || '未知', cls: '', pulse: false };
  const isRunning = w.status === 'running';
  const isExpanded = ui.expandedWorkerIds.has(w.id);
  const isStopping = ui.stoppingWorkerIds.has(w.id);
  const isReworkOpen = ui.reworkWorkerId === w.id;
  const canMessage = Boolean(ui.hostCapabilities?.message);
  const canContext = Boolean(ui.hostCapabilities?.updateModelContext);
  const canRework = !isRunning && (canMessage || canContext);

  const usage = w.usage || {};
  const totalTokens = usage.totalTokens ?? ((usage.promptTokens || 0) + (usage.completionTokens || 0));
  const modifiedFiles = Array.isArray(w.modifiedFiles) ? w.modifiedFiles : [];
  const trace = Array.isArray(w.trace) ? w.trace : [];
  const elapsedText = formatDuration(computeElapsedMs(w));
  const stepsText = w.maxSteps ? `${w.steps ?? 0}/${w.maxSteps} 步` : `${w.steps ?? 0} 步`;

  const hasContextMetric = typeof w.contextWindow === 'number' && w.contextWindow > 0
    && typeof w.lastPromptTokens === 'number' && w.lastPromptTokens > 0;
  const contextPct = hasContextMetric
    ? (typeof w.contextUsagePct === 'number' && Number.isFinite(w.contextUsagePct)
      ? w.contextUsagePct
      : Math.min(100, Math.round((w.lastPromptTokens / w.contextWindow) * 1000) / 10))
    : 0;
  const isContextHigh = contextPct >= 70;
  const compactions = typeof w.compactions === 'number' && w.compactions > 0 ? Math.round(w.compactions) : 0;

  return `
    <article class="worker-card status-${escapeHtml(w.status || 'unknown')}">
      <div class="worker-header">
        <div class="worker-title-group">
          <span class="worker-name">${escapeHtml(w.name || w.id)}</span>
          <span class="pill ${statusInfo.cls}">
            ${statusInfo.pulse ? '<span class="pulse-dot"></span>' : ''}
            ${escapeHtml(statusInfo.label)}
          </span>
          <span class="pill ${w.mode === 'workspace-write' ? 'pill-warning' : 'pill-subtle'}">
            ${w.mode === 'workspace-write' ? '可写' : '只读'}
          </span>
          <span class="pill pill-subtle pill-mono">
            ${escapeHtml(w.providerId || '-')}/${escapeHtml(w.model || '-')} · ${escapeHtml(reasoningLabel(w.reasoningEffort))}
          </span>
        </div>
      </div>

      ${w.task ? `<div class="worker-task" title="${escapeHtml(w.task)}">${escapeHtml(w.task)}</div>` : ''}

      <div class="worker-meta-grid">
        ${w.workdir ? `
          <span class="meta-item meta-item-mono" title="${escapeHtml(w.workdir)}">
            目录: <span class="workdir-text">${escapeHtml(w.workdir)}</span>
          </span>
        ` : ''}
        <span class="meta-item">
          耗时: <strong data-live-elapsed="${isRunning ? escapeHtml(w.id) : ''}">${escapeHtml(elapsedText)}</strong>
        </span>
        <span class="meta-item">步数: <strong>${escapeHtml(stepsText)}</strong></span>
        <span class="meta-item" title="Prompt: ${formatNumber(usage.promptTokens)} / Completion: ${formatNumber(usage.completionTokens)}">
          Tokens: <strong>${formatNumber(totalTokens)}</strong>
        </span>
        ${hasContextMetric ? `
          <span
            class="meta-item meta-context ${isContextHigh ? 'meta-context-warn' : ''}"
            title="最近一次请求上下文占用：${formatNumber(w.lastPromptTokens)} / ${formatNumber(w.contextWindow)} tokens"
          >
            上下文 <strong class="mono">${escapeHtml(formatCompactTokens(w.lastPromptTokens))} / ${escapeHtml(formatCompactTokens(w.contextWindow))} (${escapeHtml(contextPct.toFixed(1))}%)</strong>
          </span>
        ` : ''}
        ${compactions > 0 ? `
          <span class="pill pill-info pill-num" title="已自动触发 ${compactions} 次上下文压缩">压缩 ×${compactions}</span>
        ` : ''}
        <span class="meta-item">修改文件: <strong>${modifiedFiles.length}</strong></span>
        ${w.sessionId ? `
          <button
            type="button"
            class="pill pill-mono"
            style="cursor:pointer;"
            title="点击复制 sessionId"
            data-action="copy-text"
            data-copy="${escapeHtml(w.sessionId)}"
            data-copy-label="sessionId"
          >session: ${escapeHtml(w.sessionId.slice(0, 14))}${w.sessionId.length > 14 ? '…' : ''}</button>
        ` : ''}
      </div>

      <div class="worker-actions">
        <div class="worker-actions-left">
          <button
            type="button"
            class="btn btn-sm"
            data-action="toggle-worker-drawer"
            data-worker-id="${escapeHtml(w.id)}"
          >
            ${isExpanded ? '收起详情' : `查看输出与轨迹 (${trace.length})`}
          </button>
        </div>
        <div class="worker-actions-right">
          ${isRunning ? `
            <button
              type="button"
              class="btn btn-danger btn-sm"
              data-action="stop-worker"
              data-worker-id="${escapeHtml(w.id)}"
              ${isStopping ? 'disabled' : ''}
            >${isStopping ? '中止中…' : '中止任务'}</button>
          ` : ''}
          ${canRework ? `
            <button
              type="button"
              class="btn btn-primary btn-sm"
              data-action="toggle-rework"
              data-worker-id="${escapeHtml(w.id)}"
            >在对话中续聊返工</button>
          ` : ''}
        </div>
      </div>

      ${isReworkOpen && canRework ? renderReworkBox(w, canMessage, canContext) : ''}
      ${isExpanded ? renderWorkerDrawer(w, modifiedFiles, trace) : ''}
    </article>
  `;
}

function renderReworkBox(w, canMessage, canContext) {
  const draft = ui.reworkPromptMap[w.id] || '';
  return `
    <div class="rework-box">
      <div class="rework-header">
        <span>延续 sessionId (${escapeHtml(w.sessionId || '新建')}) 发起返工</span>
        <button type="button" class="btn btn-ghost btn-xs" data-action="close-rework">取消</button>
      </div>
      <textarea
        id="rework-input-${escapeHtml(w.id)}"
        class="textarea"
        rows="2"
        data-bind="rework-prompt"
        data-worker-id="${escapeHtml(w.id)}"
        placeholder="输入返工修改意见或补充指令（将附带此工人的 sessionId 发给对话总控）…"
      >${escapeHtml(draft)}</textarea>
      <div class="launch-drawer-actions">
        ${canContext ? `
          <button
            type="button"
            class="btn btn-sm"
            data-action="send-rework-context"
            data-worker-id="${escapeHtml(w.id)}"
            ${ui.reworkBusy ? 'disabled' : ''}
          >附加到下条消息</button>
        ` : ''}
        ${canMessage ? `
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-action="send-rework-message"
            data-worker-id="${escapeHtml(w.id)}"
            ${ui.reworkBusy ? 'disabled' : ''}
          >${ui.reworkBusy ? '发送中…' : '发送到对话'}</button>
        ` : ''}
      </div>
    </div>
  `;
}

function renderWorkerDrawer(w, modifiedFiles, trace) {
  return `
    <div class="worker-drawer">
      ${w.error ? `
        <div class="drawer-block">
          <div class="drawer-label">错误信息</div>
          <div class="error-callout">${escapeHtml(w.error)}</div>
        </div>
      ` : ''}

      ${modifiedFiles.length > 0 ? `
        <div class="drawer-block">
          <div class="drawer-label">已修改文件 (${modifiedFiles.length})</div>
          <div class="files-chips">
            ${modifiedFiles.map((fp) => `<span class="file-chip">${escapeHtml(fp)}</span>`).join('')}
          </div>
        </div>
      ` : ''}

      <div class="drawer-block">
        <div class="drawer-label">
          <span>最终输出</span>
          ${w.finalOutput ? `
            <button
              type="button"
              class="btn btn-ghost btn-xs"
              data-action="copy-text"
              data-copy="${escapeHtml(w.finalOutput)}"
              data-copy-label="最终输出"
            >复制输出</button>
          ` : ''}
        </div>
        <div class="output-box">${renderMarkdownSafe(w.finalOutput)}</div>
      </div>

      <div class="drawer-block">
        <div class="drawer-label">工具调用轨迹 (${trace.length})</div>
        ${trace.length === 0 ? '<div class="field-hint">暂无步骤轨迹记录</div>' : `
          <div class="trace-list">
            ${trace.map((item, idx) => renderTraceItem(item, idx)).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

function renderTraceItem(item, idx) {
  const meta = TRACE_TYPE_META[item.type] || { label: item.type || '步骤', cls: '' };
  const stepLabel = item.step !== undefined && item.step !== null ? `#${item.step}` : `#${idx + 1}`;
  const timeText = formatTimeShort(item.ts);
  const hasDetail = item.detail !== undefined && item.detail !== null && String(item.detail).trim() !== '';

  const typeClass = item.type ? ` trace-type-${escapeHtml(item.type)}` : '';

  return `
    <div class="trace-item${typeClass}">
      <div class="trace-head">
        <span class="trace-step">${escapeHtml(stepLabel)}</span>
        <span class="pill ${meta.cls}">${escapeHtml(meta.label)}</span>
        ${item.tool ? `<span class="pill pill-subtle pill-mono">${escapeHtml(item.tool)}</span>` : ''}
        ${timeText ? `<span class="trace-step">${escapeHtml(timeText)}</span>` : ''}
      </div>
      ${item.summary ? `<div class="trace-summary">${escapeHtml(item.summary)}</div>` : ''}
      ${hasDetail ? `
        <details>
          <summary class="trace-details-toggle">展开详情</summary>
          <pre class="trace-detail">${escapeHtml(typeof item.detail === 'string' ? item.detail : JSON.stringify(item.detail, null, 2))}</pre>
        </details>
      ` : ''}
    </div>
  `;
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const activeEl = document.activeElement;
  const activeId = activeEl && activeEl.id ? activeEl.id : null;
  const selStart = activeEl && 'selectionStart' in activeEl ? activeEl.selectionStart : null;
  const selEnd = activeEl && 'selectionEnd' in activeEl ? activeEl.selectionEnd : null;

  if (ui.loading && !hasReceivedState) {
    root.innerHTML = `
      <div class="boot-loading">
        <div class="spinner"></div>
        <span>正在加载 Hybrid Swarm 控制台…</span>
      </div>
    `;
    return;
  }

  root.innerHTML = `
    ${renderTopBar()}
    ${ui.errorBanner ? `<div class="inline-alert">${escapeHtml(ui.errorBanner)}</div>` : ''}
    ${renderTabs()}
    <main>
      ${ui.activeTab === 'config' ? renderConfigTab() : renderWorkersTab()}
    </main>
  `;

  if (activeId) {
    const restored = document.getElementById(activeId);
    if (restored) {
      restored.focus({ preventScroll: true });
      if (typeof selStart === 'number' && typeof selEnd === 'number' && restored.setSelectionRange) {
        try {
          restored.setSelectionRange(selStart, selEnd);
        } catch {
          // ignore
        }
      }
    }
  }
}

// ---------- Event Delegation ----------

function setNestedConfig(path, value) {
  const parts = path.split('.');
  let obj = ui.draftConfig;
  for (let i = 0; i < parts.length - 1; i++) {
    obj = obj[parts[i]];
  }
  obj[parts[parts.length - 1]] = value;
  ui.isConfigDirty = true;
}

function markSaveBarDirtyInDom() {
  const saveBar = document.querySelector('.save-bar');
  if (saveBar && !saveBar.classList.contains('dirty')) {
    saveBar.classList.add('dirty');
    const status = saveBar.querySelector('.save-status');
    if (status) {
      status.innerHTML = '<span class="dot dot-warning"></span><span>有未保存的更改，保存后立即同步到插件配置</span>';
    }
  }
}

function bindEvents() {
  const root = document.getElementById('app');
  if (!root) return;

  root.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;

    const action = target.getAttribute('data-action');
    switch (action) {
      case 'refresh':
        refreshState();
        break;
      case 'switch-tab': {
        const tab = target.getAttribute('data-tab');
        if (tab === 'config' || tab === 'workers') {
          ui.activeTab = tab;
          render();
          if (tab === 'workers') refreshState({ silent: true });
        }
        break;
      }
      case 'toggle-launch':
        ui.launchOpen = !ui.launchOpen;
        render();
        break;
      case 'close-launch':
        ui.launchOpen = false;
        render();
        break;
      case 'send-launch':
        sendHybridSwarmLaunch();
        break;
      case 'set-agy-effort': {
        const tierKey = target.getAttribute('data-tier');
        const nextEffort = target.getAttribute('data-value');
        if (tierKey === 'topTier' || tierKey === 'midTier') {
          const families = getAgyBaseModelFamilies();
          const parsed = parseAgyModelChoice(ui.draftConfig[tierKey].model, families);
          const built = buildAgyModelFromBaseAndEffort(parsed.baseId, nextEffort, families);
          ui.draftConfig[tierKey].model = built.model;
          ui.draftConfig[tierKey].label = built.label;
          ui.isConfigDirty = true;
          render();
        }
        break;
      }
      case 'set-mid-mode': {
        const val = target.getAttribute('data-value');
        setNestedConfig('midTier.enabledMode', val);
        render();
        break;
      }
      case 'set-reasoning': {
        const val = target.getAttribute('data-value');
        setNestedConfig('bottomTier.reasoningEffort', val);
        render();
        break;
      }
      case 'set-default-mode': {
        const val = target.getAttribute('data-value');
        setNestedConfig('bottomTier.defaultMode', val);
        render();
        break;
      }
      case 'toggle-custom-model':
        ui.customModelMode = !ui.customModelMode;
        if (!ui.customModelMode) {
          const provider = getSelectedProvider();
          const models = provider?.models || [];
          if (models.length > 0 && !models.includes(ui.draftConfig.bottomTier.model)) {
            setNestedConfig('bottomTier.model', provider.defaultModel || models[0]);
          }
        }
        render();
        break;
      case 'save-config':
        saveConfig();
        break;
      case 'reset-config':
        ui.draftConfig = structuredClone(ui.serverState.config);
        ui.isConfigDirty = false;
        syncCustomModelMode();
        render();
        showToast('已还原未保存的修改', 'info');
        break;
      case 'open-add-provider':
        ui.providerFormMode = 'create';
        ui.providerForm = createEmptyProviderForm();
        ui.showApiKeyText = false;
        ui.providerFormOpen = true;
        render();
        break;
      case 'edit-provider': {
        const pid = target.getAttribute('data-provider-id');
        const p = ui.serverState.providers.find((x) => x.id === pid);
        if (!p) break;
        ui.providerFormMode = 'edit';
        ui.providerForm = {
          id: p.id || '',
          displayName: p.displayName || '',
          baseURL: p.baseURL || '',
          modelsText: Array.isArray(p.models) ? p.models.join(', ') : '',
          defaultModel: p.defaultModel || '',
          apiKeyEnv: p.apiKeyEnv || '',
          apiKey: '',
          clearApiKey: false,
          supportsReasoning: p.supportsReasoning !== false,
          contextWindow: typeof p.contextWindow === 'number' && p.contextWindow > 0 ? p.contextWindow : 800000,
          maxTokens: typeof p.maxTokens === 'number' && p.maxTokens > 0
            ? p.maxTokens
            : 16384,
          supportsVision: p.supportsVision !== false,
          maxRequestImages: typeof p.maxRequestImages === 'number' && p.maxRequestImages > 0 ? p.maxRequestImages : 16,
          hasStoredKey: p.keySource === 'stored',
        };
        ui.showApiKeyText = false;
        ui.providerFormOpen = true;
        render();
        break;
      }
      case 'close-provider-form':
        ui.providerFormOpen = false;
        ui.showApiKeyText = false;
        render();
        break;
      case 'toggle-apikey-visible':
        ui.showApiKeyText = !ui.showApiKeyText;
        render();
        break;
      case 'test-provider': {
        const pid = target.getAttribute('data-provider-id');
        if (pid) testProvider(pid);
        break;
      }
      case 'ask-delete-provider':
        ui.confirmDeleteProviderId = target.getAttribute('data-provider-id');
        render();
        break;
      case 'cancel-delete-provider':
        ui.confirmDeleteProviderId = null;
        render();
        break;
      case 'confirm-delete-provider': {
        const pid = target.getAttribute('data-provider-id');
        if (pid) deleteProvider(pid);
        break;
      }
      case 'clear-finished':
        clearFinishedWorkers();
        break;
      case 'toggle-worker-drawer': {
        const wid = target.getAttribute('data-worker-id');
        if (ui.expandedWorkerIds.has(wid)) {
          ui.expandedWorkerIds.delete(wid);
        } else {
          ui.expandedWorkerIds.add(wid);
        }
        render();
        break;
      }
      case 'stop-worker': {
        const wid = target.getAttribute('data-worker-id');
        if (wid) stopWorker(wid);
        break;
      }
      case 'toggle-rework': {
        const wid = target.getAttribute('data-worker-id');
        ui.reworkWorkerId = ui.reworkWorkerId === wid ? null : wid;
        render();
        break;
      }
      case 'close-rework':
        ui.reworkWorkerId = null;
        render();
        break;
      case 'send-rework-message': {
        const wid = target.getAttribute('data-worker-id');
        const worker = ui.serverState.workers.find((w) => w.id === wid);
        if (worker) sendRework(worker, 'message');
        break;
      }
      case 'send-rework-context': {
        const wid = target.getAttribute('data-worker-id');
        const worker = ui.serverState.workers.find((w) => w.id === wid);
        if (worker) sendRework(worker, 'context');
        break;
      }
      case 'copy-text': {
        const text = target.getAttribute('data-copy') || '';
        const label = target.getAttribute('data-copy-label') || '内容';
        copyText(text, label);
        break;
      }
      default:
        break;
    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target;

    const agyBaseTier = el.getAttribute('data-agy-base');
    if (agyBaseTier === 'topTier' || agyBaseTier === 'midTier') {
      const families = getAgyBaseModelFamilies();
      const prevParsed = parseAgyModelChoice(ui.draftConfig[agyBaseTier].model, families);
      const built = buildAgyModelFromBaseAndEffort(el.value, prevParsed.effort, families);
      ui.draftConfig[agyBaseTier].model = built.model;
      ui.draftConfig[agyBaseTier].label = built.label;
      ui.isConfigDirty = true;
      render();
      return;
    }

    const configKey = el.getAttribute('data-config');
    if (configKey) {
      const isTextOrNumber = el.tagName === 'INPUT' && el.type !== 'checkbox';
      let value = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'number') {
        value = Number.parseInt(el.value, 10) || 1;
      }
      setNestedConfig(configKey, value);

      if (configKey === 'bottomTier.providerId') {
        const nextProvider = ui.serverState.providers.find((p) => p.id === value);
        if (nextProvider) {
          const models = Array.isArray(nextProvider.models) ? nextProvider.models : [];
          if (!models.includes(ui.draftConfig.bottomTier.model)) {
            ui.draftConfig.bottomTier.model = nextProvider.defaultModel || models[0] || '';
          }
        }
        syncCustomModelMode();
      }
      if (isTextOrNumber) {
        markSaveBarDirtyInDom();
      } else {
        render();
      }
      return;
    }

    const pformKey = el.getAttribute('data-pform');
    if (pformKey) {
      ui.providerForm[pformKey] = el.type === 'checkbox' ? el.checked : el.value;
      if (pformKey === 'supportsVision') {
        render();
      }
      return;
    }

    const action = el.getAttribute('data-action');
    if (action === 'toggle-autopoll') {
      ui.autoPoll = el.checked;
      syncPolling();
      return;
    }
    if (action === 'toggle-ping-chat') {
      const pid = el.getAttribute('data-provider-id');
      if (pid) ui.testPingChat[pid] = el.checked;
    }
  });

  root.addEventListener('input', (e) => {
    const el = e.target;
    const configKey = el.getAttribute('data-config');
    if (configKey && (el.tagName === 'INPUT' && el.type !== 'checkbox')) {
      const value = el.type === 'number' ? (Number.parseInt(el.value, 10) || 1) : el.value;
      setNestedConfig(configKey, value);
      markSaveBarDirtyInDom();
      return;
    }

    const pformKey = el.getAttribute('data-pform');
    if (pformKey && el.type !== 'checkbox') {
      ui.providerForm[pformKey] = el.value;
      return;
    }

    const bind = el.getAttribute('data-bind');
    if (bind === 'launch-task') {
      ui.launchTask = el.value;
    } else if (bind === 'rework-prompt') {
      const wid = el.getAttribute('data-worker-id');
      if (wid) ui.reworkPromptMap[wid] = el.value;
    }
  });

  root.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'provider-form') {
      e.preventDefault();
      submitProviderForm();
    }
  });
}

// ---------- Boot ----------

async function boot() {
  bindEvents();
  render();

  try {
    await app.connect();
    ui.connected = true;

    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

    ui.hostCapabilities = app.getHostCapabilities() || {};

    setTimeout(() => {
      if (!hasReceivedState && ui.connected) {
        refreshState();
      }
    }, 120);
  } catch (err) {
    ui.loading = false;
    ui.errorBanner = `连接 MCP 宿主失败：${err?.message || String(err)}`;
    render();
  }
}

boot();
