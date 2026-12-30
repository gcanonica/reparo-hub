// NODE_PATH must point to a local installation of Playwright.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

test('landing: cadastro, SEO e consentimento', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let configured = false;
  const external = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://reparohub.com') {
      external.push(url.href);
      return route.abort();
    }
    if (url.pathname === '/') {
      const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
      return route.fulfill({ contentType: 'text/html', body: configured
        ? html.replace(/ga4-measurement-id" content="[^"]*"/, 'ga4-measurement-id" content="G-0123456789"')
        : html.replace(/ga4-measurement-id" content="[^"]*"/, 'ga4-measurement-id" content=""') });
    }
    return route.fulfill({ path: path.join(__dirname, '..', url.pathname) });
  });
  const valid = { utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'oficina_26', utm_content: 'hero-a',
    utm_term: 'ordem_servico', gclid: 'Abc-1234', gbraid: 'Test_123', wbraid: 'Wb12345', fbclid: 'Fb12345' };
  const base = 'https://reparohub.com/?';
  await page.goto(base + new URLSearchParams(valid));
  const links = () => page.locator('[data-reparohub-signup]').evaluateAll(nodes => nodes.map(a => [a.href, a.dataset.plano, a.dataset.modo]));
  const signups = await links();
  assert.ok(signups.length);
  for (const [href, plano, modo] of signups) {
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, 'https://app.reparohub.com/cadastro');
    assert.deepEqual(Object.fromEntries(url.searchParams), { ...(plano && {plano}), ...(modo && {modo}), ...valid });
  }
  const graph = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  assert.equal(graph['@context'], 'https://schema.org');
  const [org, app, faq] = graph['@graph'];
  assert.deepEqual([org, app, faq].map(n => n['@type']), ['Organization','SoftwareApplication','FAQPage']);
  assert.equal(app.publisher['@id'], org['@id']);
  assert.deepEqual(app.offers.map(o => [o['@type'],o.name,o.price,o.priceCurrency]), [
    ['Offer','Mensal','79.90','BRL'], ['Offer','Trimestral','199.90','BRL'],
    ['Offer','Anual','699.90','BRL'], ['Offer','Teste grátis de 14 dias','0.00','BRL']]);
  assert.equal(faq.mainEntity.length, 11);
  assert.deepEqual(faq.mainEntity, await page.locator('#duvidas details').evaluateAll(nodes => nodes.map(d => ({
    '@type':'Question', name:d.querySelector('summary').textContent.trim(),
    acceptedAnswer:{'@type':'Answer', text:d.querySelector('p').textContent.trim()}
  }))));
  assert.equal(await page.locator('h1').textContent(), 'Sistema de Ordem de Serviço e Gestão para Assistências Técnicas — ReparoHub');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  configured = true;
  await page.goto(base + 'utm_source=x%40example.org&utm_term=tel-11999999999&gclid=12345678901&fbclid=%3Cscript%3E&utm_medium=a&utm_medium=b&utm_content=cpf_123-456-789-10&email=x');
  for (const [href] of await links()) assert.ok([...new URL(href).searchParams.keys()].every(k => ['plano','modo'].includes(k)));
  const hits = () => external.filter(u => u.includes('googletagmanager'));
  assert.equal(hits().length, 0);
  await page.click('dialog [value=rejected]');
  await page.reload();
  assert.equal(hits().length, 0);
  await page.evaluate(() => document.querySelector('footer button:last-of-type').click());
  await Promise.all([page.waitForRequest('**/gtag/js?*', {timeout:3000}), page.click('dialog [value=accepted]')]);
  assert.equal(hits().length, 1);
  assert.equal(await page.evaluate(() => JSON.stringify(window.dataLayer).includes('example.org')), false);
  await page.evaluate(() => document.querySelector('footer button:last-of-type').click());
  await page.click('dialog [value=rejected]');
  assert.ok(await page.evaluate(() => window['ga-disable-G-0123456789']));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await page.reload();
  await page.click('dialog [value=accepted]');
  assert.equal(await page.evaluate(() => window.dataLayer), undefined);
  assert.equal(hits().length, 1);
  assert.deepEqual(errors, []);
});
