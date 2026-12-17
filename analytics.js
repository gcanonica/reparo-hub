(() => {
  'use strict';
  const consent = window.reparoHubConsent;
  if (!consent) return;
  const { id, allowed } = consent;
  let started = false;
  function start() {
    if (!allowed() || window['ga-disable-' + id]) return;
    if (started) return;
    started = true;
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    const denied = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
    gtag('consent', 'default', { ...denied, analytics_storage: 'denied' });
    gtag('consent', 'update', { ...denied, analytics_storage: 'granted' });
    gtag('js', new Date());
    gtag('config', id, {
      page_location: location.origin + '/',
      page_referrer: '',
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }
  window.addEventListener('reparohub-consent', start);
  start();
})();
