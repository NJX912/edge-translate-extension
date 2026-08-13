// Content Script：监听文本选中事件，显示翻译按钮与结果悬浮窗。
// 与 Background 之间通过 chrome.runtime.sendMessage 通信。
(() => {
  if (window.__edgeFanyiInjected) return;
  window.__edgeFanyiInjected = true;

  const SELECT_LIMIT = 5000;
  const DEFAULT_SETTINGS = { autoTranslate: false, targetLang: "auto" };

  // ---------- 创建 Shadow DOM 界面（隔离页面样式） ----------
  const host = document.createElement("div");
  host.id = "__edge_fanyi_host__";
  host.style.cssText = "all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .fanyi {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft YaHei", "PingFang SC", sans-serif;
    --accent: #2563eb;
    --accent-hover: #1d4ed8;
    --bg: #ffffff;
    --fg: #1f2937;
    --muted: #6b7280;
    --border: #e5e7eb;
    --shadow: 0 6px 24px rgba(0, 0, 0, 0.16);
  }
  @media (prefers-color-scheme: dark) {
    .fanyi {
      --accent: #60a5fa;
      --accent-hover: #93c5fd;
      --bg: #1f2937;
      --fg: #f3f4f6;
      --muted: #9ca3af;
      --border: #374151;
      --shadow: 0 6px 24px rgba(0, 0, 0, 0.55);
    }
  }

  .fanyi-btn {
    position: fixed;
    top: 0; left: 0;
    width: 30px; height: 30px;
    border-radius: 50%;
    border: none;
    background: var(--accent);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: var(--shadow);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease, background 0.12s ease, transform 0.12s ease;
  }
  .fanyi-btn:hover { background: var(--accent-hover); }
  .fanyi-btn[data-active="1"] { opacity: 1; pointer-events: auto; }

  .fanyi-popup {
    position: fixed;
    top: 0; left: 0;
    width: 320px;
    max-width: min(420px, calc(100vw - 24px));
    min-height: 64px;
    background: var(--bg);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: var(--shadow);
    font-size: 14px;
    line-height: 1.6;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s ease;
  }
  .fanyi-popup[data-open="1"] { opacity: 1; pointer-events: auto; }

  .fanyi-popup-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 10px;
    border-bottom: 1px solid var(--border);
  }
  .fanyi-lang {
    font-size: 12px;
    font-weight: 600;
    color: var(--accent);
  }
  .fanyi-actions { display: flex; gap: 2px; }
  .fanyi-act {
    border: none;
    background: transparent;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.4;
    padding: 2px 6px;
    border-radius: 6px;
    cursor: pointer;
  }
  .fanyi-act:hover { background: rgba(128, 128, 128, 0.15); color: var(--fg); }
  .fanyi-close { font-size: 16px; font-weight: 600; padding: 0 6px; }

  .fanyi-popup-body { padding: 10px 12px; max-height: 60vh; overflow-y: auto; }
  .fanyi-src {
    font-size: 12.5px;
    color: var(--muted);
    white-space: pre-wrap;
    word-break: break-word;
    margin-bottom: 6px;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .fanyi-out {
    font-size: 14.5px;
    color: var(--fg);
    white-space: pre-wrap;
    word-break: break-word;
  }
  .fanyi-loading { color: var(--muted); }
  .fanyi-error { color: #dc2626; }
</style>
<div class="fanyi">
  <button class="fanyi-btn" id="fanyi-btn" type="button" title="翻译">译</button>
  <div class="fanyi-popup" id="fanyi-popup">
    <div class="fanyi-popup-header">
      <span class="fanyi-lang" id="fanyi-lang">翻译</span>
      <span class="fanyi-actions">
        <button class="fanyi-act" id="fanyi-copy" type="button" title="复制译文">复制</button>
        <button class="fanyi-act fanyi-close" id="fanyi-close" type="button" title="关闭">&times;</button>
      </span>
    </div>
    <div class="fanyi-popup-body">
      <div class="fanyi-src" id="fanyi-src"></div>
      <div class="fanyi-out" id="fanyi-out"></div>
    </div>
  </div>
</div>`;
  (document.body || document.documentElement).appendChild(host);

  const btn = shadow.getElementById("fanyi-btn");
  const popup = shadow.getElementById("fanyi-popup");
  const langEl = shadow.getElementById("fanyi-lang");
  const srcEl = shadow.getElementById("fanyi-src");
  const outEl = shadow.getElementById("fanyi-out");
  const copyEl = shadow.getElementById("fanyi-copy");
  const closeEl = shadow.getElementById("fanyi-close");

  // ---------- 工具函数 ----------
  function isUI(target) {
    if (!target || !target.getRootNode) return false;
    return target === host || target.getRootNode() === shadow;
  }

  function getSelectionInfo() {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) {
      const text = sel.toString().trim();
      if (text) return { text, from: detectLang(text) };
    }
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      const start = active.selectionStart;
      const end = active.selectionEnd;
      if (start != null && end != null && start !== end) {
        const text = active.value.slice(start, end).trim();
        if (text) return { text, from: detectLang(text) };
      }
    }
    return null;
  }

  function getAnchorRect() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const r = sel.getRangeAt(0).getBoundingClientRect();
      if (r && (r.width || r.height)) return r;
    }
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      return active.getBoundingClientRect();
    }
    return null;
  }

  // 简单语言检测：中文字符占比超过 20% 视为中文，否则视为英文
  function detectLang(text) {
    const cjk = (text.match(/[一-鿿㐀-䶿]/g) || []).length;
    const letters = text.replace(/\s/g, "").length;
    if (letters === 0) return "en";
    return cjk / letters > 0.2 ? "zh-CN" : "en";
  }

  function langLabel(code) {
    return { "zh-CN": "中文", en: "英文", auto: "自动" }[code] || code;
  }

  function pickTarget(text, targetLang) {
    if (targetLang && targetLang !== "auto") return targetLang;
    return detectLang(text) === "zh-CN" ? "en" : "zh-CN";
  }

  async function getSettings() {
    const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
    return Object.assign({}, DEFAULT_SETTINGS, stored);
  }

  // ---------- 定位与显示 ----------
  function showButton(rect) {
    btn.style.transform = "";
    const w = btn.getBoundingClientRect().width || 30;
    const h = btn.getBoundingClientRect().height || 30;
    let left = rect.left + rect.width / 2 - w / 2;
    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - 8) top = rect.top - h - 8;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    top = Math.max(8, top);
    btn.style.transform = `translate(${left}px, ${top}px)`;
    btn.setAttribute("data-active", "1");
  }

  function hideButton() {
    btn.removeAttribute("data-active");
  }

  function showPopup(rect) {
    popup.style.left = "0px";
    popup.style.top = "0px";
    const w = popup.getBoundingClientRect().width;
    const h = popup.getBoundingClientRect().height;
    let left = rect.left + rect.width / 2 - w / 2;
    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - 8) top = rect.top - h - 8;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
    popup.style.left = left + "px";
    popup.style.top = top + "px";
    popup.getBoundingClientRect(); // 强制回流后再显示，保证过渡动画
    popup.setAttribute("data-open", "1");
  }

  function hidePopup() {
    popup.removeAttribute("data-open");
  }

  function hideAll() {
    hideButton();
    hidePopup();
  }

  // ---------- 翻译流程 ----------
  async function translateSelection() {
    const info = getSelectionInfo();
    const rect = getAnchorRect();
    if (!info || !rect) return;
    const settings = await getSettings();
    const from = info.from;
    const to = pickTarget(info.text, settings.targetLang);

    langEl.textContent = `${langLabel(from)} → ${langLabel(to)}`;
    srcEl.textContent = info.text;
    outEl.textContent = "";
    const loading = document.createElement("div");
    loading.className = "fanyi-loading";
    loading.textContent = "翻译中…";
    outEl.appendChild(loading);
    hideButton();
    showPopup(rect);

    let resp;
    try {
      resp = await chrome.runtime.sendMessage({ type: "TRANSLATE", text: info.text, from, to });
    } catch (err) {
      resp = { ok: false, error: "无法连接后台服务：" + err.message };
    }

    outEl.textContent = "";
    if (resp && resp.ok) {
      outEl.textContent = (resp.text || "").trim() || "（无译文）";
    } else {
      const error = document.createElement("div");
      error.className = "fanyi-error";
      error.textContent = (resp && resp.error) ? resp.error : "翻译失败，请重试";
      outEl.appendChild(error);
    }
  }

  // ---------- 事件绑定 ----------
  let showTimer = null;

  function onMouseUp(e) {
    if (isUI(e.target)) return;
    clearTimeout(showTimer);
    showTimer = setTimeout(() => {
      const info = getSelectionInfo();
      if (!info || info.text.length > SELECT_LIMIT) {
        hideAll();
        return;
      }
      const rect = getAnchorRect();
      if (!rect) {
        hideAll();
        return;
      }
      hidePopup();
      showButton(rect);
      getSettings().then((s) => {
        if (s.autoTranslate) translateSelection();
      });
    }, 50);
  }

  document.addEventListener("mouseup", onMouseUp, true);
  document.addEventListener("keyup", (e) => {
    if (e.key === "Shift") onMouseUp(e);
  }, true);
  document.addEventListener("mousedown", (e) => {
    if (!isUI(e.target)) hidePopup();
  }, true);
  window.addEventListener("scroll", hideAll, true);
  window.addEventListener("resize", hideAll);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideAll();
  }, true);

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    translateSelection();
  });
  closeEl.addEventListener("click", (e) => {
    e.stopPropagation();
    hideAll();
  });
  copyEl.addEventListener("click", async (e) => {
    e.stopPropagation();
    const text = outEl.textContent;
    if (!text) return;
    const flash = () => {
      copyEl.textContent = "已复制";
      setTimeout(() => (copyEl.textContent = "复制"), 1200);
    };
    try {
      await navigator.clipboard.writeText(text);
      flash();
    } catch (err) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        flash();
      } catch (_) {}
      ta.remove();
    }
  });
})();
