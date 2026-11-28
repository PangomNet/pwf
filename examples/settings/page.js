import { applySettings, createSettingsStore, initSettingsPanels } from '../../dist/settings.js';
import { configFormat, loadConfig, CONFIG_FORMATS } from '../../dist/config.js';
import { initPageProgress } from '../../dist/page-progress.js';
import { initPreloader } from '../../dist/preloader.js';
import { language, localize, storage, t } from '../i18n/demo.js';
import { SHOWCASE_THEMES } from '../shell/themes.js';

localize();

const requested = new URLSearchParams(location.search).get('config');
const format = CONFIG_FORMATS.includes(requested) ? requested : 'json';
// A real application names its one file; the switch exists only for this demo.
const file = `./pwf.conf.${format}`;
const progress = initPageProgress(document);

const config = await loadConfig(file, { format: configFormat(file) });
const store = createSettingsStore({ config, storage, storageKey: 'pwf-settings-demo' });
const apply = (values) => applySettings(values, { themeBase: '../../dist/themes' });
apply(store.all());
store.subscribe(apply);

const preloaderElement = document.querySelector('[data-pwf-preloader]');
const preloader = initPreloader(document, {
  delay: config.values['preloader.delay'],
  minimum: config.values['preloader.minimum'],
  maximum: config.values['preloader.maximum']
});
if (!config.values['preloader.enabled']) preloaderElement.hidden = true;

await initSettingsPanels(document, {
  store,
  language,
  themes: SHOWCASE_THEMES.map((theme) => ({
    id: theme.id,
    name: t(theme.name),
    variants: theme.variants?.map((variant) => ({ id: variant.id, name: t(variant.name) }))
  }))
});

const status = document.querySelector('[data-demo-status]');
const quiet = () => document.documentElement.dataset.pwfMotion === 'reduce' ||
  (document.documentElement.dataset.pwfMotion !== 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches);

document.querySelector('[data-demo-progress]').addEventListener('click', () => {
  status.textContent = !store.get('progress.enabled')
    ? t('Der Ladebalken ist ausgeschaltet.')
    : quiet() ? t('Bei reduzierter Bewegung bleibt die Linie ruhig.') : '';
  progress.start();
  setTimeout(() => progress.set(0.7), 1200);
  setTimeout(() => progress.done(), 2400);
});

document.querySelector('[data-demo-preloader]').addEventListener('click', () => {
  preloader.show();
  setTimeout(() => preloader.hide(), 1800);
});

document.querySelectorAll('[data-demo-format]').forEach((link) => {
  if (link.dataset.demoFormat === format) link.setAttribute('aria-current', 'page');
  const address = new URL(link.href);
  const chosen = new URLSearchParams(location.search).get('hl');
  if (chosen) address.searchParams.set('hl', chosen);
  link.href = address.href;
});

document.querySelector('[data-demo-problems]').textContent = config.problems.join(' ');
const response = await fetch(file);
if (response.ok) document.querySelector('[data-demo-file]').textContent = await response.text();
