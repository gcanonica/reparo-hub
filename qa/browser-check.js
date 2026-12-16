// ReparoHub landing — verificação no navegador (formato playwright-cli run-code: recebe `page`).
// Uso: ver README (prévia local em http://127.0.0.1:4387/). Screenshots vão para output/ quando SHOTS_DIR é definido.
async (page) => {
  const BASE = 'http://127.0.0.1:4387/';
  const SHOTS = globalThis.SHOTS_DIR || '';
  const results = [];
  const errors = [];
  const assert = (cond, name) => { if (!cond) throw new Error(`FALHOU: ${name}`); results.push(name); };
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(BASE, { waitUntil: 'networkidle' });

  // Integridade de âncoras e ids
  const anchors = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    const missing = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href').slice(1)).filter((h) => h && !document.getElementById(h));
    const describedby = [...document.querySelectorAll('[aria-describedby],[aria-labelledby],[aria-controls]')]
      .flatMap((e) => ['aria-describedby', 'aria-labelledby', 'aria-controls'].map((a) => e.getAttribute(a)).filter(Boolean))
      .flatMap((v) => v.split(/\s+/)).filter((id) => !document.getElementById(id));
    return { dup, missing, describedby };
  });
  assert(!anchors.dup.length, `ids únicos ${JSON.stringify(anchors.dup)}`);
  assert(!anchors.missing.length, `âncoras internas existem ${JSON.stringify(anchors.missing)}`);
  assert(!anchors.describedby.length, `referências ARIA existem ${JSON.stringify(anchors.describedby)}`);

  // Ordem de títulos sem saltos
  const headings = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,h4')].map((h) => +h.tagName[1]));
  assert(headings.filter((l) => l === 1).length === 1 && headings.every((l, i) => i === 0 || l <= headings[i - 1] + 1), 'um h1 e sem saltos de nível');

  // Links de cadastro com plano e modo
  const signups = await page.$$eval('[data-reparohub-signup]', (as) => as.map((a) => a.href));
  const expected = ['mensal', 'trimestral', 'anual'].flatMap((p) => ['teste', 'assinar'].map((m) => `https://app.reparohub.com/cadastro?plano=${p}&modo=${m}`));
  assert(JSON.stringify(signups) === JSON.stringify(expected), `CTAs de plano: ${signups.join(' | ')}`);

  // Seção ativa no menu
  await page.locator('#precos').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.getElementById('precos').scrollIntoView());
  await page.waitForTimeout(150);
  assert(await page.locator('.nav-links a[href="#precos"]').getAttribute('aria-current') === 'true', 'menu marca Preços como seção ativa');

  // Contraste AA de textos secundários (fundo conservador: card mais claro)
  const contrast = await page.evaluate(() => {
    const lum = (rgb) => rgb.map((n) => n / 255).map((n) => (n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4)).reduce((s, n, i) => s + n * [.2126, .7152, .0722][i], 0);
    const bg = lum([20, 28, 42]);
    return ['.hero-note', '.plan-micro', '.plan-note', '.pricing-terms li', '.field-check label', '.foot-bottom p', '.foot-legal a', '.contact-info span', '.sec-lede', '.faq details p']
      .map((sel) => { const el = document.querySelector(sel); const fg = lum(getComputedStyle(el).color.match(/[\d.]+/g).slice(0, 3).map(Number)); return { sel, r: +((Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05)).toFixed(2) }; });
  });
  assert(contrast.every((c) => c.r >= 4.5), `contraste ≥ 4.5 ${JSON.stringify(contrast)}`);

  // Layout por largura: sem rolagem horizontal, sem texto < 12px, alvos de toque ≥ 44px no celular
  for (const width of [360, 390, 430, 768, 1366]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(200);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `sem rolagem horizontal em ${width}px`);
    const small = await page.evaluate(() => {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement;
        if (!walker.currentNode.textContent.trim() || !el.getClientRects().length || el.closest('.sr-only,.hp,[aria-hidden="true"]')) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || parseFloat(cs.fontSize) >= 12) continue;
        // texto dentro de SVG é medido em unidades do viewBox; converte para px reais
        const svg = el.closest('svg');
        const scale = svg && svg.viewBox.baseVal && svg.viewBox.baseVal.width ? svg.getBoundingClientRect().width / svg.viewBox.baseVal.width : 1;
        const px = parseFloat(cs.fontSize) * scale;
        if (px < 12) out.push(`${el.tagName}.${el.className.baseVal ?? el.className}:${px.toFixed(1)}px`);
      }
      return [...new Set(out)];
    });
    if (width <= 430) assert(!small.length, `sem texto < 12px em ${width}px ${JSON.stringify(small.slice(0, 8))}`);
    if (width <= 430) {
      const taps = await page.evaluate(() => [...document.querySelectorAll('a, button, summary, input:not([type=hidden]), textarea')]
        .filter((el) => el.getClientRects().length && !el.closest('p, li > p, label, .hp, address, .faq details p, .m-tour-track') && getComputedStyle(el).visibility !== 'hidden')
        .filter((el) => { const r = el.getBoundingClientRect(); return el.type === 'checkbox' ? false : r.height < 44; })
        .map((el) => `${el.tagName}:${(el.textContent || el.name || '').trim().slice(0, 24)}:${Math.round(el.getBoundingClientRect().height)}`));
      assert(!taps.length, `alvos de toque ≥ 44px em ${width}px ${JSON.stringify(taps.slice(0, 10))}`);
    }
    if (SHOTS) {
      await page.screenshot({ path: `${SHOTS}/${width}-top.png` });
      await page.screenshot({ path: `${SHOTS}/${width}-full.png`, fullPage: true });
      for (const id of ['precos', 'contato']) {
        await page.evaluate((i) => document.getElementById(i).scrollIntoView(), id);
        await page.waitForTimeout(150);
        await page.screenshot({ path: `${SHOTS}/${width}-${id}.png` });
      }
      await page.locator('.foot').screenshot({ path: `${SHOTS}/${width}-rodape.png` });
    }
  }

  // Celular: menu, tour e CTA fixo
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  assert(await page.locator('.sc-shot').isHidden() && await page.locator('.m-tour').isVisible(), 'celular troca showcase desktop pelo tour móvel');
  assert(await page.locator('.sx-vis').first().isHidden(), 'celular não renderiza cenas SVG reduzidas');
  const toggle = page.locator('.nav-toggle');
  await toggle.click();
  assert(await page.locator('#mobile-menu').isVisible() && await toggle.getAttribute('aria-expanded') === 'true', 'menu móvel abre');
  assert(await page.evaluate(() => document.activeElement.getAttribute('href') === '#recursos'), 'foco vai ao primeiro item');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  assert(await page.evaluate(() => document.activeElement.textContent.trim() === 'Entrar' && !!document.activeElement.closest('#mobile-menu')), 'foco preso circula no menu');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/390-menu.png` });
  await page.keyboard.press('Escape');
  assert(await page.locator('#mobile-menu').isHidden() && await page.evaluate(() => document.activeElement.classList.contains('nav-toggle')), 'Escape fecha e devolve foco');
  await toggle.click();
  await page.locator('#mobile-menu a[href="#precos"]').click();
  assert(await page.locator('#mobile-menu').isHidden(), 'link do menu fecha o menu');

  assert(await page.locator('#m-cta').evaluate((e) => getComputedStyle(e).visibility === 'visible') === false, 'CTA fixo oculto com Preços visível');
  await page.evaluate(() => document.getElementById('recursos').scrollIntoView());
  await page.waitForTimeout(500);
  assert(await page.locator('#m-cta').evaluate((e) => getComputedStyle(e).visibility === 'visible'), 'CTA fixo aparece fora de hero/preços/contato');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/390-sticky-cta.png` });
  await page.evaluate(() => document.querySelector('.m-tour').scrollIntoView());
  await page.locator('.m-tour-dots a').nth(2).click();
  await page.waitForTimeout(400);
  assert(await page.locator('.m-tour-dots a').nth(2).getAttribute('aria-current') === 'true', 'pontos do tour acompanham a tela');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/390-tour.png` });
  assert(await page.evaluate(() => scrollX === 0), 'tour não rola a página na horizontal');

  // Plano anual primeiro quando empilhado
  const firstPlan = await page.$$eval('.plan', (ps) => ps.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0].dataset.plan);
  assert(firstPlan === 'anual', 'anual aparece primeiro no celular');

  assert(!errors.length, `sem erros no console: ${JSON.stringify(errors)}`);

  // Formulário de contato
  await page.setViewportSize({ width: 1366, height: 900 });
  const form = page.locator('#contact-form');
  await form.evaluate((f) => f.scrollIntoView());
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  assert(await page.locator('#c-nome').getAttribute('aria-invalid') === 'true' && await page.evaluate(() => document.activeElement.id === 'c-nome'), 'validação marca campo e foca o primeiro inválido');
  assert((await page.locator('#contact-status').textContent()).includes('Revise'), 'status anuncia erro de validação');
  await page.fill('#c-nome', 'Oficina Teste');
  await page.fill('#c-email', 'teste@exemplo.com.br');
  await page.fill('#c-whatsapp', '123');
  await page.fill('#c-mensagem', 'Quero saber sobre o plano anual.');
  await page.check('#c-politica');
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  assert(await page.locator('#c-whatsapp').getAttribute('aria-invalid') === 'true', 'WhatsApp inválido é apontado');
  await page.fill('#c-whatsapp', '(41) 99999-9999');

  let body = null;
  await page.route('**/api/public/contact', (r) => r.fulfill({ status: 404, body: 'not found' }));
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await page.waitForSelector('#contact-status a[href^="mailto:contato@reparohub.com"]');
  assert(await page.inputValue('#c-mensagem') !== '', '404: mensagem preservada e e-mail como alternativa');
  if (SHOTS) await page.locator('.contact-wrap').screenshot({ path: `${SHOTS}/1366-contato-erro.png` });
  await page.unroute('**/api/public/contact');
  await page.route('**/api/public/contact', (r) => { body = { method: r.request().method(), ct: r.request().headers()['content-type'], json: r.request().postDataJSON() }; r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await page.waitForSelector('#contact-status.is-ok');
  assert(body.method === 'POST' && body.ct === 'application/json', 'POST JSON');
  assert(JSON.stringify(Object.keys(body.json)) === JSON.stringify(['nome', 'email', 'whatsapp', 'mensagem', 'politicaLida', 'website', 'origem']), `payload ${JSON.stringify(body.json)}`);
  assert(await page.inputValue('#c-nome') === '', 'sucesso limpa o formulário');
  if (SHOTS) await page.locator('.contact-wrap').screenshot({ path: `${SHOTS}/1366-contato-sucesso.png` });

  body = null;
  await page.fill('#c-nome', 'Bot'); await page.fill('#c-email', 'bot@x.com'); await page.fill('#c-mensagem', 'spam spam spam'); await page.check('#c-politica');
  await page.locator('#c-website').evaluate((i) => { i.value = 'http://spam'; });
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await page.waitForTimeout(300);
  assert(body === null, 'honeypot preenchido não envia');

  return `${results.length} verificações passaram:\n- ${results.join('\n- ')}`;
}
