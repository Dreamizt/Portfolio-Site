/* ==========================================================================
   DREAMIST — Portfolio interactions
   - cinematic loader
   - smoothed, scroll-driven scenes (CSS reads --p / --e)
   - letter / line / word reveals
   - eased anchor scrolling, theme toggle, full-screen menu
   No dependencies.
   ========================================================================== */

(() => {
    'use strict';

    const doc = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    /* ---------------------------------------------------------------------
       Theme (the moon button was a dead link before)
       --------------------------------------------------------------------- */
    const themeBtn = $('.theme-btn');
    const themeMeta = $('meta[name="theme-color"]');

    function applyTheme(theme) {
        if (theme === 'light') doc.setAttribute('data-theme', 'light');
        else doc.removeAttribute('data-theme');
        const light = theme === 'light';
        themeBtn.setAttribute('aria-pressed', String(light));
        themeBtn.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
        if (themeMeta) themeMeta.setAttribute('content', light ? '#f2efe8' : '#0F0F0F');
    }

    let savedTheme = null;
    try { savedTheme = localStorage.getItem('theme'); } catch (e) { /* storage blocked */ }
    applyTheme(savedTheme === 'light' ? 'light' : 'dark');

    themeBtn.addEventListener('click', () => {
        const next = doc.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        applyTheme(next);
        try { localStorage.setItem('theme', next); } catch (e) { /* ignore */ }
    });

    /* ---------------------------------------------------------------------
       Text splitting
       --------------------------------------------------------------------- */
    $$('[data-split]').forEach((el) => {
        const text = el.textContent.trim();
        el.setAttribute('aria-label', text);
        el.textContent = '';
        Array.from(text).forEach((ch, i) => {
            const mask = document.createElement('span');
            mask.className = 'char-mask';
            mask.setAttribute('aria-hidden', 'true');
            const c = document.createElement('span');
            c.className = 'char';
            c.style.setProperty('--i', i);
            c.textContent = ch === ' ' ? '\u00a0' : ch;
            mask.appendChild(c);
            el.appendChild(mask);
        });
    });

    const scrubWords = [];
    $$('[data-scrub]').forEach((el) => {
        const words = el.textContent.trim().split(/\s+/);
        el.setAttribute('aria-label', words.join(' '));
        el.textContent = '';
        words.forEach((word) => {
            const w = document.createElement('span');
            w.className = 'w';
            w.setAttribute('aria-hidden', 'true');
            w.textContent = word;
            el.appendChild(w);
            el.appendChild(document.createTextNode(' '));
            scrubWords.push(w);
        });
    });
    let litCount = 0;

    /* Twinkling stars in the hero sky */
    const starsHost = $('#stars');
    if (starsHost) {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < 90; i++) {
            const s = document.createElement('i');
            const size = Math.random() < 0.85 ? 1 + Math.random() * 1.2 : 2.2 + Math.random() * 1.2;
            s.style.cssText =
                `left:${(Math.random() * 100).toFixed(2)}%;top:${(Math.random() * 78).toFixed(2)}%;` +
                `width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;` +
                `--t:${(3 + Math.random() * 5).toFixed(1)}s;--dl:${(-Math.random() * 6).toFixed(1)}s;` +
                `--o:${(0.4 + Math.random() * 0.6).toFixed(2)}`;
            frag.appendChild(s);
        }
        starsHost.appendChild(frag);
    }

    const yearEl = $('#year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    /* ---------------------------------------------------------------------
       Scroll engine
       The real scroll position is eased toward every frame ("current"), and
       each scene exposes its progress to CSS:
         --p  0→1 while the scene crosses / is pinned in the viewport
         --e  0→1 while the scene's top travels from the bottom edge to the top
       --------------------------------------------------------------------- */
    const scenes = $$('[data-scene]').map((el) => ({ el, top: 0, h: 0, p: -1, e: -1 }));
    const progressBar = $('.progress i');
    const header = $('.site-header');
    const aboutScene = scenes.find((s) => s.el.id === 'about');

    let vh = window.innerHeight;
    let docH = doc.scrollHeight;
    let target = window.scrollY;
    let current = target;
    let running = false;
    let lastY = target;

    function measure() {
        vh = window.innerHeight;
        docH = doc.scrollHeight;
        scenes.forEach((s) => {
            const r = s.el.getBoundingClientRect();
            s.top = r.top + window.scrollY;
            s.h = r.height;
        });
        update(current, true);
    }

    function update(y, force) {
        scenes.forEach((s) => {
            const rel = s.top - y;
            if (!force && (rel > vh * 1.2 || rel + s.h < -vh * 0.2)) return; // off-screen

            const travel = s.h > vh * 1.05 ? s.h - vh : vh;
            const p = clamp(-rel / travel);
            const e = clamp((vh - rel) / vh);

            if (Math.abs(p - s.p) > 0.0004) { s.el.style.setProperty('--p', p.toFixed(4)); s.p = p; }
            if (Math.abs(e - s.e) > 0.0004) { s.el.style.setProperty('--e', e.toFixed(4)); s.e = e; }

            if (s === aboutScene && scrubWords.length) {
                const t = clamp((s.p - 0.14) / 0.58);
                const n = Math.round(t * scrubWords.length);
                if (n !== litCount) {
                    scrubWords.forEach((w, i) => w.classList.toggle('on', i < n));
                    litCount = n;
                }
            }
        });

        if (progressBar) {
            const max = Math.max(1, docH - vh);
            progressBar.style.transform = `scaleX(${clamp(y / max).toFixed(4)})`;
        }
    }

    function tick() {
        target = window.scrollY;
        current = reduceMotion ? target : lerp(current, target, 0.09);
        if (Math.abs(target - current) < 0.1) current = target;
        update(current);

        if (current !== target) requestAnimationFrame(tick);
        else running = false;
    }

    function kick() {
        if (!running) {
            running = true;
            requestAnimationFrame(tick);
        }
    }

    window.addEventListener('scroll', () => {
        kick();

        // hide the header on the way down, bring it back on the way up
        const y = window.scrollY;
        const goingDown = y > lastY;
        if (Math.abs(y - lastY) > 6) {
            header.classList.toggle('is-hidden', goingDown && y > 160);
            lastY = y;
        }
    }, { passive: true });

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(measure, 120);
    });
    window.addEventListener('load', () => { measure(); setTimeout(measure, 600); });

    /* ---------------------------------------------------------------------
       Reveal on enter
       --------------------------------------------------------------------- */
    const revealEls = $$('[data-reveal]');
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((en) => {
                if (en.isIntersecting) {
                    en.target.classList.add('in');
                    io.unobserve(en.target);
                }
            });
        }, { threshold: 0.2, rootMargin: '0px 0px -8% 0px' });
        revealEls.forEach((el) => io.observe(el));
    } else {
        revealEls.forEach((el) => el.classList.add('in'));
    }

    /* Active nav item follows the section on screen */
    const navItems = $$('.nav-item');
    if ('IntersectionObserver' in window) {
        const navIO = new IntersectionObserver((entries) => {
            entries.forEach((en) => {
                if (!en.isIntersecting) return;
                navItems.forEach((a) => a.classList.toggle('is-active', a.dataset.target === en.target.id));
            });
        }, { rootMargin: '-45% 0px -45% 0px' });
        $$('main > section').forEach((s) => navIO.observe(s));
    }

    /* Only play the background video while it can be seen */
    const video = $('.work__media video');
    if (video && 'IntersectionObserver' in window) {
        new IntersectionObserver(([en]) => {
            if (en.isIntersecting) {
                const p = video.play();
                if (p && p.catch) p.catch(() => { /* autoplay blocked: poster stays */ });
            } else {
                video.pause();
            }
        }, { threshold: 0.05 }).observe(video);
    }

    /* ---------------------------------------------------------------------
       Portfolio panels: accordion + pointer light
       --------------------------------------------------------------------- */
    const boxes = $$('.box');
    const activate = (box) => {
        boxes.forEach((b) => b.classList.toggle('is-active', b === box));
    };
    boxes.forEach((box) => {
        box.addEventListener('pointerenter', () => activate(box));
        box.addEventListener('focus', () => activate(box));
        box.addEventListener('click', () => activate(box));
        box.addEventListener('pointermove', (e) => {
            const r = box.getBoundingClientRect();
            box.style.setProperty('--mx', `${e.clientX - r.left}px`);
            box.style.setProperty('--my', `${e.clientY - r.top}px`);
        });
    });

    /* Magnetic button */
    if (finePointer && !reduceMotion) {
        $$('.magnetic').forEach((el) => {
            el.addEventListener('pointermove', (e) => {
                const r = el.getBoundingClientRect();
                const dx = e.clientX - (r.left + r.width / 2);
                const dy = e.clientY - (r.top + r.height / 2);
                el.style.translate = `${dx * 0.22}px ${dy * 0.3}px`;
            });
            el.addEventListener('pointerleave', () => { el.style.translate = ''; });
        });
    }

    /* ---------------------------------------------------------------------
       Menu + eased anchor scrolling
       --------------------------------------------------------------------- */
    const menu = $('#menu');
    const menuBtn = $('.menu-btn');

    function setMenu(open) {
        menu.classList.toggle('is-open', open);
        menu.setAttribute('aria-hidden', String(!open));
        menuBtn.setAttribute('aria-expanded', String(open));
        menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        header.classList.toggle('menu-on', open);
        doc.classList.toggle('menu-open', open);
    }
    menuBtn.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && menu.classList.contains('is-open')) setMenu(false);
    });

    let scrollAnim = 0;
    function scrollToY(y, duration = 1500) {
        cancelAnimationFrame(scrollAnim);
        if (reduceMotion) { window.scrollTo(0, y); return; }

        const start = window.scrollY;
        const dist = y - start;
        const dur = clamp(Math.abs(dist) / 2.2, 700, duration);
        const t0 = performance.now();
        const stop = () => cancelAnimationFrame(scrollAnim);
        ['wheel', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, stop, { once: true, passive: true }));

        const step = (now) => {
            const t = clamp((now - t0) / dur);
            window.scrollTo(0, start + dist * easeInOutCubic(t));
            if (t < 1) scrollAnim = requestAnimationFrame(step);
        };
        scrollAnim = requestAnimationFrame(step);
    }

    document.addEventListener('click', (e) => {
        const a = e.target.closest('a[href^="#"]');
        if (!a) return;
        const id = a.getAttribute('href').slice(1);
        const el = id ? document.getElementById(id) : null;
        if (!el && id) return;
        e.preventDefault();

        const wasOpen = menu.classList.contains('is-open');
        if (wasOpen) setMenu(false);

        const y = !el || id === 'home' ? 0 : el.getBoundingClientRect().top + window.scrollY;
        setTimeout(() => scrollToY(y), wasOpen ? 450 : 0);
        if (id) history.pushState(null, '', `#${id}`);
    });

    /* ---------------------------------------------------------------------
       Loader → page entrance
       --------------------------------------------------------------------- */
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    if (!location.hash) window.scrollTo(0, 0);

    const loader = $('.loader');
    const countEl = $('#count');
    const barEl = $('.loader__bar i');

    function enter() {
        doc.classList.remove('is-loading');
        document.body.classList.add('is-ready');
        doc.classList.add('is-ready');
        measure();

        if (location.hash) {
            const t = document.getElementById(location.hash.slice(1));
            if (t) window.scrollTo(0, t.getBoundingClientRect().top + window.scrollY);
        }
    }

    async function runLoader() {
        if (!loader) { enter(); return; }

        const moonImg = $('.hero__moon img');
        const imgReady = !moonImg || moonImg.complete
            ? Promise.resolve()
            : new Promise((res) => {
                moonImg.addEventListener('load', res, { once: true });
                moonImg.addEventListener('error', res, { once: true });
            });
        const fontsReady = document.fonts && document.fonts.ready
            ? Promise.race([document.fonts.ready, wait(2500)])
            : Promise.resolve();

        let assetsReady = false;
        Promise.all([imgReady, fontsReady]).then(() => { assetsReady = true; });

        const minTime = reduceMotion ? 300 : 2000;
        const t0 = performance.now();
        let finished = false;

        const done = () => {
            if (finished) return;
            finished = true;
            countEl.textContent = '100';
            barEl.style.transform = 'scaleX(1)';
            loader.classList.add('is-done');
            enter();
            setTimeout(() => loader.classList.add('is-gone'), 1900);
        };

        const frame = (now) => {
            const time = clamp((now - t0) / minTime);
            const shown = Math.min(easeOutCubic(time), assetsReady ? 1 : 0.94);
            countEl.textContent = String(Math.round(shown * 100)).padStart(2, '0');
            barEl.style.transform = `scaleX(${shown})`;

            if (shown >= 1) { setTimeout(done, 250); return; }
            requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);

        setTimeout(done, 8000); // hard failsafe
    }

    measure();
    runLoader();
})();
