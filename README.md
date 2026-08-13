# 划词翻译（Edge 扩展）

一个基于 **Manifest V3** 的 Microsoft Edge / Chrome 浏览器扩展，选中网页任意文本即可划词翻译（中英互译），默认使用 **MyMemory 免费接口**，无需注册、无需 key、无需实名。

## 功能特性

- 选中文本后，鼠标附近自动出现悬浮「译」按钮，点击即可翻译
- 支持**自动翻译**模式：选中后直接显示结果，无需点击
- 自动识别语言：中文 → 英文，英文 → 中文（也可在设置中手动指定目标语言）
- 翻译结果以简洁气泡显示，支持**一键复制**与**关闭**
- 深色 / 浅色主题跟随系统自动切换
- 输入框、文本域内的选中文本同样支持
- 纯 HTML / CSS / JavaScript 实现，无任何第三方框架

## 项目结构

```
├── manifest.json            # MV3 清单
├── background.js            # 后台 Service Worker，负责调用翻译接口
├── config.js                # 翻译服务配置（provider 切换 / 有道密钥）
├── lib/
│   └── md5.js               # 纯 JS MD5，用于有道 API v3 签名
├── content/
│   └── content.js           # Content Script：监听选中事件、渲染悬浮窗
├── options/
│   ├── options.html         # 设置页
│   ├── options.css
│   └── options.js
├── icons/                   # 扩展图标（16 / 48 / 128）
└── README.md
```

## 安装与使用

1. **下载代码**到本地文件夹（本目录即为插件根目录）。
2. **生成本地配置文件**：把 `config.example.js` 复制为 `config.js`。
   > `config.js` 已被 `.gitignore` 忽略、不入库，可放心填入邮箱或密钥。
3. **（可选）配置翻译服务**：默认使用 MyMemory 免费接口，无需配置即可用；
   在 `config.js` 的 `mymemory.email` 填邮箱可把额度提升到 50000 字符/天。如需切换有道 API，见下方「配置说明」。
4. 打开 Edge 浏览器，地址栏输入 `edge://extensions`。
5. 开启右上角「**开发人员模式**」。
6. 点击「**加载解压缩的扩展**」，选择本插件文件夹。
7. 加载后先点击扩展,再保存设置
8. 任意网页中选中一段文字，点击悬浮「译」按钮即可翻译。

> Chrome 浏览器步骤相同：`chrome://extensions` → 开发者模式 → 加载已解压的扩展程序。

## 配置说明（config.js）

> `config.js` 不入库（已在 `.gitignore` 中），仓库里提供的是模板 `config.example.js`。请复制为 `config.js` 后按需修改。

`provider` 字段切换翻译服务：

| 值 | 服务 | 要求 |
| --- | --- | --- |
| `"mymemory"`（默认） | MyMemory 免费接口 | 无需注册 / key / 实名；匿名约 5000 字符/天（注册邮箱可提升额度） |
| `"youdao"` | 有道翻译 API | 需在有道智云申请 `appKey` / `secret`，并开通文本翻译服务 |

有道相关字段（`provider = "youdao"` 时使用）：

| 字段 | 说明 |
| --- | --- |
| `youdao.appKey` | 有道智云应用 ID |
| `youdao.secret` | 有道智云应用密钥 |
| `youdao.apiUrl` | 有道翻译开放接口，一般无需修改 |

> 使用 MyMemory 时无需填写任何密钥。请勿将含真实密钥的仓库设为公开。

## 设置项（点击工具栏图标进入）

- **自动翻译**：开启后选中文本立即翻译，无需点击按钮
- **目标语言**：`自动` / `简体中文` / `英语`

## 技术说明

- **Manifest V3** 规范，使用 `Service Worker` 作为后台
- Content Script 与 Background 通过 `chrome.runtime.sendMessage` 通信
- 翻译请求由 Background 发起，避免网页跨域问题
- 悬浮窗 UI 使用 Shadow DOM 隔离页面样式，不受宿主网页 CSS 影响
- 权限仅申请 `activeTab`、`storage`、`scripting`，`host_permissions` 为 `<all_urls>`

## 常见问题

**点击翻译无反应 / 提示未配置？**
使用 MyMemory 时无需配置；若提示与有道相关，说明 `config.js` 中 `provider` 设为 `"youdao"` 但密钥未填写，请检查。

**提示"不支持的语种方向（应用可能未开通文本翻译服务）"？**
这是有道返回的错误（错误码 202）。多数情况是应用未开通「文本翻译」服务，请在有道智云控制台检查产品开通与应用绑定。

**MyMemory 提示配额问题？**
匿名免费额度约 5000 字符/天。在 `config.js` 的 `mymemory.email` 里填一个**可用邮箱**，即可把额度提升到 50000 字符/天（无需注册，官方通过 `de` 参数识别）。

> 额度说明可参考 [MyMemory Usage Limits](https://mymemory.translated.net/doc/usagelimits.php)。

## License

MIT
