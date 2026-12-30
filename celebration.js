/* New Year's Eve: clock, fireworks, and the guestbook's pixel-block finale. */
(function () {
    'use strict';

    // 修改这一行即可更换活动日期；保留时区偏移，让所有访客在同一时刻跨年。
    const COUNTDOWN_TARGET = '2027-01-01T00:00:00+08:00';
    const FAREWELL_DURATION = 10 * 60_000;
    const eventStart = Date.parse(COUNTDOWN_TARGET);
    const preview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
        && new URLSearchParams(location.search).get('preview') === 'new-year';
    // 此脚本在 head 中运行；截止后先隐藏旧画面，避免刷新时闪现留言板。
    if (!preview && Date.now() >= eventStart + FAREWELL_DURATION) {
        document.documentElement.classList.add('past-finale');
    }
    const $ = (selector) => document.querySelector(selector);
    const random = (min, max) => min + Math.random() * (max - min);
    const pad = (n) => String(n).padStart(2, '0');

    function sizeCanvas(canvas, ctx) {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        const scale = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        return { width, height };
    }

    function startFireworks(motion) {
        const canvas = $('#fireworksCanvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.hidden = false;
        let { width, height } = sizeCanvas(canvas, ctx);
        let rockets = [], sparks = [];
        let raf = 0, previous, untilLaunch = 0;
        const palette = ['#ffc779', '#ff91bd', '#c7a7ff', '#87eadd', '#fff3c9'];
        const color = () => palette[Math.floor(Math.random() * palette.length)];

        function burst(x, y, tint) {
            const ring = Math.random() < .45;
            const count = Math.min(width < 600 ? 43 : 67, 450 - sparks.length);
            for (let i = 0; i < count; i++) {
                const angle = i * 2 * Math.PI / count + random(-.05, .05);
                const speed = random(ring ? 105 : 35, ring ? 138 : 175) * Math.min(1.3, width / 500 + .3);
                const life = random(.8, 2.1);
                sparks.push({
                    x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                    life, total: life, tint: i % 7 === 0 ? '#fff3dc' : tint, size: random(.8, 2),
                });
            }
        }

        function launch(x, quick = false) {
            const endX = width * x;
            rockets.push({
                x: endX + random(-width * .065, width * .065), endX,
                y: height + 8, endY: random(.12, .69) * height, age: 0,
                duration: quick ? .43 : random(.55, .95), tint: color(),
            });
        }

        function staticSky() {
            ctx.clearRect(0, 0, width, height);
            for (const [x, y, tint] of [[.22, .24, 0], [.78, .30, 1], [.70, .70, 2], [.18, .72, 3]]) {
                const radius = Math.min(width, height) * .13;
                for (let i = 0; i < 25; i++) {
                    const angle = i * 2 * Math.PI / 25;
                    const dx = Math.cos(angle) * radius * (i % 2 ? .72 : 1);
                    const dy = Math.sin(angle) * radius * (i % 2 ? .72 : 1);
                    ctx.strokeStyle = palette[tint];
                    ctx.globalAlpha = i % 2 ? .34 : .64;
                    ctx.beginPath();
                    ctx.moveTo(width * x + dx * .45, height * y + dy * .45);
                    ctx.lineTo(width * x + dx, height * y + dy);
                    ctx.stroke();
                }
            }
            ctx.globalAlpha = 1;
        }

        function draw(now) {
            const dt = previous === undefined ? 0 : Math.min((now - previous) / 1000, .045);
            previous = now;
            untilLaunch -= dt;
            if (untilLaunch <= 0) {
                const x = random(.13, .87);
                launch(x);
                if (Math.random() < .42) launch(1 - x + random(-.06, .06));
                untilLaunch = random(.52, .88);
            }
            ctx.clearRect(0, 0, width, height);
            ctx.lineCap = 'round';
            for (const rocket of rockets) {
                rocket.age += dt;
                const t = Math.min(1, rocket.age / rocket.duration);
                const ease = 1 - (1 - t) ** 1.5;
                const x = rocket.x + (rocket.endX - rocket.x) * t;
                const y = rocket.y + (rocket.endY - rocket.y) * ease;
                if (t === 1) { burst(x, y, rocket.tint); continue; }
                const tail = Math.min(42, 13 + (1 - t) * 32);
                const trail = ctx.createLinearGradient(x, y, x, y + tail);
                trail.addColorStop(0, rocket.tint);
                trail.addColorStop(1, '#fff0');
                ctx.strokeStyle = trail;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x - (rocket.endX - rocket.x) * .12, y + tail);
                ctx.stroke();
            }
            rockets = rockets.filter((r) => r.age < r.duration);
            for (const s of sparks) {
                s.life -= dt;
                if (s.life <= 0) continue;
                s.vx *= .986 ** (dt * 60);
                s.vy = s.vy * .986 ** (dt * 60) + 44 * dt;
                s.x += s.vx * dt;
                s.y += s.vy * dt;
                ctx.globalAlpha = Math.min(1, s.life / s.total * 1.45);
                ctx.strokeStyle = s.tint;
                ctx.lineWidth = s.size;
                ctx.beginPath();
                ctx.moveTo(s.x, s.y);
                ctx.lineTo(s.x - s.vx * .065 + .2, s.y - s.vy * .065 + .2);
                ctx.stroke();
                ctx.fillStyle = '#fff5e7';
                ctx.fillRect(s.x, s.y, s.size, s.size);
            }
            ctx.globalAlpha = 1;
            sparks = sparks.filter((s) => s.life > 0);
            raf = requestAnimationFrame(draw);
        }

        function reset() {
            cancelAnimationFrame(raf);
            ({ width, height } = sizeCanvas(canvas, ctx));
            previous = undefined;
            rockets = [];
            sparks = [];
            if (motion.matches || document.hidden) {
                staticSky();
            } else {
                launch(.23, true);
                launch(.76, true);
                untilLaunch = .65;
                raf = requestAnimationFrame(draw);
            }
        }
        motion.addEventListener('change', reset);
        document.addEventListener('visibilitychange', reset);
        window.addEventListener('resize', reset);
        reset();
    }

    function shatter(elements, motion, done) {
        const canvas = $('#shatterCanvas');
        const ctx = canvas.getContext('2d');
        if (!ctx || motion.matches || document.hidden) { done(); return; }
        canvas.hidden = false;
        const { width, height } = sizeCanvas(canvas, ctx);
        const cell = Math.max(14, Math.ceil(Math.sqrt(width * height / 1250)));
        const fragments = [];
        const CanClip = CSS.supports('clip-path', 'path("M 0 0 H 1 V 1 H 0 Z")');
        const sets = elements.map((element, index) => {
            const bounds = element.getBoundingClientRect();
            const colors = index ? ['#fdd6e6', '#f8a7c8', '#fff6e0'] : ['#fff3f8', '#e6a8c7', '#b57baf', '#f9cadd'];
            const left = Math.max(0, bounds.left), top = Math.max(0, bounds.top);
            const right = Math.min(width, bounds.right), bottom = Math.min(height, bounds.bottom);
            const rows = [];
            for (let y = top; y < bottom; y += cell) {
                const row = [];
                for (let x = left; x < right; x += cell) {
                    const w = Math.min(cell, right - x), h = Math.min(cell, bottom - y);
                    const delay = (1 - y / height) * .55 + x / width * .45 + random(0, .38);
                    row.push({ x, y, w, h, delay, gone: false });
                    if (Math.random() < (index ? .8 : .54)) {
                        fragments.push({
                            x: x + w / 2, y: y + h / 2, delay,
                            vx: random(-125, 125), vy: random(-155, 15), spin: random(-6, 6),
                            size: random(.23, .9) * Math.min(w, h), life: random(.55, 1.3),
                            tint: colors[Math.floor(random(0, colors.length))],
                        });
                    }
                }
                rows.push(row);
            }
            return { element, bounds, rows, ready: false };
        });

        function clip(set, elapsed) {
            const { element, bounds, rows } = set;
            let changed = !set.ready;
            for (const row of rows) {
                for (const tile of row) {
                    if (!tile.gone && elapsed >= tile.delay) { tile.gone = true; changed = true; }
                }
            }
            if (!changed) return;
            set.ready = true;
            const path = [];
            for (const row of rows) {
                let start;
                function segment(last) {
                    path.push(`M ${start.x - bounds.left} ${start.y - bounds.top} H ${last.x + last.w - bounds.left} v ${start.h} H ${start.x - bounds.left} Z`);
                    start = undefined;
                }
                row.forEach((tile, index) => {
                    if (!tile.gone) {
                        start ??= tile;
                        if (index === row.length - 1) segment(tile);
                    } else if (start) {
                        segment(row[index - 1]);
                    }
                });
            }
            element.style.clipPath = path.length ? `path("${path.join(' ')}")` : 'inset(50%)';
        }

        let raf, ended = false;
        const start = performance.now();
        function finish() {
            if (ended) return;
            ended = true;
            cancelAnimationFrame(raf);
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', checkMotion);
            motion.removeEventListener('change', checkMotion);
            window.removeEventListener('resize', finish);
            canvas.hidden = true;
            done();
            for (const { element } of sets) { element.style.clipPath = ''; element.style.opacity = ''; }
        }
        function checkMotion() { if (document.hidden || motion.matches) finish(); }
        function draw(now) {
            const elapsed = (now - start) / 1000;
            if (elapsed >= 2.7) { finish(); return; }
            ctx.clearRect(0, 0, width, height);
            for (const set of sets) {
                if (CanClip) clip(set, elapsed);
                else set.element.style.opacity = Math.max(0, 1 - elapsed / 1.3);
            }
            for (const f of fragments) {
                const t = elapsed - f.delay;
                if (t < 0 || t >= f.life) continue;
                const size = f.size * (1 - t / f.life * .8);
                ctx.save();
                ctx.translate(f.x + f.vx * t, f.y + f.vy * t + 132 * t * t);
                ctx.rotate(f.spin * t);
                ctx.globalAlpha = 1 - (t / f.life) ** 1.25;
                ctx.fillStyle = f.tint;
                ctx.fillRect(-size / 2, -size / 2, size, size);
                ctx.fillStyle = '#fff7';
                ctx.fillRect(-size / 2, -size / 2, size, size * .2);
                ctx.fillStyle = '#47203f41';
                ctx.fillRect(size * .26, -size / 2, size * .24, size);
                ctx.restore();
            }
            raf = requestAnimationFrame(draw);
        }
        const timer = setTimeout(finish, 2800);
        document.addEventListener('visibilitychange', checkMotion);
        motion.addEventListener('change', checkMotion);
        window.addEventListener('resize', finish, { once: true });
        raf = requestAnimationFrame(draw);
    }

    window.startNewYearCelebration = function ({ startSnow, onFinale }) {
        const start = preview ? Date.now() + 5000 : eventStart;
        const duration = preview ? 12_000 : FAREWELL_DURATION;
        const deadline = start + duration;
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const card = $('.countdown-card'), guestbook = $('.container');
        const notice = $('#departureNotice'), timer = $('#departureTimer');
        const finale = $('#newYearFinale'), backdrop = $('.festive-backdrop');
        const fields = ['Days', 'Hours', 'Minutes', 'Seconds'].map((unit) => $(`#countdown${unit}`));
        let phase = 'waiting';
        let clock, stopSnow;

        const date = new Date(eventStart);
        const timeZone = 'Asia/Shanghai';
        card.dataset.year = date.toLocaleDateString('zh-CN', { year: 'numeric', timeZone }).replace('年', '');
        $('#countdownTarget').textContent = preview ? '跨年效果预览' : date.toLocaleString('zh-CN', {
            timeZone, year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        });
        $('#countdownNote').textContent = preview ? '预览模式：5 秒后放烟花，再过 12 秒清空画面' : '北京时间 · 倒计时归零，停雪放烟花';

        function startCelebrating() {
            phase = 'farewell';
            stopSnow?.();
            $('#snowCanvas').hidden = true;
            $('#snowToggle').hidden = true;
            document.body.classList.add('celebration-sky');
            $('#countdownNote').textContent = '烟花正在绽放';
            fields.forEach((field) => { field.textContent = '00'; });
            startFireworks(motion);
        }

        function showFinale(animate) {
            phase = 'finale';
            clearTimeout(clock);
            document.removeEventListener('visibilitychange', tick);
            onFinale?.();
            document.documentElement.classList.add('celebration-locked');
            document.body.classList.add('goodbye-guestbook');
            timer.textContent = '00:00';
            guestbook.inert = true;
            notice.inert = true;
            function reveal() {
                guestbook.hidden = notice.hidden = backdrop.hidden = true;
                finale.hidden = false;
                finale.querySelector('h1').focus({ preventScroll: true });
            }
            if (animate) shatter([guestbook, notice], motion, reveal);
            else reveal();
        }

        function tick() {
            clearTimeout(clock);
            const now = Date.now();
            if (now >= deadline) {
                const wasWatching = phase === 'farewell';
                if (phase === 'waiting') startCelebrating();
                showFinale(wasWatching);
                return;
            }
            if (now >= start || phase === 'farewell') {
                if (phase === 'waiting') startCelebrating();
                const seconds = Math.min(duration / 1000, Math.ceil((deadline - now) / 1000));
                const label = `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
                if (timer.textContent !== label) timer.textContent = label;
                notice.hidden = false;
                clock = setTimeout(tick, Math.max(1, (deadline - now) % 1000 || 1000));
            } else {
                const remaining = start - now;
                const seconds = Math.ceil(remaining / 1000);
                [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
                    .forEach((value, index) => { fields[index].textContent = pad(value); });
                clock = setTimeout(tick, Math.max(1, remaining % 1000 || 1000));
            }
        }

        document.addEventListener('visibilitychange', tick);
        tick();
        if (phase === 'waiting') stopSnow = startSnow?.();
        return phase;
    };
}());
