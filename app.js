/* Guestbook: GitHub Issues backed guestbook with New Year interactions. */
(function () {
    'use strict';

    const DEFAULT_CONFIG = { owner: 'toykingv', repo: 'guestbook' };
    const TOKEN_SESSION_KEY = 'guestbook_session_credential';
    const PLAIN_ISSUE_MARKER = '<!-- guestbook:plain-v1 -->';
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);
    const PER_PAGE = 10;

    let currentSort = 'newest';
    let currentPage = 1;
    let hasNextPage = false;
    let searchTerm = '';
    let activeRequest;
    let credential;

    function isValidRepo({ owner, repo }) {
        return /^[a-z\d][a-z\d-]*$/i.test(owner) && /^[\w.-]+$/.test(repo) && repo !== '.' && repo !== '..';
    }

    function loadConfig() {
        try {
            const saved = localStorage.getItem('guestbook_config');
            const parsed = saved && JSON.parse(saved);
            if (parsed && typeof parsed === 'object') {
                const safeConfig = typeof parsed.owner === 'string' && typeof parsed.repo === 'string' && isValidRepo(parsed)
                    ? { owner: parsed.owner, repo: parsed.repo } : { ...DEFAULT_CONFIG };
                if (Object.prototype.hasOwnProperty.call(parsed, 'token')) saveConfig(safeConfig);
                return safeConfig;
            }
        } catch (_) {}
        return { ...DEFAULT_CONFIG };
    }

    function saveConfig(cfg) { localStorage.setItem('guestbook_config', JSON.stringify({ owner: cfg.owner, repo: cfg.repo })); }

    function getToken(cfg) {
        if (credential === undefined) {
            try { credential = JSON.parse(sessionStorage.getItem(TOKEN_SESSION_KEY)); }
            catch (_) { credential = null; }
        }
        const repoKey = `${cfg.owner}/${cfg.repo}`.toLowerCase();
        return credential?.repoKey === repoKey && typeof credential.token === 'string' ? credential.token : '';
    }

    function saveToken(cfg, token) {
        credential = token ? { repoKey: `${cfg.owner}/${cfg.repo}`.toLowerCase(), token } : null;
        try {
            if (credential) sessionStorage.setItem(TOKEN_SESSION_KEY, JSON.stringify(credential));
            else sessionStorage.removeItem(TOKEN_SESSION_KEY);
        } catch (_) {} // 若浏览器禁止会话存储，只保存在当前页面内存。
    }

    function githubHeaders(token = '') {
        const headers = {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
        };
        if (token) headers.Authorization = `Bearer ${token}`;
        return headers;
    }

    function timeAgo(dateStr) {
        const diff = Math.max(0, Date.now() - new Date(dateStr).getTime());
        const min = 60 * 1000, hr = 60 * min, day = 24 * hr;
        if (diff < min) return '刚刚';
        if (diff < hr) return `${Math.floor(diff / min)} 分钟前`;
        if (diff < day) return `${Math.floor(diff / hr)} 小时前`;
        if (diff < 30 * day) return `${Math.floor(diff / day)} 天前`;
        return new Date(dateStr).toLocaleDateString('zh-CN');
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function getAvatarEmoji(name) {
        const emojis = ['😀', '😎', '🤩', '🥳', '😺', '🤖', '👽', '🦊', '🐱', '🐼', '🦄', '🐸', '🐙', '🦋', '🌟', '🍀', '🎈', '🚀', '💡', '🎯'];
        let hash = 0;
        for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
        return emojis[Math.abs(hash) % emojis.length];
    }

    function issuesEndpoint(cfg) {
        return `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/issues`;
    }

    async function fetchIssues(cfg, page, order, term, signal) {
        const params = new URLSearchParams({ page, per_page: PER_PAGE, sort: 'created' });
        let endpoint = issuesEndpoint(cfg);
        if (term) {
            endpoint = 'https://api.github.com/search/issues';
            params.set('q', `"${term}" in:title,body repo:${cfg.owner}/${cfg.repo} is:issue is:open`);
            params.set('order', order);
        } else {
            params.set('state', 'open');
            params.set('direction', order);
        }
        const token = getToken(cfg);
        const url = `${endpoint}?${params}`;
        const read = (key) => fetch(url, { headers: githubHeaders(key), credentials: 'omit', redirect: 'error', signal });
        let res = await read(token);
        if (token && [401, 403, 404].includes(res.status)) res = await read();
        if (!res.ok) throw new Error(`GitHub API：${res.status} ${res.statusText}`);
        const data = await res.json();
        return {
            messages: (term ? data.items : data).filter((issue) => !issue.pull_request),
            hasMore: (res.headers.get('Link') || '').includes('rel="next"') && (!term || page * PER_PAGE < 1000),
            matches: data.total_count,
            incomplete: data.incomplete_results,
        };
    }

    async function createIssue(cfg, { username, email, message }) {
        const token = getToken(cfg);
        if (!token) throw new Error('请先在「GitHub 配置」中填写你自己的 Token。');
        const name = username.replace(/[\r\n\t]+/g, ' ').replace(/[<>@]/g, (char) => ({ '<': '＜', '>': '＞', '@': '＠' })[char]);
        const lines = [`📧 邮箱：${email || '未填写'}`, '💬 留言：', ...message.replace(/\r\n?/g, '\n').split('\n')];
        const body = `${PLAIN_ISSUE_MARKER}\n来自冬日祝福簿的留言。\n\n${lines.map((line) => `    ${line}`).join('\n')}`;
        const res = await fetch(issuesEndpoint(cfg), {
            method: 'POST',
            credentials: 'omit',
            redirect: 'error',
            headers: { ...githubHeaders(token), 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: `[留言] ${name}`, body }),
        }).catch(() => {
            throw new Error('无法连接 GitHub API，请确认网络和仓库地址后重试。');
        });
        if (res.status === 201) return;
        if (res.status === 401) throw new Error('GitHub Token 无效或已过期，请更新配置。');
        if (res.status === 429 || (res.status === 403 && res.headers.get('X-RateLimit-Remaining') === '0')) {
            throw new Error('已达到 GitHub API 请求上限，请稍后重试。');
        }
        if ([403, 404, 410].includes(res.status)) {
            throw new Error('无法在该仓库发布，请确认仓库已开启 Issues，且 Token 具有 Issues 读写权限。');
        }
        throw new Error(`GitHub 未能发布留言（HTTP ${res.status}）。`);
    }

    function issueData(issue) {
        const name = issue.title.replace(/^\[留言\]\s*/, '');
        if ((issue.body || '').startsWith(`${PLAIN_ISSUE_MARKER}\n`)) {
            const lines = issue.body.split('\n').slice(3).map((line) => line.startsWith('    ') ? line.slice(4) : line);
            const emailLine = lines.shift() || '';
            if (lines[0] === '💬 留言：') lines.shift();
            return { name, email: emailLine.replace(/^📧 邮箱：\s*/, '').trim(), message: lines.join('\n').trim() };
        }
        const emailMatch = issue.body && issue.body.match(/📧(?:\s*\*\*邮箱：\*\*|\s*)\s*(.+)/);
        const msgMatch = issue.body && issue.body.match(/💬(?:\s*\*\*留言：\*\*|\s*)\s*([\s\S]+?)(?:\n---|$)/);
        return { name, email: emailMatch ? emailMatch[1].trim() : '', message: msgMatch ? msgMatch[1].trim() : issue.body || '' };
    }

    function renderMessages(messages) {
        const list = $('#messagesList');
        if (messages.length === 0) {
            const emptyMessage = searchTerm ? '没有找到匹配的留言。' : hasNextPage || currentPage > 1 ? '这一页没有可显示的留言。' : '还没有留言，来做第一个留言的人吧！';
            list.innerHTML = `<div class="empty-state"><div class="empty-icon">${searchTerm ? '🔎' : '💭'}</div><p>${emptyMessage}</p></div>`;
        } else {
            list.innerHTML = messages.map((issue) => {
                const data = issueData(issue);
                return `<article class="message-card">
                    <div class="message-header"><div class="avatar">${getAvatarEmoji(data.name)}</div><div class="message-meta"><div class="message-author">${escapeHtml(data.name)}</div><div class="message-time">${timeAgo(issue.created_at)} · ${new Date(issue.created_at).toLocaleString('zh-CN')}</div></div></div>
                    <div class="message-body">${escapeHtml(data.message)}</div>
                    <div class="message-footer">${data.email && data.email !== '未填写' ? `<span>📧 ${escapeHtml(data.email)}</span>` : ''}<a href="${issue.html_url}" target="_blank" rel="noopener">🔗 在 GitHub 查看</a></div>
                </article>`;
            }).join('');
        }
    }

    function updatePagination(loading = false) {
        $('#pagination').hidden = !hasNextPage && currentPage === 1;
        $('#prevPage').disabled = loading || currentPage <= 1;
        $('#nextPage').disabled = loading || !hasNextPage;
        $('#pageInfo').textContent = `第 ${currentPage} 页`;
    }

    async function loadMessages(page = 1, returnToList = false) {
        activeRequest?.abort();
        const request = new AbortController();
        activeRequest = request;
        const cfg = loadConfig();
        if (!cfg.owner || !cfg.repo) {
            $('#messagesList').innerHTML = '<div class="error-state"><p>⚙️ 请先点击页脚「配置」按钮，填写 GitHub 仓库信息。</p></div>';
            $('#msgCount').textContent = '未配置';
            return;
        }
        const term = searchTerm;
        if (page === 1) {
            currentPage = 1;
            hasNextPage = false;
        }
        updatePagination(true);
        $('#messagesList').innerHTML = '<div class="loading">🔄 正在加载留言...</div>';
        $('#searchStatus').textContent = term ? '正在搜索 GitHub Issues…' : '';
        try {
            const { messages, hasMore, matches, incomplete } = await fetchIssues(cfg, page, currentSort === 'newest' ? 'desc' : 'asc', term, request.signal);
            if (request.signal.aborted) return;
            hasNextPage = hasMore;
            currentPage = page;
            if (term) {
                const note = incomplete ? '（GitHub 返回的结果可能不完整）' : matches > 1000 ? '（可翻阅前 1,000 条）' : '';
                $('#searchStatus').textContent = `找到 ${matches} 条与“${term}”相关的留言${note}`;
            }
            $('#msgCount').textContent = `第 ${currentPage} 页 · 本页 ${messages.length} 条留言`;
            renderMessages(messages);
            if (returnToList) $('#messagesHeading').focus();
        } catch (err) {
            if (request.signal.aborted) return;
            $('#searchStatus').textContent = '';
            $('#messagesList').innerHTML = `<div class="error-state"><p>⚠️ 加载失败：${escapeHtml(err.message)}</p><p class="error-help">请检查仓库配置是否正确，或稍后重试。</p><button class="page-btn retry-btn" type="button">重试</button></div>`;
            $('.retry-btn').addEventListener('click', () => loadMessages(page));
            $('#msgCount').textContent = '加载失败';
        } finally {
            if (!request.signal.aborted) updatePagination();
        }
    }

    function handleSearch(e) {
        e.preventDefault();
        searchTerm = $('#searchInput').value.replace(/["\\]/g, ' ').trim();
        loadMessages(1);
    }

    function clearSearch() {
        $('#searchInput').value = '';
        searchTerm = '';
        loadMessages(1);
    }

    async function handleSubmit(e) {
        e.preventDefault();
        const cfg = loadConfig();
        if (!getToken(cfg)) {
            openConfig();
            showStatus('configStatus', '发布留言前，请填写你自己的 GitHub Token。', 'info');
            return;
        }
        const username = $('#username').value.trim();
        const email = $('#email').value.trim();
        const message = $('#message').value.trim();
        if (!username || !message) { showStatus('formStatus', '昵称和留言内容不能为空！', 'error'); return; }
        const btn = $('#submitBtn'); btn.disabled = true; $('.btn-text').style.display = 'none'; $('.btn-loading').style.display = 'inline';
        try {
            await createIssue(cfg, { username, email, message });
            showStatus('formStatus', '🎉 留言发布成功！感谢你的留言～', 'success');
            $('#guestbookForm').reset(); $('#charCount').textContent = '0';
            clearSearch();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
            showStatus('formStatus', `❌ ${err.message}`, 'error');
        } finally {
            btn.disabled = false; $('.btn-text').style.display = 'inline'; $('.btn-loading').style.display = 'none';
        }
    }

    function showStatus(id, text, type) {
        const el = $(`#${id}`);
        clearTimeout(el.statusTimer);
        el.style.display = '';
        el.className = `form-status ${type}`;
        el.textContent = text;
        if (type === 'success') el.statusTimer = setTimeout(() => { el.style.display = 'none'; }, 4000);
    }

    function openConfig() {
        const cfg = loadConfig();
        const hasToken = Boolean(getToken(cfg));
        $('#cfgOwner').value = cfg.owner;
        $('#cfgRepo').value = cfg.repo;
        $('#cfgToken').value = '';
        $('#cfgToken').placeholder = hasToken ? '已配置，留空则保留' : '粘贴你自己的 Token';
        $('#clearToken').hidden = !hasToken;
        $('#configModal').style.display = 'flex';
        $('#cfgToken').focus();
    }
    function closeConfig() {
        $('#cfgToken').value = '';
        $('#configModal').style.display = 'none';
        $('#configStatus').style.display = 'none';
    }

    function initSnow() {
        const canvas = $('#snowCanvas');
        const button = $('#snowToggle');
        const ctx = canvas.getContext('2d');
        if (!ctx) { button.hidden = true; return; }
        let flakes = [];
        let running = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let rafId;
        let previousTime;

        // 预先绘制带描边的雪花，每帧只绘制贴图。
        const sprite = document.createElement('canvas');
        sprite.width = sprite.height = 64;
        const pen = sprite.getContext('2d');
        pen.translate(32, 32);
        pen.lineCap = 'round';
        pen.beginPath();
        for (let arm = 0; arm < 6; arm += 1) {
            pen.rotate(Math.PI / 3);
            pen.moveTo(0, 0);
            pen.lineTo(22, 0);
            pen.moveTo(19, 0);
            pen.lineTo(12, 6);
            pen.moveTo(19, 0);
            pen.lineTo(12, -6);
        }
        pen.lineWidth = 7;
        pen.strokeStyle = '#b34b82';
        pen.stroke();
        pen.lineWidth = 3.6;
        pen.strokeStyle = '#fffaff';
        pen.stroke();

        function resize() {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            flakes = Array.from({ length: Math.min(58, Math.floor(canvas.width / 15)) }, () => ({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                size: Math.random() * 9 + 11,
                speed: Math.random() * 35 + 22,
                drift: Math.random() * 19 - 9.5,
                angle: Math.random() * Math.PI,
            }));
        }

        function draw(now) {
            if (!running) return;
            const elapsed = previousTime === undefined ? 0 : Math.min((now - previousTime) / 1000, .05);
            previousTime = now;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            flakes.forEach((f) => {
                f.y += f.speed * elapsed;
                f.x += f.drift * elapsed;
                f.angle += .24 * elapsed;
                if (f.y > canvas.height + f.size) { f.y = -f.size; f.x = Math.random() * canvas.width; }
                if (f.x < -f.size) f.x = canvas.width + f.size;
                if (f.x > canvas.width + f.size) f.x = -f.size;
                ctx.save();
                ctx.translate(f.x, f.y);
                ctx.rotate(f.angle);
                ctx.drawImage(sprite, -f.size / 2, -f.size / 2, f.size, f.size);
                ctx.restore();
            });
            rafId = requestAnimationFrame(draw);
        }

        function updateSnow() {
            button.classList.toggle('active', running);
            button.setAttribute('aria-pressed', String(running));
            button.textContent = running ? '❄ 暂停飘雪' : '❄ 开启飘雪';
            if (running) {
                previousTime = undefined;
                rafId = requestAnimationFrame(draw);
            } else {
                cancelAnimationFrame(rafId);
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
        }
        resize();
        updateSnow();
        const toggle = () => { running = !running; updateSnow(); };
        window.addEventListener('resize', resize);
        button.addEventListener('click', toggle);
        return () => {
            running = false;
            updateSnow();
            canvas.hidden = true;
            button.hidden = true;
            window.removeEventListener('resize', resize);
            button.removeEventListener('click', toggle);
        };
    }

    function init() {
        $('#message').addEventListener('input', () => { $('#charCount').textContent = $('#message').value.length; });
        $('#guestbookForm').addEventListener('submit', handleSubmit);
        $('#guestbookForm').addEventListener('reset', () => { $('#charCount').textContent = '0'; });
        $$('.sort-btn').forEach((btn) => btn.addEventListener('click', () => {
            if (currentSort === btn.dataset.sort) return;
            $$('.sort-btn').forEach((b) => {
                b.classList.toggle('active', b === btn);
                b.setAttribute('aria-pressed', String(b === btn));
            });
            currentSort = btn.dataset.sort;
            loadMessages(1);
        }));
        $('#prevPage').addEventListener('click', () => { if (currentPage > 1) loadMessages(currentPage - 1, true); });
        $('#nextPage').addEventListener('click', () => { if (hasNextPage) loadMessages(currentPage + 1, true); });
        $('#searchForm').addEventListener('submit', handleSearch);
        $('#clearSearch').addEventListener('click', clearSearch);
        $$('.config-link').forEach((link) => link.addEventListener('click', (e) => { e.preventDefault(); openConfig(); }));
        $('#modalClose').addEventListener('click', closeConfig);
        $('#configModal').addEventListener('click', (e) => { if (e.target === $('#configModal')) closeConfig(); });
        $('#clearToken').addEventListener('click', () => {
            saveToken(loadConfig(), '');
            $('#cfgToken').value = '';
            $('#cfgToken').placeholder = '粘贴你自己的 Token';
            $('#clearToken').hidden = true;
            showStatus('configStatus', '当前标签页的 Token 已清除。', 'success');
            loadMessages(1);
        });
        $('#configForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const cfg = { owner: $('#cfgOwner').value.trim(), repo: $('#cfgRepo').value.trim() };
            const token = $('#cfgToken').value.trim();
            if (!isValidRepo(cfg)) {
                showStatus('configStatus', '请输入有效的 GitHub 用户名和仓库名。', 'error');
                return;
            }
            if (token && !/^[A-Za-z0-9_]+$/.test(token)) {
                showStatus('configStatus', '请粘贴完整的 Token，不要带空格或 Bearer 前缀。', 'error');
                return;
            }
            try { saveConfig(cfg); }
            catch (_) {
                showStatus('configStatus', '浏览器禁止保存站点配置。', 'error');
                return;
            }
            saveToken(cfg, token || getToken(cfg));
            closeConfig();
            clearSearch();
        });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeConfig(); });
        const phase = window.startNewYearCelebration({
            startSnow: initSnow,
            onFinale: () => { activeRequest?.abort(); closeConfig(); },
        });
        if (phase !== 'finale') loadMessages(1);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
}());
