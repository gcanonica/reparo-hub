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
  const policy = 'https://app.reparohub.com/privacidade';

  // Layout adapted from gctech.pro: a small card first, details in a modal only when asked.
  const banner = document.createElement('section');
  banner.className = 'ck-banner';
  banner.setAttribute('aria-labelledby', 'ck-title');
  banner.innerHTML = '<h2 id="ck-title">Sua privacidade</h2>' +
    '<p>Com sua permissão, usamos Google Analytics e Microsoft Clarity para melhorar o site. ' +
    'O Clarity grava cliques e rolagem, nunca o que você digita.</p>' +
    `<a href="${policy}">Política de privacidade</a>` +
    '<div class="ck-actions"><button type="button" class="ck-primary" data-consent="accept">Aceitar</button>' +
    '<button type="button" data-consent="reject">Rejeitar</button>' +
    '<button type="button" data-consent="configure">Preferências</button></div>';

  const dialog = document.createElement('dialog');
  dialog.className = 'ck-dialog';
  dialog.setAttribute('aria-labelledby', 'ck-settings-title');
  dialog.innerHTML = '<h2 id="ck-settings-title">Preferências de cookies</h2>' +
    '<p>Você pode mudar sua escolha quando quiser, pelo link no rodapé.</p>' +
    '<label class="ck-option"><input type="checkbox" checked disabled><span><strong>Necessários</strong>Guardam esta escolha neste navegador. Sempre ativos.</span></label>' +
    '<label class="ck-option"><input id="ck-analytics" type="checkbox"><span><strong>Estatísticas</strong>Google Analytics (visitas, cliques e caminho até o cadastro) e Microsoft Clarity (mapa de calor e gravação da navegação, sem o que você digita).</span></label>' +
    '<p class="ck-note">Publicidade: nenhum pixel de anúncios está ativo.</p>' +
    `<p><a href="${policy}">Política de privacidade</a></p>` +
    '<p class="ck-status" role="status"></p>' +
    '<div class="ck-actions"><button type="button" data-consent="reject">Rejeitar não necessários</button>' +
    '<button type="button" class="ck-primary" data-consent="save">Salvar preferências</button>' +
    '<button type="button" data-consent="close">Fechar</button></div>';
  const analyticsInput = dialog.querySelector('#ck-analytics');
  const status = dialog.querySelector('.ck-status');

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'ck-settings';
  settings.textContent = 'Preferências de cookies';
  const open = () => {
    analyticsInput.checked = allowed();
    dialog.showModal();
  };
  settings.addEventListener('click', open);
  (document.querySelector('.foot-legal') || document.querySelector('footer') || document.body).append(settings);
  document.body.append(banner, dialog);

  function update() {
    window['ga-disable-' + id] = !allowed();
    window.dispatchEvent(new Event('reparohub-consent'));
  }
  function save(choice) {
    try {
      localStorage.setItem(key, choice);
      if (localStorage.getItem(key) !== choice) throw new Error();
    } catch {
      // Not saved: deny in memory and stop every tool already running on this page.
      unsaved = 'rejected';
      update();
      banner.hidden = true;
      status.textContent = 'Não foi possível salvar sua escolha neste navegador. As estatísticas ficam desligadas nesta página.';
      if (!dialog.open) open();
      return;
    }
    unsaved = null;
    status.textContent = '';
    banner.hidden = true;
    if (dialog.open) dialog.close();
    update();
  }
  function handle(event) {
    const button = event.target instanceof Element ? event.target.closest('button[data-consent]') : null;
    if (!button) return;
    const action = button.dataset.consent;
    if (action === 'accept') save('accepted');
    if (action === 'reject') save('rejected');
    if (action === 'save') save(analyticsInput.checked ? 'accepted' : 'rejected');
    if (action === 'configure') open();
    if (action === 'close') dialog.close();
  }
  banner.addEventListener('click', handle);
  dialog.addEventListener('click', handle);
  window.addEventListener('storage', event => {
    if (event.key && event.key !== key) return;
    banner.hidden = ['accepted', 'rejected'].includes(read());
    update();
  });
  banner.hidden = ['accepted', 'rejected'].includes(read());
})();
