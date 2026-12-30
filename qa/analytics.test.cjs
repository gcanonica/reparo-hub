// NODE_PATH must point to a local installation of Playwright.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

async function open(t, query = '', init) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://reparohub.com') {
      external.push(url.href);
      return route.abort();
    }
    if (url.pathname === '/') {
      const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8')
        .replace(/ga4-measurement-id" content="[^"]*"/, 'ga4-measurement-id" content="G-0123456789"')
        .replace(/clarity-project-id" content="[^"]*"/, 'clarity-project-id" content="abcde12345"')
        .replace(/cf-beacon-token" content="[^"]*"/, 'cf-beacon-token" content="0123456789abcdef0123456789abcdef"');
      return route.fulfill({ contentType: 'text/html', body: html });
    }
    return route.fulfill({ path: path.join(__dirname, '..', url.pathname) });
  });
  if (init) await page.addInitScript(init);
  await page.goto('https://reparohub.com/' + query);
  const layer = () => page.evaluate(() => (window.dataLayer || []).map(a => JSON.stringify([...a])));
  const clarity = () => page.evaluate(() => (window.clarity?.q || []).map(a => JSON.stringify([...a])));
  // The first answer comes from the banner; later ones from the preferences dialog (checkbox + save).
  const choose = async value => {
    if (await page.locator('.ck-banner:not([hidden])').count()) {
      return page.click(`.ck-banner [data-consent=${value === 'accepted' ? 'accept' : 'reject'}]`);
    }
    if (value === 'rejected') return page.click('.ck-dialog [data-consent=reject]');
    await page.check('#ck-analytics');
    return page.click('.ck-dialog [data-consent=save]');
  };
  const preferences = () => page.click('.ck-settings');
  return { page, errors, external, layer, clarity, choose, preferences };
}

const cookieless = url => url.startsWith('https://static.cloudflareinsights.com/');

test('only the cookieless counter loads before consent and a v1 (GA only) answer is asked again', async t => {
  const { page, external, choose } = await open(t, '', () => localStorage.setItem('reparohub-analytics-v1', 'accepted'));
  assert.equal(await page.locator('.ck-banner:not([hidden])').count(), 1);
  assert.deepEqual(external, ['https://static.cloudflareinsights.com/beacon.min.js']);
  assert.match(await page.locator('.ck-banner p').textContent(), /Clarity grava cliques e rolagem, nunca o que você digita/);
  await choose('rejected');
  assert.deepEqual(external.filter(url => !cookieless(url)), []);
});

test('internal visits load no tool at all', async t => {
  const { page, external, layer, choose } = await open(t, '?interno=1');
  await choose('accepted');
  assert.equal(await page.evaluate(() => location.search), '');
  assert.deepEqual(await layer(), []);
  assert.ok(!external.some(url => url.includes('googletagmanager')));
  assert.ok(!external.some(url => url.includes('clarity.ms') || cookieless(url)));
});

test('only known campaign values and section anchors reach the tools; signup links keep the full campaign', async t => {
  const { page, layer, choose, errors } = await open(t, '?utm_source=google&utm_medium=cpc&utm_campaign=rh-sp&utm_term=ana_silva&gclid=Abc-1234&email=x#precos');
  await choose('accepted');
  const config = (await layer()).find(entry => entry.startsWith('["config"'));
  assert.match(config, /"page_location":"https:\/\/reparohub.com\/\?utm_source=google&utm_medium=cpc"/);
  assert.doesNotMatch(config, /ana_silva|Abc-1234|email/);
  assert.equal(await page.evaluate(() => location.search + location.hash), '?utm_source=google&utm_medium=cpc#precos');
  assert.match(await page.locator('[data-plano="anual"]').getAttribute('href'), /utm_campaign=rh-sp/);
  const signup = await page.locator('[data-plano="anual"]').getAttribute('href');
  assert.match(signup, /utm_term=ana_silva/);
  assert.match(signup, /gclid=Abc-1234/);
  // "Testar grátis" goes through /planos and keeps the campaign as well.
  for (const href of await page.locator('[data-reparohub-plans]').evaluateAll(links => links.map(link => link.href))) {
    assert.match(href, /^https:\/\/app\.reparohub\.com\/planos\?utm_source=google&utm_medium=cpc&utm_campaign=rh-sp&utm_term=ana_silva&gclid=Abc-1234$/);
  }
  assert.ok(await page.locator('[data-reparohub-plans]').count() >= 5);
  assert.deepEqual(errors, []);
});

test('free-text campaign values and hashes never reach the tools', async t => {
  for (const campaign of ['rh-ana-silva', 'rh-11999999999']) {
    const { page, layer, choose } = await open(t, `?utm_medium=cpc&utm_campaign=${campaign}`);
    await choose('accepted');
    assert.doesNotMatch((await layer()).find(entry => entry.startsWith('["config"')), /utm_campaign/);
    assert.equal(await page.evaluate(() => location.search), '?utm_medium=cpc');
  }
  const { page, layer, choose } = await open(t, '?utm_source=ana_silva&utm_medium=cpc&utm_campaign=joao#email=ana@example.org');
  await choose('accepted');
  const config = (await layer()).find(entry => entry.startsWith('["config"'));
  assert.match(config, /"page_location":"https:\/\/reparohub.com\/\?utm_medium=cpc"/);
  assert.equal(await page.evaluate(() => location.search + location.hash), '?utm_medium=cpc');
});

test('with consent already saved, signup links keep the campaign before the address bar is cleaned', async t => {
  const { page, layer, external } = await open(t, '?utm_source=google&utm_term=oficina&gclid=Abc-1234',
    () => localStorage.setItem('reparohub-analytics-v2', 'accepted'));
  assert.ok(external.some(url => url.includes('googletagmanager')));
  assert.equal(await page.evaluate(() => location.search), '?utm_source=google');
  const signup = await page.locator('[data-plano="anual"]').getAttribute('href');
  assert.match(signup, /utm_term=oficina/);
  assert.match(signup, /gclid=Abc-1234/);
  assert.ok((await layer()).some(entry => entry.startsWith('["config"')));
});

test('reject after accept revokes both tools; accepting again grants both again', async t => {
  const { layer, clarity, choose, preferences } = await open(t);
  await choose('accepted');
  await preferences();
  await choose('rejected');
  assert.match((await layer()).at(-1), /"consent","update",\{"analytics_storage":"denied"\}/);
  assert.equal((await clarity()).at(-1), '["consent",false]');
  await preferences();
  await choose('accepted');
  assert.match((await layer()).filter(entry => entry.startsWith('["consent"')).at(-1), /"consent","update",\{"analytics_storage":"granted"\}/);
  assert.match((await clarity()).at(-1), /"consentv2",\{"ad_Storage":"denied","analytics_Storage":"granted"\}/);
});

test('a choice that cannot be saved stops tools already running', async t => {
  const { page, clarity, choose, preferences } = await open(t);
  await choose('accepted');
  await page.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('blocked'); }; });
  await preferences();
  await choose('rejected');
  assert.equal((await clarity()).at(-1), '["consent",false]');
  assert.ok(await page.evaluate(() => window['ga-disable-G-0123456789']));
  // Storage works again: a new acceptance is saved and turns the tools back on.
  await page.evaluate(() => { Storage.prototype.setItem = window.__set; });
  await choose('accepted');
  assert.equal(await page.locator('.ck-dialog[open]').count(), 0);
  assert.match((await clarity()).at(-1), /"consentv2"/);
});

test('events: pricing already on screen at consent, tour changes once, plan, FAQ and lead', async t => {
  const { page, layer, choose } = await open(t);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('precos').scrollIntoView(); });
  await choose('accepted');
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('.sc-tab[data-view="dashboard"]').click());
  await page.focus('.sc-tab[data-view="dashboard"]');
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => document.querySelector('.sc-tab[data-view="scheduling"]').click());
  await page.evaluate(() => { const a = document.querySelector('[data-plano="anual"]'); a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); });
  await page.evaluate(() => { const a = document.querySelector('[data-reparohub-plans]'); a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); });
  await page.evaluate(() => document.querySelector('details summary').click());
  await page.evaluate(() => window.dispatchEvent(new Event('reparohub-lead')));
  await page.waitForTimeout(100);
  const events = (await layer()).filter(entry => entry.startsWith('["event"')).map(entry => JSON.parse(entry).slice(1));
  // tour_view and faq_open arrive asynchronously, so compare without order; each fires exactly once.
  assert.deepEqual(events.map(([name]) => name).sort(), ['faq_open', 'generate_lead', 'plan_cta_click', 'plan_cta_click', 'tour_view', 'view_pricing']);
  assert.deepEqual(events.filter(([name]) => name === 'plan_cta_click').map(([, params]) => params.plan), ['anual', 'planos']);
  assert.deepEqual(events.find(([name]) => name === 'tour_view')[1], { view: 'scheduling' });
  assert.deepEqual(events.find(([name]) => name === 'plan_cta_click')[1], { plan: 'anual' });
});
