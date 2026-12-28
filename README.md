# 📝 Guestbook — GitHub 留言板

一个纯前端、零后端的留言板网页，利用 **GitHub Issues** 作为数据存储，可部署在 **GitHub Pages** 上供任何人访问和留言。

## ✨ 功能特性

- 🌐 **零后端** — 纯静态页面，利用 GitHub Issues API 存储数据
- 🎨 **精美 UI** — 深色主题 + 流畅动画，支持移动端响应式
- 💬 **实时留言** — 访客填写昵称和留言即可发布
- 🔄 **排序切换** — 支持按最新/最早排序浏览
- 📄 **分页浏览** — 上一页/下一页浏览 GitHub Issues 留言
- 🔎 **留言搜索** — 搜索 GitHub Issues 标题和正文中的昵称、留言内容
- 🎆 **新年倒计时** — 自动显示距离下一个 1 月 1 日的时间，跨年后自动切换年份
- ❄️ **常态飘雪** — 页面打开后自动下雪，按钮可暂停/恢复；白色雪花带粉紫描边，深色背景下清晰可见
- 🎀 **洛丽塔新年主题** — 樱粉、奶油白、蝴蝶结与蕾丝装饰
- 🔒 **可选 Token** — 配置 GitHub Token 可提高 API 速率限制
- 📱 **响应式** — 手机、平板、桌面完美适配

## 🚀 快速部署（5 分钟）

### 第 1 步：Fork 或创建仓库

1. 在 GitHub 上创建一个**公开仓库**，名称随意（如 `guestbook`）
2. 将本目录下的三个文件上传到仓库根目录：
   - `index.html`
   - `style.css`
   - `app.js`

### 第 2 步：开启 GitHub Pages

1. 进入仓库 → **Settings** → **Pages**
2. **Source** 选择 `Deploy from a branch`
3. **Branch** 选择 `main`（或 `master`）→ 点击 **Save**
4. 等待约 30 秒，访问 `https://<你的用户名>.github.io/<仓库名>/`

### 第 3 步：配置留言板

打开网页后：

1. 点击页面底部的 **⚙️ 配置** 按钮
2. 填写你的 **GitHub 用户名** 和 **仓库名称**
3. （可选）生成一个 [GitHub Token](https://github.com/settings/tokens) 填入，可提高 API 调用限额
4. 点击 **💾 保存配置**

> ⚠️ **Token 仅保存在访客的浏览器 localStorage 中，不会上传到任何服务器。**

### 第 4 步：（推荐）预填默认配置

如果你想让访客打开就能直接用、无需手动配置，直接修改 `app.js` 顶部的 `DEFAULT_CONFIG`：

```javascript
const DEFAULT_CONFIG = {
    owner: '你的GitHub用户名',
    repo:  '你的仓库名',
    token: '',  // 留空即可，访客浏览器会用自己的匿名配额
};
```

同时修改 `index.html` 中 `<script src="app.js">` 之前的部分，无需改动。

推送后 GitHub Pages 会自动更新。

## 📋 使用说明

- 任何人打开网页 → 输入昵称 + 留言 → 点击发布
- 留言会以 **GitHub Issue** 的形式保存在你的仓库中
- 你可以在仓库的 Issues 页面统一管理（置顶、锁定、删除等）
- 每条留言的 Issue 标题格式为 `[留言] 昵称`

### 修改倒计时目标

无需把年份写死成 2027。`app.js` 中的 `getCountdownTarget()` 会根据浏览器本地时间自动设为“当前年份的下一年 1 月 1 日”：例如 2026 年显示 2027-01-01，到了 2027 年会自动显示 2028-01-01。

若想改成其他目标日期，只需修改 `app.js` 顶部这一行：

```javascript
const CUSTOM_COUNTDOWN_TARGET = '2027-02-06T00:00:00';
```

留空 `''` 就会恢复为自动倒数到下一个元旦。目标时间按访客浏览器的本地时区解释；页面中的日期和装饰年份会跟着目标自动更新。

留言分页和搜索都通过 GitHub Issues API 获取数据。搜索使用 GitHub 的 Issues 搜索接口，匿名访问的 API 额度较低；遇到限额时可在页面配置只读公开仓库可用的 Token（发布留言仍需要有写入权限的 Token）。

## 🔧 进阶配置

### 提高 API 限额

未认证请求：每小时 60 次  
认证请求（带 Token）：每小时 5000 次

搜索走 GitHub Search API，匿名额度通常低于普通 Issues 读取。搜索结果依照 GitHub Search API 的索引，最多可翻阅前 1,000 条匹配结果；日常分页读取不受这个搜索上限影响。

**生成 Token 步骤：**
1. GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)
2. 点击 **Generate new token** → 勾选 `public_repo` 权限
3. 复制 Token，粘贴到配置弹窗中

### 自定义样式

编辑 `style.css` 中的 `:root` 变量即可一键换色：

```css
:root {
    --primary: #6366f1;       /* 主色调 */
    --bg: #0f172a;            /* 背景色 */
    --bg-card: #1e293b;       /* 卡片背景 */
    --text: #e2e8f0;          /* 文字颜色 */
    /* ... */
}
```

## 📁 文件结构

```
guestbook/
├── index.html    ← 页面结构
├── style.css     ← 样式表
├── app.js        ← 核心逻辑（GitHub API 交互）
└── README.md     ← 本文件
```

## 🛡️ 安全提示

- 仓库建议设为 **Public**（GitHub Pages 免费版仅支持公开仓库）
- 不要将高权限 Token 硬编码到 `app.js` 中
- 建议创建一个**仅限 `public_repo` 权限**的 Token
- 可在仓库 Settings → Moderation 中开启 Issue 评论限制

## 📜 License

MIT License — 随意使用、修改、分发 🎉
