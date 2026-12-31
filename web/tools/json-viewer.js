(function (global) {
    'use strict';

    const DEFAULT_EXPAND_DEPTH = 2;
    const MAX_PARSE_DEPTH = 8;
    const MULTILINE_TEXT_THRESHOLD = 90;

    function esc(val) {
        if (val === undefined || val === null) return '';
        return String(val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * 尝试将可能是 JSON 的字符串解析为对象/数组；
     * 若遇到被多包了一层的转义 JSON 字符串，会在有限深度内继续解包。
     */
    function tryParseJSONString(raw) {
        const trimmed = raw.trim();
        if (!trimmed) return { ok: false, value: raw };
        const first = trimmed[0];
        const last = trimmed[trimmed.length - 1];
        const looksLikeContainer = (first === '{' && last === '}') || (first === '[' && last === ']');
        const looksLikeQuotedJSON = first === '"' && last === '"' && trimmed.length > 2;
        if (!looksLikeContainer && !looksLikeQuotedJSON) {
            return { ok: false, value: raw };
        }
        try {
            const parsed = JSON.parse(trimmed);
            return { ok: true, value: parsed };
        } catch {
            return { ok: false, value: raw };
        }
    }

    /**
     * 将字符串中残留的字面量转义符号（如 \n、\r\n、\t、\"）转换为人类可直接阅读的真实字符。
     * 仅在检测到字面量反斜杠转义时处理，避免破坏普通文本中的路径或正则。
     */
    function unescapeDisplayText(str) {
        if (typeof str !== 'string' || !str.includes('\\')) return str;
        return str
            .replace(/\\r\\n/g, '\n')
            .replace(/\\n/g, '\n')
            .replace(/\\r/g, '\n')
            .replace(/\\t/g, '\t')
            .replace(/\\"/g, '"')
            .replace(/\\\\/g, '\\');
    }

    /**
     * 递归归一化数据：自动解包嵌套 JSON 字符串，供 KV 视图与“原始 JSON（已解包）”共用。
     */
    function normalizeJSONValue(value, depth = 0) {
        if (depth >= MAX_PARSE_DEPTH || value === null || value === undefined) return value;
        if (typeof value === 'string') {
            const parsed = tryParseJSONString(value);
            if (parsed.ok) {
                return normalizeJSONValue(parsed.value, depth + 1);
            }
            return value;
        }
        if (Array.isArray(value)) {
            return value.map((item) => normalizeJSONValue(item, depth + 1));
        }
        if (typeof value === 'object') {
            const out = {};
            for (const [k, v] of Object.entries(value)) {
                out[k] = normalizeJSONValue(v, depth + 1);
            }
            return out;
        }
        return value;
    }

    function summarizeContainer(val) {
        if (Array.isArray(val)) return `[${val.length} 项]`;
        const count = Object.keys(val).length;
        return `{${count} 字段}`;
    }

    function renderScalar(val) {
        if (val === null) return '<span class="jv-null">null</span>';
        if (val === undefined) return '<span class="jv-null">undefined</span>';
        const type = typeof val;
        if (type === 'boolean') {
            return `<span class="jv-bool ${val ? 'is-true' : 'is-false'}">${val ? 'true' : 'false'}</span>`;
        }
        if (type === 'number') {
            return `<span class="jv-num">${esc(val)}</span>`;
        }
        const readable = unescapeDisplayText(String(val));
        if (readable === '') {
            return '<span class="jv-null">"" (空字符串)</span>';
        }
        const isLongOrMultiline = readable.includes('\n') || readable.length > MULTILINE_TEXT_THRESHOLD;
        if (isLongOrMultiline) {
            return `<div class="jv-text-block">${esc(readable)}</div>`;
        }
        return `<span class="jv-str">${esc(readable)}</span>`;
    }

    function isLongTextValue(val) {
        if (typeof val !== 'string') return false;
        const readable = unescapeDisplayText(val);
        return readable.includes('\n') || readable.length > MULTILINE_TEXT_THRESHOLD;
    }

    function buildChildPath(parentPath, key, isArray) {
        if (isArray) {
            return `${parentPath}[${key}]`;
        }
        const safeKey = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)
            ? `.${key}`
            : `["${String(key).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
        return parentPath === 'JSON' ? key : `${parentPath}${safeKey}`;
    }

    function renderValueNode(val, depth, expandDepth, parentPath) {
        if (val === null || val === undefined || typeof val !== 'object') {
            return `
                <div class="jv-list jv-root">
                    <div class="jv-leaf-row" data-jv-path="${esc(parentPath)}" data-jv-key="root">
                        <span class="jv-key" title="root">root</span>
                        <span class="jv-val">${renderScalar(val)}</span>
                    </div>
                </div>
            `;
        }

        const isArray = Array.isArray(val);
        const entries = isArray
            ? val.map((item, idx) => [String(idx), item])
            : Object.entries(val);

        if (entries.length === 0) {
            return `<div class="jv-empty-box"><span class="jv-empty">${isArray ? '[] (空数组)' : '{} (空对象)'}</span></div>`;
        }

        const rowsHTML = entries.map(([k, v]) => {
            const keyLabel = isArray ? `#${k}` : k;
            const nodePath = buildChildPath(parentPath, k, isArray);
            const isContainer = v !== null && typeof v === 'object';

            if (isContainer) {
                const childIsArray = Array.isArray(v);
                const childEntries = childIsArray ? v : Object.keys(v);
                if (childEntries.length === 0) {
                    return `
                        <div class="jv-leaf-row" data-jv-path="${esc(nodePath)}" data-jv-key="${esc(k)}">
                            <span class="jv-key" title="${esc(keyLabel)}">${esc(keyLabel)}</span>
                            <span class="jv-val"><span class="jv-empty">${childIsArray ? '[] (空数组)' : '{} (空对象)'}</span></span>
                        </div>
                    `;
                }
                const nextDepth = depth + 1;
                const openAttr = nextDepth < expandDepth ? 'open' : '';
                return `
                    <details class="jv-details jv-branch" ${openAttr}>
                        <summary class="jv-summary" data-jv-path="${esc(nodePath)}" data-jv-key="${esc(k)}">
                            <span class="jv-key">${esc(keyLabel)}</span>
                            <span class="jv-badge">${esc(summarizeContainer(v))}</span>
                        </summary>
                        <div class="jv-children">
                            ${renderValueNode(v, nextDepth, expandDepth, nodePath)}
                        </div>
                    </details>
                `;
            }

            if (isLongTextValue(v)) {
                return `
                    <div class="jv-block-row" data-jv-path="${esc(nodePath)}" data-jv-key="${esc(k)}">
                        <div class="jv-key">${esc(keyLabel)}</div>
                        <div class="jv-val">${renderScalar(v)}</div>
                    </div>
                `;
            }

            return `
                <div class="jv-leaf-row" data-jv-path="${esc(nodePath)}" data-jv-key="${esc(k)}">
                    <span class="jv-key" title="${esc(keyLabel)}">${esc(keyLabel)}</span>
                    <span class="jv-val">${renderScalar(v)}</span>
                </div>
            `;
        }).join('');

        const cls = depth === 0 ? 'jv-list jv-root' : 'jv-list';
        return `<div class="${cls}">${rowsHTML}</div>`;
    }

    async function copyText(text, onNotify) {
        try {
            await navigator.clipboard.writeText(text);
            if (typeof onNotify === 'function') onNotify('已复制 JSON 到剪贴板', 'success');
        } catch {
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
                if (typeof onNotify === 'function') onNotify('已复制 JSON 到剪贴板', 'success');
            } catch {
                if (typeof onNotify === 'function') onNotify('复制失败，请手动复制', 'error');
            }
        }
    }

    function expandAll(container) {
        if (!container) return;
        container.querySelectorAll('details.jv-details').forEach((d) => { d.open = true; });
    }

    function collapseAll(container) {
        if (!container) return;
        container.querySelectorAll('details.jv-details').forEach((d) => { d.open = false; });
    }

    /**
     * 在指定容器内挂载通用 JSON 查看器。
     * 默认展示结构化 KV 视图（自动解嵌套 JSON 字符串并还原转义换行/引号），支持一键切换原始 JSON、复制与路径联动。
     */
    function mountJSONViewer(container, data, options = {}) {
        if (!container) return null;
        const expandDepth = options.expandDepth ?? DEFAULT_EXPAND_DEPTH;
        const onSelect = typeof options.onSelect === 'function' ? options.onSelect : null;
        const onNotify = typeof options.onNotify === 'function' ? options.onNotify : null;
        const onModeChange = typeof options.onModeChange === 'function' ? options.onModeChange : null;

        const normalized = normalizeJSONValue(data);
        const formattedRaw = typeof normalized === 'string'
            ? unescapeDisplayText(normalized)
            : JSON.stringify(normalized, null, 2);

        let mode = options.defaultMode === 'raw' ? 'raw' : 'kv';
        let selectedEl = null;

        container.innerHTML = `
            <div class="jv-wrapper">
                <div class="jv-toolbar">
                    <div class="jv-seg-group" data-jv-tabs>
                        <button type="button" class="jv-seg-btn ${mode === 'kv' ? 'active' : ''}" data-jv-mode="kv">KV 视图</button>
                        <button type="button" class="jv-seg-btn ${mode === 'raw' ? 'active' : ''}" data-jv-mode="raw">原始 JSON</button>
                    </div>
                    <div class="jv-actions">
                        <button type="button" class="jv-btn" data-jv-act="expand">展开全部</button>
                        <button type="button" class="jv-btn" data-jv-act="collapse">折叠全部</button>
                        <button type="button" class="jv-btn" data-jv-act="copy">复制 JSON</button>
                    </div>
                </div>
                <div class="jv-body" data-jv-body></div>
            </div>
        `;

        const bodyEl = container.querySelector('[data-jv-body]');
        const expandBtn = container.querySelector('[data-jv-act="expand"]');
        const collapseBtn = container.querySelector('[data-jv-act="collapse"]');

        const renderBody = () => {
            const isKV = mode === 'kv';
            if (expandBtn) expandBtn.style.display = isKV ? '' : 'none';
            if (collapseBtn) collapseBtn.style.display = isKV ? '' : 'none';
            selectedEl = null;

            if (isKV) {
                bodyEl.innerHTML = renderValueNode(normalized, 0, expandDepth, 'JSON');
            } else {
                bodyEl.innerHTML = `<pre class="jv-raw-pre">${esc(formattedRaw)}</pre>`;
            }
        };

        // 使用 onclick 覆写避免重复挂载时事件监听器叠加
        container.onclick = (e) => {
            const modeBtn = e.target.closest('[data-jv-mode]');
            if (modeBtn) {
                const next = modeBtn.dataset.jvMode;
                if (next === mode) return;
                mode = next;
                container.querySelectorAll('[data-jv-mode]').forEach((b) => {
                    b.classList.toggle('active', b.dataset.jvMode === mode);
                });
                if (onModeChange) onModeChange(mode);
                renderBody();
                return;
            }
            const actBtn = e.target.closest('[data-jv-act]');
            if (actBtn) {
                const act = actBtn.dataset.jvAct;
                if (act === 'expand') {
                    expandAll(bodyEl);
                } else if (act === 'collapse') {
                    collapseAll(bodyEl);
                } else if (act === 'copy') {
                    copyText(formattedRaw, onNotify);
                }
                return;
            }
            const selectable = e.target.closest('[data-jv-path]');
            if (selectable && container.contains(selectable)) {
                if (selectedEl && selectedEl !== selectable) {
                    selectedEl.classList.remove('is-selected');
                }
                selectable.classList.add('is-selected');
                selectedEl = selectable;
                if (onSelect) {
                    onSelect(selectable.dataset.jvPath, selectable.dataset.jvKey);
                }
            }
        };

        renderBody();

        return {
            normalized,
            formattedRaw,
            expandAll: () => expandAll(bodyEl),
            collapseAll: () => collapseAll(bodyEl),
            getMode: () => mode,
            setMode: (next) => {
                if (next !== 'kv' && next !== 'raw') return;
                if (next === mode) return;
                mode = next;
                container.querySelectorAll('[data-jv-mode]').forEach((b) => {
                    b.classList.toggle('active', b.dataset.jvMode === mode);
                });
                if (onModeChange) onModeChange(mode);
                renderBody();
            }
        };
    }

    global.JsonViewer = {
        esc,
        unescapeDisplayText,
        normalizeJSONValue,
        mountJSONViewer,
        expandAll,
        collapseAll
    };
})(window);
