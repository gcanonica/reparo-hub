/* ReparoHub — Core Script (Living sky, scroll reveals, spotlight & app links) */
'use strict';
document.documentElement.classList.add('js');

function attribution(params) {
  const result = {};
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "gbraid", "wbraid", "fbclid"]) {
    const values = params.getAll(key);
    if (values.length !== 1) continue;
    const value = values[0];
    const utm = key.startsWith('utm_');
    if (!(utm ? /^[a-z0-9][a-z0-9_-]{0,79}$/i : /^[a-z0-9_-]{6,256}$/i).test(value)) continue;
    // Reject phone/document numbers, including separated digits, and labelled personal fields.
    if (!/[a-z]/i.test(value) || (!utm && !/\d/.test(value))
      || /(?:^|[-_])(?:at|arroba|gmail|hotmail|outlook|yahoo)(?:[-_]|$)/i.test(value)
      || /(?:\d[-_]*){8}/.test(value)
      || /(?:^|[-_])(?:cpf|cnpj|phone|tel|whatsapp|email|nome|cep)(?:[-_]|$)/i.test(value)) continue;
    result[key] = value;
  }
  return Object.keys(result).length ? result : undefined;
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

document.addEventListener('DOMContentLoaded', () => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ================= the living sky (aurora azul glacial, cyan, teal e branco - zero roxo) ================= */
  const cv = $('#sky');
  const ctx = cv && cv.getContext('2d', { alpha: false });
  if (ctx) {
    let W = 0, H = 0, raf = 0, last = 0, pending = false, t0 = performance.now();
    let scrollP = 0, depth = 0, px = .5, py = .3, tpx = .5, tpy = .3;

    // Matizes estritamente limitados entre 165° (Teal) e 215° (Azul Oceano), mais feixe de luz branca
    const blobs = [
      { h: 212, x: .18, y: .12, r: .55, sx: .11, sy: .07, ph: 0, white: false },
      { h: 175, x: .55, y: .05, r: .60, sx: .07, sy: .05, ph: 1.7, white: false },
      { h: 195, x: .86, y: .18, r: .50, sx: .09, sy: .08, ph: 3.1, white: false },
      { h: 165, x: .30, y: .95, r: .48, sx: .08, sy: .05, ph: 4.4, white: false },
      { h: 205, x: .75, y: .85, r: .52, sx: .09, sy: .06, ph: 5.2, white: true }, // Foco de luz branca/gelo
    ];
    const curtains = [
      { h: 208, base: .10, amp: .07, len: .42, f: .021, sp: .16, a: .48 },
      { h: 175, base: .18, amp: .06, len: .36, f: .028, sp: -.12, a: .42 },
      { h: 192, base: .05, amp: .05, len: .30, f: .017, sp: .09, a: .38 },
    ];

    const resize = () => {
      const vw = innerWidth, vh = innerHeight;
      W = vw < 700 ? 120 : 200;
      H = Math.max(60, Math.round(W * vh / vw));
      cv.width = W; cv.height = H;
      draw(performance.now());
    };

    function draw(now) {
      const t = (now - t0) / 1000;
      const dim = Math.max(1 - depth * .58, Math.min(1, Math.max(0, (scrollP - .86) / .14)) * .85);
      // Oscilação suave estritamente entre azul e ciano/teal (nunca avança para roxo/magenta)
      const hueShift = Math.sin(scrollP * Math.PI) * -15 + Math.sin(t * .06) * 10;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#040406';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';

      // Blobs de cor & luz branca
      for (const b of blobs) {
        const x = (b.x + Math.sin(t * b.sx + b.ph) * .16) * W;
        const y = (b.y + Math.cos(t * b.sy + b.ph) * .10) * H;
        const r = b.r * Math.max(W, H) * (1 + Math.sin(t * .2 + b.ph) * .08);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        const h = Math.min(215, Math.max(165, b.h + hueShift));

        if (b.white) {
          g.addColorStop(0, `rgba(255, 255, 255, ${.16 * dim})`);
          g.addColorStop(.4, `hsla(195, 90%, 65%, ${.07 * dim})`);
          g.addColorStop(1, 'hsla(0,0%,0%,0)');
        } else {
          g.addColorStop(0, `hsla(${h}, 90%, 52%, ${.20 * dim})`);
          g.addColorStop(.5, `hsla(${Math.max(165, h - 15)}, 85%, 48%, ${.07 * dim})`);
          g.addColorStop(1, 'hsla(0,0%,0%,0)');
        }
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }

      // Cortinas de aurora nos tons azul/teal/branco
      const step = W < 150 ? 2 : 3;
      for (const c of curtains) {
        for (let x = 0; x <= W; x += step) {
          const k = x / W;
          const edge = (c.base + .02 * scrollP + Math.sin(x * c.f + t * c.sp * 3) * c.amp + Math.sin(x * c.f * 2.7 - t * .21) * c.amp * .5) * H;
          const len = c.len * H * (.75 + .25 * Math.sin(x * .05 + t * .4));
          const ray = .55 + .45 * Math.sin(x * .11 + t * 1.1) * Math.sin(x * .045 - t * .6);
          const a = c.a * .62 * ray * dim * (.4 + .6 * Math.sin(Math.PI * Math.min(1, Math.max(0, k))));
          if (a <= .01) continue;
          const h = Math.min(214, Math.max(168, c.h + hueShift + (k - 0.5) * 25));
          const top = edge, bot = edge + len;
          const g = ctx.createLinearGradient(0, top - len * .4, 0, bot);
          g.addColorStop(0, `hsla(${h},95%,55%,0)`);
          g.addColorStop(.65, `hsla(${h},95%,58%,${a * .30})`);
          g.addColorStop(.88, `rgba(255, 255, 255, ${a * .45})`);
          g.addColorStop(1, `hsla(${h},95%,55%,0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x - step / 2, top - len * .4, step * 2, len * 1.4);
        }
      }

      // Luz branca cristalina sob o cursor
      px += (tpx - px) * .04; py += (tpy - py) * .04;
      const g = ctx.createRadialGradient(px * W, py * H, 0, px * W, py * H, W * .30);
      g.addColorStop(0, `rgba(255, 255, 255, ${.14 * dim})`);
      g.addColorStop(.4, `hsla(195, 90%, 65%, ${.07 * dim})`);
      g.addColorStop(1, 'hsla(0,0%,0%,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 32) return;
      last = now;
      draw(now);
    };
    const start = () => { if (!raf && !reduceMotion.matches && !document.hidden) raf = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    addEventListener('resize', resize, { passive: true });
    addEventListener('scroll', () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      scrollP = max > 0 ? scrollY / max : 0;
      depth = Math.min(1, scrollY / (innerHeight * .9));
      if (reduceMotion.matches && !pending) { pending = true; requestAnimationFrame((n) => { pending = false; draw(n); }); }
    }, { passive: true });
    addEventListener('pointermove', (e) => { tpx = e.clientX / innerWidth; tpy = e.clientY / innerHeight; }, { passive: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    reduceMotion.addEventListener('change', () => { stop(); start(); draw(performance.now()); });
    resize();
    requestAnimationFrame(() => cv.classList.add('ready'));
    start();
  }

  /* ================= nav & reveals ================= */
  const nav = $('#nav');
  const navLinks = $$('.nav-links a[href^="#"]');
  const spyTargets = navLinks.map((a) => $(a.hash)).filter(Boolean);
  const onScroll = () => {
    if (nav) nav.classList.toggle('scrolled', scrollY > 30);
    // Seção ativa: a que cruzou 40% da viewport por último (ou a última, no fim da página)
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    let current = atEnd ? spyTargets[spyTargets.length - 1] : null;
    if (!atEnd) for (const s of spyTargets) if (s.getBoundingClientRect().top <= innerHeight * .4) current = s;
    for (const a of navLinks) {
      if (current && a.hash === `#${current.id}`) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ================= menu móvel (disclosure com foco preso e Escape) ================= */
  const toggle = $('.nav-toggle');
  const menu = $('#mobile-menu');
  if (toggle && menu) {
    const focusables = () => [toggle, ...$$('a', menu)];
    const setMenu = (open, returnFocus) => {
      toggle.setAttribute('aria-expanded', String(open));
      menu.hidden = !open;
      if (open) $('a', menu).focus();
      else if (returnFocus) toggle.focus();
    };
    toggle.addEventListener('click', () => setMenu(menu.hidden, true));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', (e) => {
      if (menu.hidden) return;
      if (e.key === 'Escape') { setMenu(false, true); return; }
      if (e.key !== 'Tab') return;
      const items = focusables();
      const i = items.indexOf(document.activeElement);
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === items.length - 1 ? 0 : i + 1);
      e.preventDefault();
      items[next].focus();
    });
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !nav.contains(e.target)) setMenu(false); });
    matchMedia('(min-width: 981px)').addEventListener('change', (e) => e.matches && setMenu(false));
  }

  /* ================= tour móvel: pontos acompanham a rolagem ================= */
  const track = $('.m-tour-track');
  if (track) {
    const dots = $$('.m-tour-dots a');
    const slides = $$('li', track);
    dots.forEach((dot, i) => dot.addEventListener('click', (e) => {
      e.preventDefault();
      track.scrollTo({ left: slides[i].offsetLeft - slides[0].offsetLeft, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }));
    let tick = 0;
    track.addEventListener('scroll', () => {
      cancelAnimationFrame(tick);
      tick = requestAnimationFrame(() => {
        const i = Math.round(track.scrollLeft / (slides[1].offsetLeft - slides[0].offsetLeft));
        dots.forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
      });
    }, { passive: true });
  }

  /* ================= CTA fixo no celular ================= */
  const mCta = $('#m-cta');
  if (mCta && 'IntersectionObserver' in window) {
    const visible = new Set();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) e.isIntersecting ? visible.add(e.target) : visible.delete(e.target);
      mCta.classList.toggle('is-hidden', visible.size > 0);
    });
    ['#top', '#precos', '#contato', '.foot'].forEach((s) => $(s) && io.observe($(s)));
  }

  const reveals = $$('.reveal');
  const groups = new Map();
  for (const el of reveals) {
    const p = el.parentElement;
    const i = groups.get(p) || 0;
    groups.set(p, i + 1);
    el.style.setProperty('--d', `${Math.min(i, 6) * .07}s`);
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    reveals.forEach((el) => io.observe(el));
  } else reveals.forEach((el) => el.classList.add('in'));

  // Spotlight do mouse nos cards do bento
  for (const card of $$('.sx-card, .step')) {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }

  /* ================= links do app ================= */
  const appUrl = $('meta[name="reparohub-app-url"]')?.content || 'https://app.reparohub.com';
  const setAppLinks = (attr, path) => $$(`[${attr}]`).forEach(link => { link.href = new URL(path, appUrl).href; });
  setAppLinks('data-reparohub-login', '/login');
  setAppLinks('data-reparohub-privacy-link', '/privacidade');
  setAppLinks('data-reparohub-terms', '/termos');
  // Cadastro leva plano e modo escolhidos: /cadastro?plano=mensal|trimestral|anual&modo=teste|assinar
  const campaign = attribution(new URLSearchParams(location.search));
  $$('[data-reparohub-signup]').forEach((link) => {
    const url = new URL('/cadastro', appUrl);
    if (link.dataset.plano) url.searchParams.set('plano', link.dataset.plano);
    if (link.dataset.modo) url.searchParams.set('modo', link.dataset.modo);
    if (url.origin === 'https://app.reparohub.com') {
      for (const [key, value] of Object.entries(campaign || {})) url.searchParams.set(key, value);
    }
    link.href = url.href;
  });
  // "Testar grátis" opens the plans page first; it keeps the campaign too (the app stores it on arrival).
  $$('a[href="https://app.reparohub.com/planos"]').forEach((link) => {
    const url = new URL('/planos', appUrl);
    if (url.origin === 'https://app.reparohub.com') {
      for (const [key, value] of Object.entries(campaign || {})) url.searchParams.set(key, value);
    }
    link.dataset.reparohubPlans = '';
    link.href = url.href;
  });

  /* ================= formulário de contato ================= */
  const form = $('#contact-form');
  if (form) {
    const f = form.elements;
    const status = $('#contact-status');
    const submit = $('button[type="submit"]', form);
    const EMAIL = 'contato@reparohub.com';
    const rules = {
      nome: (v) => v.length >= 2 || 'Informe seu nome.',
      email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || 'Informe um e-mail válido.',
      whatsapp: (v) => !v || /^\d{10,13}$/.test(v.replace(/\D/g, '')) || 'Informe DDD e número, ou deixe em branco.',
      mensagem: (v) => v.length >= 10 || 'Escreva pelo menos 10 caracteres.',
      politicaLida: (_, el) => el.checked || 'Confirme que leu a Política de Privacidade.',
    };
    let tried = false;
    const check = (name) => {
      const el = f[name];
      const res = rules[name](el.value.trim(), el);
      const ok = res === true;
      if (ok) el.removeAttribute('aria-invalid');
      else el.setAttribute('aria-invalid', 'true');
      $(`#${el.getAttribute('aria-describedby')}`).textContent = ok ? '' : res;
      return ok;
    };
    const setStatus = (kind, text, mailto) => {
      status.className = `form-status is-${kind}`;
      status.textContent = text;
      if (mailto) {
        const a = document.createElement('a');
        a.href = mailto;
        a.textContent = EMAIL;
        status.append(a, '.');
      }
    };
    for (const name of Object.keys(rules)) {
      // Revalida enquanto digita (não no blur): o erro sumindo no blur desloca o layout sob o clique seguinte
      f[name].addEventListener('input', () => tried && check(name));
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      tried = true;
      const invalid = Object.keys(rules).filter((name) => !check(name));
      if (invalid.length) {
        setStatus('error', 'Revise os campos destacados.');
        f[invalid[0]].focus();
        return;
      }
      const payload = {
        nome: f.nome.value.trim(),
        email: f.email.value.trim(),
        whatsapp: f.whatsapp.value.trim(),
        mensagem: f.mensagem.value.trim(),
        politicaLida: true,
        website: f.website.value,
        origem: 'landing',
      };
      const done = () => {
        form.reset();
        tried = false;
        setStatus('ok', 'Mensagem enviada. Respondemos em até 2 dias úteis.');
      };
      if (payload.website) return done(); // honeypot preenchido: finge sucesso e não envia

      submit.disabled = true;
      submit.textContent = 'Enviando…';
      setStatus('info', 'Enviando mensagem…');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const res = await fetch(new URL('/api/public/contact', appUrl).href, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        done();
        window.dispatchEvent(new Event('reparohub-lead'));
      } catch {
        // Endpoint indisponível (rede, 404, 5xx): mensagem preservada no formulário e e-mail como alternativa
        const subject = encodeURIComponent(`Contato pelo site: ${payload.nome}`);
        const body = encodeURIComponent(`${payload.mensagem}

${payload.nome} · ${payload.email}${payload.whatsapp ? ` · ${payload.whatsapp}` : ''}`);
        setStatus('error', 'Não foi possível enviar agora. Sua mensagem continua no formulário; você também pode escrever para ', `mailto:${EMAIL}?subject=${subject}&body=${body}`);
      } finally {
        clearTimeout(timer);
        submit.disabled = false;
        submit.textContent = 'Enviar mensagem';
      }
    });
  }
});
