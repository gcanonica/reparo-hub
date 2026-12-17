(() => {
  'use strict';
  const id = document.querySelector('meta[name="ga4-measurement-id"]')?.content;
  if (!/^G-[A-Z0-9]{10}$/.test(id || '')) return;
  const key = 'reparohub-analytics-v1';
  const read = () => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const allowed = () => read() === 'accepted';
  window.reparoHubConsent = { id, allowed };
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'Preferências de cookies');
  dialog.style.cssText = 'position:fixed;inset:auto 1rem 1rem;max-width:32rem;margin:auto;padding:1.25rem;border:0;border-radius:1rem;z-index:9999';
  dialog.innerHTML = '<p>Podemos usar cookies do Google Analytics para medir visitas ao site? Você pode mudar sua escolha no rodapé.</p>' +
    '<button type="button" value="accepted">Aceitar</button> <button type="button" value="rejected">Rejeitar</button>';
  const preferences = document.createElement('button');
  preferences.type = 'button';
  preferences.textContent = 'Preferências de cookies';
  preferences.style.cssText = 'position:absolute;bottom:6px;right:var(--gutter);font-size:13px;color:var(--muted)';
  document.querySelector('footer').style.position = 'relative';
  for (const button of dialog.querySelectorAll('button')) {
    button.style.cssText = 'margin-top:12px;padding:8px 16px;border:1px solid currentColor;border-radius:8px';
  }
  preferences.onclick = () => dialog.show();
  document.querySelector('footer').append(preferences);
  document.body.append(dialog);
  function update() {
    window['ga-disable-' + id] = !allowed();
    window.dispatchEvent(new Event('reparohub-consent'));
  }
  dialog.onclick = event => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const choice = event.target.value;
    try {
      localStorage.setItem(key, choice);
      if (read() !== choice) throw new Error();
    } catch {
      window['ga-disable-' + id] = true;
      dialog.querySelector('p').textContent = 'Não foi possível salvar sua escolha. Estatísticas desativadas nesta página.';
      return;
    }
    dialog.close();
    update();
  };
  window.addEventListener('storage', event => {
    if (!event.key || event.key === key) update();
  });
  if (!['accepted', 'rejected'].includes(read())) dialog.show();
})();
