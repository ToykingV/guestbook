/**
 * Guestbook publishing API for Cloudflare Workers.
 * Secrets: GITHUB_TOKEN, optional TURNSTILE_SECRET
 * Variables: GITHUB_OWNER, GITHUB_REPO, ALLOWED_ORIGINS
 */

const MAX_BODY_BYTES = 8192;
const PLAIN_ISSUE_MARKER = '<!-- guestbook:plain-v1 -->';

function response(body, status, origin) {
    const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
    };
    if (origin) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers.Vary = 'Origin';
    }
    return new Response(JSON.stringify(body), { status, headers });
}

function allowedOrigin(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((item) => item.trim().replace(/\/$/, ''))
        .filter(Boolean);
    return allowed.includes(origin.replace(/\/$/, '')) ? origin : '';
}

function corsPreflight(origin) {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '86400',
            Vary: 'Origin',
        },
    });
}

function cleanText(value) {
    return typeof value === 'string'
        ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
        : '';
}

async function readJson(request) {
    if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) {
        return { status: 413 };
    }
    if (!request.body) return { status: 400 };
    const reader = request.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let text = '';
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > MAX_BODY_BYTES) {
                await reader.cancel();
                return { status: 413 };
            }
            text += decoder.decode(value, { stream: true });
        }
        const data = JSON.parse(text + decoder.decode());
        return data && typeof data === 'object' && !Array.isArray(data) ? { data } : { status: 400 };
    } catch {
        return { status: 400 };
    } finally {
        reader.releaseLock();
    }
}

async function verifyTurnstile(secret, token, ip, hostname) {
    const form = new FormData();
    form.set('secret', secret);
    form.set('response', token);
    if (ip) form.set('remoteip', ip);
    const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: form,
    });
    if (!result.ok) return false;
    const data = await result.json();
    return data.success === true && data.action === 'guestbook_submit' && data.hostname === hostname;
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const origin = allowedOrigin(request, env);

        if (url.pathname !== '/api/messages') return response({ error: 'Not found' }, 404, origin);
        if (!origin) return response({ error: '不允许的访问来源。' }, 403, '');
        if (request.method === 'OPTIONS') return corsPreflight(origin);
        if (request.method !== 'POST') return response({ error: 'Method not allowed' }, 405, origin);

        if (!env.GITHUB_TOKEN || !env.GITHUB_OWNER || !env.GITHUB_REPO || !env.GUESTBOOK_RATE_LIMITER) {
            return response({ error: '发布服务尚未完成配置。' }, 503, origin);
        }

        const ip = request.headers.get('CF-Connecting-IP');
        if (!ip) return response({ error: '无法确认请求来源。' }, 403, origin);
        try {
            if (!(await env.GUESTBOOK_RATE_LIMITER.limit({ key: ip })).success) {
                return response({ error: '留言太频繁，请稍后再试。' }, 429, origin);
            }
        } catch {
            return response({ error: '发布服务暂时不可用，请稍后再试。' }, 503, origin);
        }

        if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
            return response({ error: '请求格式无效。' }, 415, origin);
        }
        const { data: payload, status } = await readJson(request);
        if (status) return response({ error: status === 413 ? '请求内容过大。' : '请求格式无效。' }, status, origin);

        const username = cleanText(payload.username).replace(/[\r\n\t]+/g, ' ');
        const email = cleanText(payload.email);
        const message = cleanText(payload.message).replace(/\r\n?/g, '\n');
        const website = cleanText(payload.website);
        const turnstileToken = cleanText(payload.turnstileToken);

        // 蜜罐字段被填写时伪装成成功，避免给机器人反馈。
        if (website) return response({ ok: true }, 200, origin);
        if (!username || username.length > 20) return response({ error: '昵称需要为 1–20 个字符。' }, 400, origin);
        if (!message || message.length > 500) return response({ error: '留言需要为 1–500 个字符。' }, 400, origin);
        if (email.length > 50 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
            return response({ error: '邮箱格式不正确。' }, 400, origin);
        }

        if (env.TURNSTILE_SECRET) {
            if (!turnstileToken || turnstileToken.length > 2048) {
                return response({ error: '请先完成人机验证。' }, 400, origin);
            }
            try {
                if (!(await verifyTurnstile(env.TURNSTILE_SECRET, turnstileToken, ip, new URL(origin).hostname))) {
                    return response({ error: '人机验证失败，请重试。' }, 400, origin);
                }
            } catch {
                return response({ error: '人机验证服务暂时不可用，请稍后再试。' }, 503, origin);
            }
        }

        // 将访客内容放进 Markdown 代码块，避免代发 Issue 渲染 @ 提及、图片等。
        const safeTitleName = username.replace(/@/g, '＠').replace(/</g, '＜').replace(/>/g, '＞');
        const plain = [`📧 邮箱：${email || '未填写'}`, '💬 留言：', ...message.split('\n')];
        const issueBody = `${PLAIN_ISSUE_MARKER}\n由冬日祝福簿代发的访客留言。\n\n${plain.map((line) => `    ${line}`).join('\n')}`;
        try {
            const githubResponse = await fetch(
                `https://api.github.com/repos/${encodeURIComponent(env.GITHUB_OWNER)}/${encodeURIComponent(env.GITHUB_REPO)}/issues`,
                {
                    method: 'POST',
                    redirect: 'error',
                    headers: {
                        Accept: 'application/vnd.github+json',
                        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
                        'Content-Type': 'application/json',
                        'User-Agent': 'guestbook-cloudflare-worker',
                        'X-GitHub-Api-Version': '2022-11-28',
                    },
                    body: JSON.stringify({ title: `[留言] ${safeTitleName}`, body: issueBody }),
                },
            );

            if (githubResponse.status === 201) return response({ ok: true }, 201, origin);
            console.error('GitHub issue creation failed', githubResponse.status);
        } catch {
            console.error('GitHub issue request failed');
        }
        return response({ error: '暂时无法保存留言，请稍后再试。' }, 502, origin);
    },
};
