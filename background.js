// Background Service Worker：负责调用翻译接口，避免跨域问题。
importScripts("lib/md5.js", "config.js");

// ================= 翻译服务分发 =================
async function doTranslate(text, from, to) {
  const provider = TRANSLATE_CONFIG.provider;

  if (provider === "mymemory") {
    return await translateMyMemory(text, from, to);
  }

  if (provider === "youdao") {
    if (!youdaoConfigured()) {
      throw new Error("尚未配置有道翻译 API，请先在 config.js 中填写 appKey 和 secret。");
    }
    const data = await translateYoudao(text, from, to);
    const translations = (data.translation || []).filter(Boolean);
    if (!translations.length) throw new Error("有道返回空译文");
    return translations.join("\n");
  }

  throw new Error("未知的翻译服务：" + provider);
}

// ================= MyMemory（免费，无需 key / 实名） =================
async function translateMyMemory(text, from, to) {
  const params = new URLSearchParams({ q: text, langpair: from + "|" + to });
  // 带上注册邮箱（de 参数）可将每日额度从约 5000 字提升到 50000 字
  const email = TRANSLATE_CONFIG.mymemory && TRANSLATE_CONFIG.mymemory.email;
  if (email) params.set("de", email);
  const resp = await fetch("https://api.mymemory.translated.net/get", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: params.toString()
  });

  if (!resp.ok) {
    throw new Error("MyMemory 请求失败：HTTP " + resp.status);
  }

  const data = await resp.json();
  if (data.responseStatus !== 200) {
    const msg =
      (data.responseDetails || (data.responseData && data.responseData.errorMessage)) ||
      "MyMemory 错误 " + data.responseStatus;
    throw new Error(msg);
  }

  const result = data.responseData && data.responseData.translatedText;
  if (!result) throw new Error("MyMemory 无译文返回");
  return result;
}

// ================= 有道翻译 API =================
// 有道签名所需的截断规则：长度 <= 20 原样返回；否则前 10 字符 + 长度 + 后 10 字符。
function truncate(text) {
  var len = text.length;
  if (len <= 20) return text;
  return text.substring(0, 10) + len + text.substring(len - 10, len);
}

// 有道翻译常见错误码说明
const YOUDAO_ERRORS = {
  "101": "缺少必填参数",
  "102": "appKey 无效，请检查 config.js",
  "103": "不支持的翻译方向",
  "104": "应用不存在",
  "105": "签名无效",
  "106": "请求频率过高",
  "107": "账号余额不足或配额用尽",
  "108": "curtime 时间戳无效",
  "109": "IP 未被授权",
  "111": "请求过于频繁，请稍后再试",
  "113": "翻译文本过长",
  "202": "不支持的语种方向（应用可能未开通文本翻译服务）",
  "203": "翻译文本为空或无效"
};

function youdaoConfigured() {
  return (
    TRANSLATE_CONFIG.youdao &&
    TRANSLATE_CONFIG.youdao.appKey &&
    TRANSLATE_CONFIG.youdao.secret &&
    TRANSLATE_CONFIG.youdao.appKey.indexOf("YOUR_") !== 0
  );
}

async function translateYoudao(text, from, to) {
  // MyMemory 用 zh-CN，有道用 zh-CHS，这里做一次兼容转换
  var youdaoFrom = from === "zh-CN" ? "zh-CHS" : from;
  var youdaoTo = to === "zh-CN" ? "zh-CHS" : to;

  var salt = Date.now().toString() + Math.floor(Math.random() * 100000).toString();
  var curtime = Math.round(Date.now() / 1000).toString();
  var sign = md5(
    TRANSLATE_CONFIG.youdao.appKey +
      truncate(text) +
      salt +
      curtime +
      TRANSLATE_CONFIG.youdao.secret
  );

  var body = new URLSearchParams();
  body.set("q", text);
  body.set("from", youdaoFrom || "auto");
  body.set("to", youdaoTo);
  body.set("appKey", TRANSLATE_CONFIG.youdao.appKey);
  body.set("salt", salt);
  body.set("sign", sign);
  body.set("signType", "v3");
  body.set("curtime", curtime);

  var resp = await fetch(TRANSLATE_CONFIG.youdao.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: body.toString()
  });

  if (!resp.ok) {
    throw new Error("有道 API 请求失败：HTTP " + resp.status);
  }

  var data = await resp.json();
  if (data.errorCode && data.errorCode !== "0") {
    throw new Error(YOUDAO_ERRORS[data.errorCode] || "有道返回错误：" + data.errorCode);
  }
  return data;
}

// ================= 消息监听 =================
chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message) return;

  if (message.type === "TRANSLATE") {
    doTranslate(message.text, message.from, message.to)
      .then(function (text) {
        sendResponse({ ok: true, text: text });
      })
      .catch(function (err) {
        sendResponse({ ok: false, error: err.message || "翻译失败" });
      });
    return true; // 异步响应
  }

  if (message.type === "GET_SETTINGS") {
    chrome.storage.local
      .get({ autoTranslate: false, targetLang: "auto" })
      .then(function (settings) {
        sendResponse({ ok: true, settings: settings });
      });
    return true;
  }

  if (message.type === "SAVE_SETTINGS") {
    chrome.storage.local
      .set(message.settings || {})
      .then(function () {
        sendResponse({ ok: true });
      })
      .catch(function (err) {
        sendResponse({ ok: false, error: err.message });
      });
    return true;
  }
});

// 点击工具栏图标时打开设置页
chrome.action.onClicked.addListener(function () {
  chrome.runtime.openOptionsPage();
});
