(() => {
  'use strict';
  // Own visits: open reparohub.com/?interno=1 once in each browser (?interno=0 undoes it). They are marked
  // traffic_type=internal in GA4 and skip Clarity and the cookieless counter.
  const INTERNAL_KEY = 'reparohub-internal';
  const internalFlag = new URLSearchParams(location.search).get('interno');
  let internal = false;
  try {
    if (internalFlag === '1') localStorage.setItem(INTERNAL_KEY, '1');
    if (internalFlag === '0') localStorage.removeItem(INTERNAL_KEY);
    internal = localStorage.getItem(INTERNAL_KEY) === '1';
  } catch { /* Storage blocked: counted as a regular visit. */ }

  // Only values from closed lists reach the tools: any free-text slug could be a name or a phone.
  // Add each new campaign name to CAMPAIGNS when it is created; the full set still goes to signup via app.js.
  const CAMPAIGNS = [];
  const KNOWN = {
    utm_source: /^(google|bing|meta|facebook|instagram|whatsapp|youtube|tiktok|linkedin|email|newsletter|chatgpt|perplexity)$/,
    utm_medium: /^(cpc|paid|paid_social|social|organic|email|referral|display|video|bio|story|post)$/,
    utm_campaign: { test: value => CAMPAIGNS.includes(value) },
  };
  function campaignQuery() {
    const params = new URLSearchParams(location.search);
    const kept = Object.entries(KNOWN)
      .filter(([key, pattern]) => params.getAll(key).length === 1 && pattern.test(params.get(key)))
      .map(([key]) => [key, params.get(key)]);
    return kept.length ? '?' + new URLSearchParams(kept) : '';
  }
  // Keep the hash only when it is one of this page's section anchors (#precos), never free text like #email=...
  function safeHash() {
    return /^#[a-z][a-z0-9-]{0,40}$/.test(location.hash) && document.getElementById(location.hash.slice(1)) ? location.hash : '';
  }
  // Every visitor: clean the address bar (the signup links already carry the full campaign, app.js runs first on
  // DOMContentLoaded) and load Cloudflare Web Analytics, which counts visits without cookies or personal data.
  function measureEveryVisit() {
    history.replaceState(history.state, '', location.pathname + campaignQuery() + safeHash());
    const token = document.querySelector('meta[name="cf-beacon-token"]')?.content || '';
    if (internal || !/^[a-f0-9]{32}$/.test(token)) return;
    const beacon = document.createElement('script');
    beacon.defer = true;
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.dataset.cfBeacon = JSON.stringify({ token });
    document.head.append(beacon);
  }
  // Deferred scripts run before DOMContentLoaded (readyState is already "interactive"): always wait for it.
  const onReady = run => document.readyState === 'complete' ? run() : document.addEventListener('DOMContentLoaded', run, { once: true });
  onReady(measureEveryVisit);

  const consent = window.reparoHubConsent;
  if (!consent) return;
  const { id, clarityId, allowed } = consent;
  let started = false;
  let clarityStarted = false;
  let pricingSeen = false;
  function gtag() { window.dataLayer.push(arguments); }
  const active = () => started && allowed() && !window['ga-disable-' + id];

  function pageReferrer() {
    try { return document.referrer ? new URL(document.referrer).origin + '/' : ''; } catch { return ''; }
  }

  function grant() {
    if (clarityId && !internal) {
      if (!clarityStarted) {
        clarityStarted = true;
        window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
        const script = document.createElement('script');
        script.async = true;
        script.src = 'https://www.clarity.ms/tag/' + clarityId;
        document.head.append(script);
      }
      window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
    }
    if (window['ga-disable-' + id]) return;
    if (started) return gtag('consent', 'update', { analytics_storage: 'granted' });
    started = true;
    window.dataLayer = window.dataLayer || [];
    const denied = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
    gtag('consent', 'default', { ...denied, analytics_storage: 'denied' });
    gtag('consent', 'update', { ...denied, analytics_storage: 'granted' });
    gtag('js', new Date());
    gtag('config', id, {
      page_location: location.origin + location.pathname + campaignQuery(),
      page_referrer: pageReferrer(),
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...(internal ? { traffic_type: 'internal' } : {}),
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }

  function apply() {
    if (allowed()) {
      grant();
      watchPricing();
      return;
    }
    if (started) gtag('consent', 'update', { analytics_storage: 'denied' });
    if (clarityStarted) window.clarity('consent', false);
  }

  function track(name, params) {
    if (active()) gtag('event', name, params || {});
  }

  const pricing = document.getElementById('precos');
  const pricingObserver = pricing && 'IntersectionObserver' in window && new IntersectionObserver(entries => {
    if (pricingSeen || !active() || !entries.some(entry => entry.isIntersecting)) return;
    pricingSeen = true;
    track('view_pricing');
    pricingObserver.disconnect();
  }, { rootMargin: '0px 0px -50% 0px' }); // section reaches mid-screen, even when taller than the viewport
  // Re-observing reports the current state, so a section already on screen at the moment of consent counts.
  function watchPricing() {
    if (!pricingObserver || pricingSeen) return;
    pricingObserver.disconnect();
    pricingObserver.observe(pricing);
  }

  const selectedView = () => document.querySelector('.sc-tab[aria-selected="true"]')?.dataset.view;
  function trackTour() {
    // Runs in the capture phase, before showcase.js switches the tab (click or arrow keys, autoplay aside):
    // count only when the visitor's action changes the selected tab.
    const before = selectedView();
    setTimeout(() => {
      const view = selectedView();
      if (view && view !== before) track('tour_view', { view });
    });
  }

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    const signup = target?.closest('[data-reparohub-signup]');
    if (signup) return track('plan_cta_click', { plan: signup.dataset.plano || 'none' });
    if (target?.closest('[data-reparohub-plans]')) return track('plan_cta_click', { plan: 'planos' });
    if (target?.closest('[data-reparohub-login]')) return track('login_click');
  });
  for (const type of ['click', 'keydown']) {
    document.addEventListener(type, event => {
      if (event.target instanceof Element && event.target.closest('.sc-tab')) trackTour();
    }, true);
  }
  // FAQ uses <details>; toggle does not bubble, so listen in the capture phase.
  document.addEventListener('toggle', event => {
    const details = event.target;
    if (details instanceof HTMLDetailsElement && details.open) {
      track('faq_open', { question: (details.querySelector('summary')?.textContent || '').trim().slice(0, 100) });
    }
  }, true);
  window.addEventListener('reparohub-lead', () => track('generate_lead', { method: 'contact_form' }));

  window.addEventListener('reparohub-consent', apply);
  onReady(apply);
})();
