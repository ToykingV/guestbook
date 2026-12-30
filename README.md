# 冬日祝福簿

一个以 GitHub Issues 保存内容的新年留言板。浏览和发布都由浏览器直接调用 GitHub API，不需要自建后端。公开留言可以直接浏览，发布留言需要填写自己的 GitHub Token。

## 功能

- 固定倒数至北京时间 2027 年元旦，也可手动更换日期
- 洛丽塔新年主题、常态飘雪与动画开关
- 元旦零点停雪放烟花，十分钟后页面碎成方块颗粒，只留下「新年快乐」和烟花
- GitHub Issues 留言分页、最新/最早排序和关键词搜索
- 通过个人 GitHub Token 发布留言，Token 只暂存在当前浏览器标签页
- 手机、平板和桌面响应式布局

## GitHub Pages 部署

确认仓库已开启 Issues。希望所有人都能直接浏览，就使用公开仓库。默认读取位置在 `app.js` 顶部配置：

```javascript
const DEFAULT_CONFIG = { owner: 'toykingv', repo: 'guestbook' };
```

1. 将本项目文件提交到仓库。
2. 在仓库 **Settings → Pages** 中选择 **Deploy from a branch**。
3. 选择 `main` 分支和根目录并保存。
4. 打开 `https://<用户名>.github.io/<仓库名>/`。无需部署 Worker，也无需设置后端密钥。

## 手动配置 Token

1. 在 GitHub 的 [Fine-grained tokens](https://github.com/settings/personal-access-tokens) 页面新建 Token。选择正确的仓库所有者，将权限限制到目标仓库，只授予 **Issues: Read and write**。Token 不会增加其所属账号原本没有的仓库权限。
2. 打开你信任的留言板页面，点击 **GitHub 配置**。填写仓库所有者、仓库名和自己的 Token，然后保存。
3. 填写昵称和留言，点击 **发布留言**。GitHub Issue 会记录 Token 所属的 GitHub 账号；表单昵称不能替换这个账号。

- Token 存在当前标签页的会话存储里，普通刷新保留。离开共享设备前请点击 **清除 Token**，或直接在 GitHub 撤销 Token。它只随 API 请求发送给 GitHub，不会写进留言正文或仓库文件。
- 不要把 Token 写进 JS、HTML、提交记录或聊天，也不要分享给其他访客。曾公开的 Token 应撤销后重新生成。
- 如果另外部署过旧版 Cloudflare Worker，请在 Cloudflare 控制台删除该 Worker 的旧密钥；此项目的代码更新不会修改线上 Worker。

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
- 留言正文按纯文本写入 Issue，避免把输入渲染为 `@提及` 或外部图片；旧版留言仍可读取。
- 公开 API 的匿名读取额度有限；搜索最多可翻阅前 1,000 条匹配结果。

## 文件结构

```text
guestbook/
├── index.html                页面结构
├── style.css                 洛丽塔新年样式
├── app.js                    飘雪、读取、搜索、配置与提交逻辑
├── celebration.js            跨年计时、烟花与方块碎裂
├── .gitignore                排除本地密钥文件
└── README.md                 部署和修改说明
```

## 本地预览

```bash
python -m http.server 4173 --bind 127.0.0.1
```

访问 `http://127.0.0.1:4173/`。如需测试发布，请用页面上的配置表单，不要把真实 Token 写进项目文件。

## License

MIT
