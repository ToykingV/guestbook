# 冬日祝福簿

一个以 GitHub Issues 保存内容的新年留言板。公开留言由浏览器直接读取；发布留言经 Cloudflare Worker 代理，因此访客不需要 GitHub 账号，也不需要填写 Token。

## 功能

- 固定倒数至北京时间 2027 年元旦，也可手动更换日期
- 洛丽塔新年主题、常态飘雪与动画开关
- 元旦零点停雪放烟花，十分钟后页面碎成方块颗粒，只留下「新年快乐」和烟花
- GitHub Issues 留言分页、最新/最早排序和关键词搜索
- 访客匿名发布，GitHub Token 只保存在 Worker Secret
- 蜜罐、服务端字段校验、来源限制和频率限制
- 可选 Cloudflare Turnstile 人机验证
- 手机、平板和桌面响应式布局

## 架构

```text
读取/搜索：访客浏览器 ──────────────> GitHub 公共 API
发布留言：访客浏览器 -> Cloudflare Worker -> GitHub Issues
                              └── GITHUB_TOKEN（Secret）
```

不要把 GitHub Token 写进 `app.js`、HTML 或 `wrangler.toml`，也不要尝试在前端拆分或混淆 Token。浏览器最终总能还原它，GitHub 也可能撤销检测到的密钥。

## 第一次部署

### 1. 准备 GitHub 仓库和 Token

1. 确认目标仓库已启用 Issues，建议使用公开仓库。
2. 在 GitHub 的 **Settings → Developer settings → Personal access tokens → Fine-grained tokens** 新建 Token。
3. Repository access 只选择留言板仓库；Repository permissions 只授予 **Issues: Read and write**。
4. 如果任何 Token 曾经出现在聊天、代码、提交记录或网页中，先在 GitHub 撤销它，再创建新的 Token。本项目不会使用已经暴露的 Token。

### 2. 部署 Cloudflare Worker

先安装 Node.js，然后在项目目录执行：

```bash
npx wrangler@4 login
```

把 `wrangler.toml.example` 复制为 `wrangler.toml`，修改：

```toml
[vars]
GITHUB_OWNER = "toykingv"
GITHUB_REPO = "guestbook"
ALLOWED_ORIGINS = "https://toykingv.github.io"
```

GitHub Pages 的 Origin 只有协议和域名，不包含 `/guestbook/` 路径。本地调试时可临时加入 `http://127.0.0.1:4173`，多个来源用英文逗号分隔。

把新 Token 保存为 Cloudflare Secret；输入时终端不会回显：

```bash
npx wrangler@4 deploy
npx wrangler@4 secret put GITHUB_TOKEN
```

部署结束会返回类似 `https://new-year-guestbook-api.<账号>.workers.dev` 的地址，发布接口为该地址后加 `/api/messages`。

### 3. 连接前端

在 `app.js` 顶部填写完整接口地址：

```javascript
const SUBMIT_API_URL = 'https://new-year-guestbook-api.<账号>.workers.dev/api/messages';
```

仓库读取位置也在 `app.js` 顶部配置：

```javascript
const DEFAULT_CONFIG = { owner: 'toykingv', repo: 'guestbook' };
```

如果 Worker 地址仍是示例占位符，页面会明确显示“发布服务尚未配置”，不会尝试直接调用 GitHub 写入接口。

### 4. 部署 GitHub Pages

1. 将本项目文件提交到仓库。
2. 在仓库 **Settings → Pages** 中选择 **Deploy from a branch**。
3. 选择 `main` 分支和根目录并保存。
4. 打开 `https://<用户名>.github.io/<仓库名>/` 测试读取与发布。

## 可选：启用 Turnstile

仅靠 CORS 不能阻止脚本直接请求 Worker。公开站点建议同时启用频率限制和 Turnstile。

1. 在 Cloudflare Turnstile 中创建站点，添加 GitHub Pages 域名。
2. 把公开的 Site Key 写入 `app.js`：

   ```javascript
   const TURNSTILE_SITE_KEY = '你的公开 Site Key';
   ```

3. 把 Secret Key 保存到 Worker，绝不能写入前端：

   ```bash
   npx wrangler@4 secret put TURNSTILE_SECRET
   ```

前端只会在配置 Site Key 后显示验证组件；Worker 只会在配置 `TURNSTILE_SECRET` 后强制验证。两边应同时启用。

`wrangler.toml.example` 已配置 `GUESTBOOK_RATE_LIMITER`，默认同一 Cloudflare 机房内每个来源 IP 每分钟最多 3 次请求。这是防刷措施，不是全局配额。Worker 会强制要求该绑定存在。

## 修改倒计时

活动日期固定为北京时间 2027 年 1 月 1 日零点，不会自动跳到下一年。以后如果要更换活动日期，修改 `celebration.js` 顶部：

```javascript
const COUNTDOWN_TARGET = '2027-01-01T00:00:00+08:00';
```

`+08:00` 代表北京时间。所有时区的访客在同一时刻进入终场，不依赖浏览器所在的时区，但需要设备时钟正确。修改时间并重新部署后，终场截止点也会改为新时间的 10 分钟后。

### 跨年烟花与清场

- 倒计时归零时停雪并开始放烟花。页面顶部显示「页面即将清空」，倒数固定从跨年时刻算起；刷新不会重置 10 分钟。
- 10 分钟后，页面碎成方块颗粒并淡出，只留下烟花和「新年快乐」。这只改变画面，GitHub Issues 里的留言不会删除。
- 从北京时间 2027 年 1 月 1 日 00:10 起，刷新或重新打开只会显示终场，不再闪现留言板，也不请求留言列表。次日及以后不会自动恢复。
- 本地访问 `http://127.0.0.1:4173/?preview=new-year` 可加速预览：5 秒到零点，再过 12 秒清场。公开网站上的同名参数不生效。
- 系统开启「减少动态效果」时，烟花改为静态图案，省略碎裂动画。

## 留言格式与管理

- 每条留言会创建标题为 `[留言] 昵称` 的 GitHub Issue。
- 邮箱为选填项，但填写后会公开显示在页面和 Issue 中。
- 可直接在 GitHub Issues 中关闭或删除不合适的留言。
- Worker 将访客输入按纯文本写入，避免代发 `@提及` 或外部图片等 GitHub Markdown 内容。
- 公开 API 的匿名读取额度有限；搜索最多可翻阅前 1,000 条匹配结果。
- 前端的“读取配置”只改变从哪个公开仓库读取留言，不涉及发布密钥。

## 文件结构

```text
guestbook/
├── index.html                页面结构
├── style.css                 洛丽塔新年样式
├── app.js                    倒计时、飘雪、读取、搜索与提交逻辑
├── celebration.js            跨年计时、烟花与方块碎裂
├── cloudflare-worker.js      安全发布 API
├── wrangler.toml.example     Worker 配置示例（不含 Secret）
├── .gitignore                排除本地密钥与 Wrangler 文件
└── README.md                 部署和修改说明
```

## 本地预览

```bash
python -m http.server 4173 --bind 127.0.0.1
```

访问 `http://127.0.0.1:4173/`。本地测试真实发布前，必须把该 Origin 临时加入 Worker 的 `ALLOWED_ORIGINS`；不要为了测试把 Token 放到网页里。

## License

MIT
