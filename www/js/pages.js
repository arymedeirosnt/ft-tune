/* Tema das páginas de conteúdo (termos e privacidade).
 *
 * O app tem o seu próprio módulo (js/main.js); estas páginas carregam só o
 * necessário: aplicar a escolha salva, alternar e manter o theme-color da barra
 * do navegador em sincronia. A aplicação inicial já acontece no <head> de cada
 * página, antes da primeira pintura.
 */

const KEY = 'fttune.theme';
const COLORS = { dark: '#08080A', light: '#F7F5F2' };

const root = document.documentElement;
const toggle = document.getElementById('theme-toggle');
const meta = document.querySelector('meta[name="theme-color"]');

function current() {
  return root.dataset.theme === 'light' ? 'light' : 'dark';
}

function apply(theme, { save = true } = {}) {
  if (theme === 'light') {
    root.dataset.theme = 'light';
  } else {
    delete root.dataset.theme;
  }

  if (meta) meta.setAttribute('content', COLORS[theme]);

  if (toggle) {
    const goingTo = theme === 'light' ? 'escuro' : 'claro';
    toggle.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
    toggle.setAttribute('aria-label', `Ativar tema ${goingTo}`);
    toggle.setAttribute('title', `Tema ${goingTo}`);
    toggle.classList.toggle('is-light', theme === 'light');
  }

  if (save) {
    try {
      localStorage.setItem(KEY, theme);
    } catch (error) {
      /* modo privado: a escolha vale só nesta visita */
    }
  }
}

apply(current(), { save: false });

toggle?.addEventListener('click', () => {
  apply(current() === 'light' ? 'dark' : 'light');
});
