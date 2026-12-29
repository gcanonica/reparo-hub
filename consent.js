(() => {
  'use strict';
  const id = document.querySelector('meta[name="ga4-measurement-id"]')?.content;
  if (!/^G-[A-Z0-9]{10}$/.test(id || '')) return;
  // v2: the choice now covers Clarity too, so a v1 answer (GA only) is asked again.
  const key = 'reparohub-analytics-v2';
  let unsaved = null;
  const read = () => {
    if (unsaved) return unsaved;
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const allowed = () => read() === 'accepted';
  const clarity = document.querySelector('meta[name="clarity-project-id"]')?.content || '';
  const clarityId = /^[a-z0-9]{8,12}$/.test(clarity) ? clarity : '';
  window.reparoHubConsent = { id, clarityId, allowed };
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'Preferências de cookies');
  dialog.style.cssText = 'position:fixed;inset:auto 1rem 1rem;max-width:32rem;margin:auto;padding:1.25rem;border:0;border-radius:1rem;z-index:9999';
  dialog.innerHTML = '<p>Podemos usar cookies do Google Analytics e do Microsoft Clarity para medir visitas e melhorar o site? O Clarity grava a navegação nesta página (cliques e rolagem), sem o que você digita no formulário. Você pode mudar sua escolha no rodapé.</p>' +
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
      if (localStorage.getItem(key) !== choice) throw new Error();
    } catch {
      // Not saved: deny in memory and stop every tool already running on this page.
      unsaved = 'rejected';
      update();
      dialog.querySelector('p').textContent = 'Não foi possível salvar sua escolha. Estatísticas desativadas nesta página.';
      return;
    }
    unsaved = null;
    dialog.close();
    update();
  };
  window.addEventListener('storage', event => {
    if (!event.key || event.key === key) update();
  });
  if (!['accepted', 'rejected'].includes(read())) dialog.show();
})();
