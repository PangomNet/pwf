import { getThemeVariant, initDialogs, initForms, initPageProgress } from '../../dist/pwf.js';
import { localize, t } from '../i18n/demo.js';
import { SHOWCASE_THEMES } from '../shell/themes.js';

localize();
initPageProgress(document);
initDialogs(document);

// ?theme= and ?variant= preview the fields in any theme.
const theme = SHOWCASE_THEMES.find((item) => item.id === new URLSearchParams(location.search).get('theme'));
if (theme) {
  const link = document.querySelector('link[data-pwf-theme-style]');
  link.href = theme.styles[0];
  document.documentElement.dataset.pwfTheme = theme.id;
  const variant = getThemeVariant(theme, new URLSearchParams(location.search).get('variant'));
  if (variant) document.documentElement.dataset.pwfThemeVariant = variant;
}

// Stands in for a server: a short delay and a fixed list.
const STOPS = ['Bahnhof', 'Marktplatz', 'Hafen', 'Schulzentrum', 'Krankenhaus', 'Rathaus', 'Strandbad', 'Gewerbegebiet', 'Mühlenweg', 'Kirchstraße'];
const loadStops = (query, { signal }) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => resolve(STOPS
    .filter((name) => t(name).toLowerCase().includes(query.trim().toLowerCase()))
    .map((name) => ({ value: name, label: t(name) }))), 500);
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(new DOMException('aborted', 'AbortError'));
  });
});

initForms(document, { configure: (element) => (element.hasAttribute('data-demo-load') ? { load: loadStops } : undefined) });

const result = document.querySelector('[data-demo-result]');
document.querySelector('[data-demo-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  const lines = [...new FormData(event.target)].map(([name, value]) => `${name} = ${value instanceof File ? value.name || '—' : value}`);
  result.textContent = lines.join('\n');
});
document.querySelector('[data-demo-form]').addEventListener('reset', () => { result.textContent = '—'; });
