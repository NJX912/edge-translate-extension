const DEFAULTS = { autoTranslate: false, targetLang: "auto" };

async function load() {
  const settings = await chrome.storage.local.get(DEFAULTS);
  document.getElementById("autoTranslate").checked = !!settings.autoTranslate;
  document.getElementById("targetLang").value = settings.targetLang || "auto";
}

async function save() {
  const settings = {
    autoTranslate: document.getElementById("autoTranslate").checked,
    targetLang: document.getElementById("targetLang").value
  };
  await chrome.storage.local.set(settings);
  const status = document.getElementById("status");
  status.textContent = "已保存";
  status.classList.add("show");
  setTimeout(() => status.classList.remove("show"), 1500);
}

document.getElementById("save").addEventListener("click", save);
load();
