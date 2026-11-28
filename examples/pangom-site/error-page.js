/** Shared behavior of the 404 and 403 console pages. The kind comes from <body data-site-error>. */
import { applyPreferences, negotiateLanguage } from '../../dist/pwf.js';
import { initEscalation, initSpaceScene } from '../../dist/addons/space-stage/space-stage.js';
import { ERROR_STRINGS } from './error-strings.js';
import { addStylesheet, loadJson, loadSiteConfig, readSettings, safeStorage } from './site-config.js';

// Which product sent the visitor here: the host name first, because a server may
// show this page for another host without a redirect, then ?from=, then the referrer.
const PRODUCTS = {
  ona: { name: 'ONA', home: 'https://ona.pangom.net/', search: 'https://ona.pangom.net/?s=', orb: 3 },
  play: { name: 'PanPlay', home: 'https://play.pangom.net/', search: 'https://play.pangom.net/?s=', orb: 1 }
};

function detectProduct(query) {
  const fromHost = (host) => Object.keys(PRODUCTS).find((key) => host.startsWith(`${key}.`));
  const explicit = query.get('from');
  let referrer = '';
  try {
    referrer = document.referrer ? new URL(document.referrer).hostname : '';
  } catch { /* An unreadable referrer simply does not count. */ }
  return PRODUCTS[fromHost(location.hostname) || (Object.hasOwn(PRODUCTS, explicit) ? explicit : fromHost(referrer))] || null;
}

const kind = document.body.dataset.siteError;
const query = new URLSearchParams(location.search);
const product = detectProduct(query);
const triedPath = query.get('path') || location.pathname;
const settings = readSettings(safeStorage());
const { language: lang } = negotiateLanguage({
  available: ['de', 'en'], requested: query.get('hl') || '', stored: settings.lang, preferred: navigator.languages, fallback: 'en'
});

document.documentElement.lang = lang;
document.documentElement.dataset.pwfThemeVariant = settings.accent || 'red';
applyPreferences({ colorScheme: !settings.scheme || settings.scheme === 'original' ? 'dark' : settings.scheme });

const config = await loadSiteConfig();
addStylesheet(config.stylesheet);
const overrides = await loadJson(config.escalation);
const text = { ...ERROR_STRINGS[lang], ...(overrides?.[lang] || {}) };

initSpaceScene(document.querySelector('[data-site-scene]'), { intensity: settings.effects === 'off' ? 'off' : 'calm', stars: 90, shootingStars: false });

const $ = (name) => document.querySelector(`[data-site-error-part="${name}"]`);
const panel = document.querySelector('.pwf-console');
if (product) panel.style.setProperty('--pwf-console-accent', `var(--pwf-scene-color-${product.orb})`);

const copy = text[kind];
$('kicker').textContent = copy.kicker;
$('title').textContent = copy.title;

// The message may emphasize the product; the attempted path is inserted as text.
const message = product ? copy.bodyProduct : copy.body;
const body = $('body');
body.replaceChildren(...message.split(/(\{path\}|\{product\})/).map((piece) => {
  if (piece !== '{path}' && piece !== '{product}') return document.createTextNode(piece);
  const node = document.createElement(piece === '{path}' ? 'code' : 'strong');
  node.textContent = piece === '{path}' ? triedPath : product.name;
  return node;
}));

const ok = $('ok');
ok.textContent = product ? copy.okProduct.replace('{product}', product.name) : copy.ok;
ok.href = product ? product.home : './';

const search = $('search');
if (search && product) {
  search.textContent = copy.search.replace('{product}', product.name);
  search.href = product.search + encodeURIComponent(triedPath.replace(/^\/+|\/+$/g, '').split('/').pop() || '');
  search.hidden = false;
}

// Browsers usually block sound before the first interaction; that is accepted.
if (kind === 'notFound' && config.errorSound) {
  const sound = new Audio(config.errorSound);
  sound.volume = 0.6;
  sound.play().catch(() => {});
}

const halt = document.querySelector('.pwf-halt');

function showHalt() {
  panel.hidden = true;
  const part = (className, value) => {
    const node = document.createElement('div');
    node.className = className;
    node.textContent = value;
    return node;
  };
  halt.replaceChildren(
    part('', text.halt.intro),
    part('pwf-halt__stop', text.halt.stop),
    part('', text.halt.dump),
    part('pwf-halt__footer', text.halt.footer)
  );
  halt.hidden = false;
  halt.tabIndex = -1;
  halt.focus();
  const reset = () => location.reload();
  // The press that opened this screen must not close it again.
  setTimeout(() => {
    halt.addEventListener('click', reset, { once: true });
    document.addEventListener('keydown', reset, { once: true });
  }, 300);
}

const escalate = $('escalate');
if (escalate) {
  escalate.textContent = copy.escalate;
  escalate.hidden = false;
  initEscalation(escalate, {
    steps: text.steps,
    finalLabel: copy.escalateFinal,
    onStep: (step) => {
      $('kicker').textContent = step.kicker;
      $('title').textContent = step.title;
      body.textContent = step.body;
    },
    onExhausted: showHalt
  });
}

document.addEventListener('keydown', (event) => {
  if (halt && !halt.hidden) return;
  // Enter on a focused button or link keeps its own meaning.
  if (event.key === 'Escape' || (event.key === 'Enter' && !event.target.closest?.('a, button'))) ok.click();
});
