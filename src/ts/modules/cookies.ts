/**
 * Aviso de cookies (padrão da agência): a medição roda desde a primeira visita e o aviso
 * fica até o visitante escolher. "Recusar" guarda a recusa, apaga os cookies de medição e
 * recarrega a página se a tag já estava carregada; enquanto houver recusa guardada, a tag não carrega.
 */
export const CONSENT_KEY = 'ventura-cookie-consent';
type Choice = 'accepted' | 'denied';

const read = (): Choice | null => {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'accepted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
};
/** true só se a escolha realmente ficou guardada (localStorage pode estar bloqueado) */
const write = (v: Choice): boolean => {
  try {
    localStorage.setItem(CONSENT_KEY, v);
    return localStorage.getItem(CONSENT_KEY) === v;
  } catch {
    return false;
  }
};

export const isDenied = () => read() === 'denied';

const TRACKING = /^(_ga.*|_gid|_gat.*|_gcl.*|_gac.*|_fbp|_fbc)$/;

/** Apaga os cookies de medição no host e em cada domínio pai (a.b.c.d → .b.c.d, .c.d, .d) */
function clearTrackingCookies() {
  const parts = location.hostname.split('.');
  const domains = [undefined as string | undefined];
  for (let i = 0; i < parts.length - 1; i++) domains.push(`.${parts.slice(i).join('.')}`, parts.slice(i).join('.'));
  for (const raw of document.cookie.split(';')) {
    const name = raw.split('=')[0].trim();
    if (!TRACKING.test(name)) continue;
    for (const d of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`;
    }
  }
}

/**
 * @param isLoaded diz se a tag já foi carregada nesta página
 * @param loadNow carrega a tag na hora (aceitar depois de recusar, sem recarregar)
 */
export function initCookies(isLoaded: () => boolean, loadNow: () => void) {
  const box = document.querySelector<HTMLElement>('[data-cookie]');
  if (!box) return;
  const show = () => { box.hidden = false; requestAnimationFrame(() => box.classList.add('is-in')); };
  const hide = () => { box.hidden = true; box.classList.remove('is-in'); };

  if (!read()) show();

  box.querySelector('[data-cookie-accept]')?.addEventListener('click', () => {
    const wasDenied = isDenied();
    write('accepted');
    hide();
    if (wasDenied) loadNow();
  });
  box.querySelector('[data-cookie-deny]')?.addEventListener('click', () => {
    const saved = write('denied');
    clearTrackingCookies();
    hide();
    if (saved && isLoaded()) location.reload();
  });
}
