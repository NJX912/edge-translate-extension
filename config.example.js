// =============================================================
// 翻译服务配置 —— 示例模板
//
// 使用方式：复制本文件为 config.js 再修改。
//   cp config.example.js config.js
//
// config.js 已被 .gitignore 忽略，不会提交到仓库，
// 可以放心填入你的 MyMemory 邮箱或有道密钥。
// =============================================================
const TRANSLATE_CONFIG = {
  // 当前使用的翻译服务
  provider: "mymemory",

  // ---- MyMemory 配置 ----
  mymemory: {
    // 可选：填一个可用邮箱即可把每日额度从约 5000 字提升到 50000 字。
    // 无需注册，仅用于联系与额度统计。
    email: ""
  },

  // ---- 有道翻译 API 配置（仅当 provider = "youdao" 时使用）----
  youdao: {
    // 应用 ID（appKey），在有道智云申请后填写
    appKey: "YOUR_APP_KEY",
    // 应用密钥（secret）
    secret: "YOUR_SECRET",
    // 有道翻译开放接口
    apiUrl: "https://openapi.youdao.com/api"
  }
};
