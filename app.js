/* Guestbook: GitHub Issues backed guestbook with New Year interactions. */
(function () {
    'use strict';

    const DEFAULT_CONFIG = { owner: 'toykingv', repo: 'guestbook', token: '' };
    // 留空：自动倒数到下一个元旦。自定义示例：'2027-02-06T00:00:00'（访客本地时间）。
    const CUSTOM_COUNTDOWN_TARGET = '';
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);
    const PER_PAGE = 10;

    let currentSort = 'newest';
    let currentPage = 1;
    let hasNextPage = false;
    let searchTerm = '';
    let activeRequest;

    function loadConfig() {
        try {
            const saved = localStorage.getItem('guestbook_config');
            if (saved) return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
        } catch (_) {}
        return { ...DEFAULT_CONFIG };
    }

    function saveConfig(cfg) { localStorage.setItem('guestbook_config', JSON.stringify(cfg)); }

    function getAuthHeaders(cfg) {
        const headers = { 'Content-Type': 'application/json' };
        if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;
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
        const res = await fetch(`${endpoint}?${params}`, { headers: getAuthHeaders(cfg), signal });
        if (!res.ok) throw new Error(`GitHub API：${res.status} ${res.statusText}`);
        const data = await res.json();
        return {
            messages: (term ? data.items : data).filter((issue) => !issue.pull_request),
            hasMore: (res.headers.get('Link') || '').includes('rel="next"') && (!term || page * PER_PAGE < 1000),
            matches: data.total_count,
            incomplete: data.incomplete_results,
        };
    }

    async function createIssue(cfg, title, body) {
        const url = issuesEndpoint(cfg);
        const res = await fetch(url, { method: 'POST', headers: getAuthHeaders(cfg), body: JSON.stringify({ title, body }) });
        if (!res.ok) throw new Error(`发布失败: ${res.status} ${res.statusText}`);
        return res.json();
    }

    function issueData(issue) {
        const name = issue.title.replace(/^\[留言\]\s*/, '');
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
        if (!cfg.owner || !cfg.repo) { showStatus('formStatus', '请先配置 GitHub 仓库信息 ⚙️', 'error'); return; }
        const username = $('#username').value.trim();
        const email = $('#email').value.trim();
        const message = $('#message').value.trim();
        if (!username || !message) { showStatus('formStatus', '昵称和留言内容不能为空！', 'error'); return; }
        const btn = $('#submitBtn'); btn.disabled = true; $('.btn-text').style.display = 'none'; $('.btn-loading').style.display = 'inline';
        try {
            await createIssue(cfg, `[留言] ${username}`, `👤 **昵称：** ${username}\n📧 **邮箱：** ${email || '未填写'}\n\n---\n\n💬 **留言：**\n${message}`);
            showStatus('formStatus', '🎉 留言发布成功！感谢你的留言～', 'success');
            $('#guestbookForm').reset(); $('#charCount').textContent = '0';
            clearSearch();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
            let msg = err.message;
            if (msg.includes('404')) msg = '仓库不存在或无权限访问，请检查配置';
            if (msg.includes('403')) msg = 'API 速率限制或权限不足，建议配置 Token';
            showStatus('formStatus', `❌ ${msg}`, 'error');
        } finally { btn.disabled = false; $('.btn-text').style.display = 'inline'; $('.btn-loading').style.display = 'none'; }
    }

    function showStatus(id, text, type) {
        const el = $(`#${id}`);
        clearTimeout(el.statusTimer);
        el.style.display = '';
        el.className = `form-status ${type}`;
        el.textContent = text;
        if (type === 'success') el.statusTimer = setTimeout(() => { el.style.display = 'none'; }, 4000);
    }

    function openConfig() { const cfg = loadConfig(); $('#cfgOwner').value = cfg.owner; $('#cfgRepo').value = cfg.repo; $('#cfgToken').value = cfg.token; $('#configModal').style.display = 'flex'; }
    function closeConfig() { $('#configModal').style.display = 'none'; $('#configStatus').style.display = 'none'; }

    function getCountdownTarget(now) {
        if (CUSTOM_COUNTDOWN_TARGET) {
            const customTarget = new Date(CUSTOM_COUNTDOWN_TARGET);
            if (customTarget > now) return { date: customTarget, custom: true };
            console.warn('CUSTOM_COUNTDOWN_TARGET 无效或已过期，已改为倒数到下一个元旦。');
        }
        return { date: new Date(now.getFullYear() + 1, 0, 1), custom: false };
    }
    function startCountdown() {
        let target;
        const fields = ['Days', 'Hours', 'Minutes', 'Seconds'].map((unit) => $(`#countdown${unit}`));
        function tick() {
            const now = new Date();
            if (!target || now >= target.date) {
                target = getCountdownTarget(now);
                const year = target.date.getFullYear();
                $('#countdownTarget').textContent = target.custom
                    ? target.date.toLocaleString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                    : `${year}年1月1日`;
                $('.countdown-card').dataset.year = String(year);
                $('#countdownNote').textContent = target.custom
                    ? '当前使用自定义目标日期，到期后恢复元旦倒计时'
                    : '按本地时间计算，跨年后自动切换到下一年的 1 月 1 日';
            }
            const seconds = Math.ceil((target.date - now) / 1000);
            [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
                .forEach((value, i) => { fields[i].textContent = String(value).padStart(2, '0'); });
        }
        tick(); setInterval(tick, 1000);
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
            flakes = Array.from({ length: Math.min(88, Math.floor(canvas.width / 11)) }, () => ({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                size: Math.random() * 13 + 13,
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
        window.addEventListener('resize', resize);
        button.addEventListener('click', () => { running = !running; updateSnow(); });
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
        $('#configLink').addEventListener('click', (e) => { e.preventDefault(); openConfig(); }); $('#modalClose').addEventListener('click', closeConfig); $('#configModal').addEventListener('click', (e) => { if (e.target === $('#configModal')) closeConfig(); });
        $('#saveConfig').addEventListener('click', () => {
            const cfg = { owner: $('#cfgOwner').value.trim(), repo: $('#cfgRepo').value.trim(), token: $('#cfgToken').value.trim() };
            if (!/^[\w-]+$/.test(cfg.owner) || !/^[\w.-]+$/.test(cfg.repo)) {
                showStatus('configStatus', '请输入有效的 GitHub 用户名和仓库名。', 'error');
                return;
            }
            saveConfig(cfg);
            closeConfig();
            clearSearch();
        });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeConfig(); });
        startCountdown(); initSnow(); loadMessages(1);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
}());
