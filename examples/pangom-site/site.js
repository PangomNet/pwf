import { applyPreferences, initDialogs, negotiateLanguage } from '../../dist/pwf.js';
import { applyStrings, dateAtUtcHour, initSpaceScene, initStage, loadFeed, pickLine } from '../../dist/addons/space-stage/space-stage.js';
import { LINES, STRINGS } from './strings.js';
import { addStylesheet, loadJson, loadSiteConfig, readSettings, safeStorage, writeSettings } from './site-config.js';

const SETTINGS = {
  lang: ['de', 'en'],
  scheme: ['original', 'light', 'dark', 'auto'],
  accent: ['red', 'blue', 'green', 'lime'],
  effects: ['full', 'calm', 'off']
};

const storage = safeStorage();
const stored = readSettings(storage);
const pick = (key, fallback) => (SETTINGS[key].includes(stored[key]) ? stored[key] : fallback);
const { language } = negotiateLanguage({
  available: SETTINGS.lang,
  requested: new URLSearchParams(location.search).get('hl') || '',
  stored: stored.lang,
  preferred: navigator.languages,
  fallback: 'en'
});
const settings = {
  lang: language,
  scheme: pick('scheme', 'original'),
  accent: pick('accent', 'red'),
  effects: pick('effects', 'full')
};

const root = document.documentElement;
const views = {
  stage: document.querySelector('[data-site-view="stage"]'),
  classic: document.querySelector('[data-site-view="classic"]')
};
const query = new URLSearchParams(location.search);
let view = query.get('view') === 'classic' ? 'classic' : 'stage';

const config = await loadSiteConfig();
addStylesheet(config.stylesheet);
const [overrideStrings, overrideLines] = await Promise.all([loadJson(config.strings), loadJson(config.lines)]);
const strings = (lang) => ({ ...STRINGS[lang], ...(overrideStrings?.[lang] || {}) });
const lines = (lang) => overrideLines?.[lang] || LINES[lang];

// The original design is dark on the stage and light as a classic website.
function applyDisplay() {
  const colorScheme = settings.scheme === 'original' ? (view === 'stage' ? 'dark' : 'light') : settings.scheme;
  root.dataset.pwfThemeVariant = settings.accent;
  applyPreferences({ colorScheme });
}
applyDisplay();

const now = () => dateAtUtcHour(query.get('demohour'));
const scene = initSpaceScene(document.querySelector('[data-site-scene]'), {
  intensity: settings.effects,
  now,
  observer: config.observer,
  globeCanvas: document.querySelector('[data-site-globe]'),
  globeTexture: config.globeTexture
});

initDialogs(document);

// Declared before the stage: a deep link reports its panel during setup.
let journalLoaded = '';
async function loadJournal() {
  if (journalLoaded === settings.lang) return;
  journalLoaded = settings.lang;
  const items = await loadFeed(document.querySelector('[data-site-feed]'), {
    url: config.feed,
    locale: settings.lang === 'en' ? 'en-GB' : 'de-DE',
    errorText: strings(settings.lang)['panel.journal.error']
  });
  if (!items) journalLoaded = '';
}

const stage = initStage(views.stage, {
  scene,
  onChange: (id) => {
    if (id === 'journal') loadJournal();
  }
});

const timeLine = () => {
  const time = now().toLocaleTimeString(settings.lang === 'en' ? 'en-GB' : 'de-DE', { hour: '2-digit', minute: '2-digit' });
  return settings.lang === 'en' ? `It's currently ${time}, in case you were wondering.` : `Es ist gerade ${time} Uhr, falls dich das interessiert.`;
};

function updateViewLabel() {
  const button = document.querySelector('#site-menu [data-site-switch]');
  button.textContent = strings(settings.lang)[view === 'classic' ? 'menu.toVoid' : 'menu.toSite'];
}

function applyLanguage() {
  root.lang = settings.lang;
  applyStrings(document.body, strings(settings.lang));
  document.querySelector('[data-site-splash]').textContent = pickLine(lines(settings.lang), { timeLine });
  updateViewLabel();
  if (stage.current()) {
    // The horizon repeats the orbit label, which has just been translated.
    const label = document.querySelector(`.pwf-orbit__item[href="#${stage.current()}"] .pwf-orbit__label`);
    document.querySelector('[data-pwf-stage-anchor-label]').textContent = label.textContent;
    if (stage.current() === 'journal') loadJournal();
  }
}

function setView(next, { updateUrl = true } = {}) {
  if (next === 'classic') stage.close();
  view = next;
  views.stage.hidden = view !== 'stage';
  views.classic.hidden = view !== 'classic';
  if (updateUrl) {
    const url = new URL(location.href);
    if (view === 'classic') url.searchParams.set('view', 'classic');
    else url.searchParams.delete('view');
    url.hash = '';
    history.pushState(null, '', url);
  }
  applyDisplay();
  updateViewLabel();
  if (view === 'stage') requestAnimationFrame(() => scene.refresh());
  window.scrollTo({ top: 0 });
}

addEventListener('popstate', () => {
  const next = new URLSearchParams(location.search).get('view') === 'classic' ? 'classic' : 'stage';
  if (next !== view) setView(next, { updateUrl: false });
});

document.addEventListener('click', (event) => {
  const control = event.target.closest('[data-site-switch]');
  if (!control) return;
  event.preventDefault();
  const target = control.dataset.siteSwitch;
  setView(target === 'toggle' ? (view === 'stage' ? 'classic' : 'stage') : target);
  document.getElementById('site-menu').close();
});

const languageSelect = document.querySelector('[data-site-lang]');
languageSelect.value = settings.lang;
languageSelect.addEventListener('change', () => {
  settings.lang = languageSelect.value;
  // A language in the address would otherwise win again after a reload.
  const address = new URL(location.href);
  if (address.searchParams.has('hl')) {
    address.searchParams.set('hl', settings.lang);
    history.replaceState(null, '', address);
  }
  writeSettings(storage, settings);
  applyLanguage();
});

document.querySelectorAll('[data-site-setting]').forEach((control) => {
  const key = control.dataset.siteSetting;
  control.value = settings[key];
  control.addEventListener('change', () => {
    settings[key] = control.value;
    writeSettings(storage, settings);
    if (key === 'effects') scene.setIntensity(settings.effects);
    else applyDisplay();
  });
});

document.querySelector('[data-site-shoot]').addEventListener('click', () => {
  document.getElementById('site-menu').close();
  setTimeout(() => scene.shoot(), 350);
});

// Overrides from the deployment: icons, addresses, and legal pages.
document.querySelectorAll('[data-site-icon]').forEach((slot) => {
  const source = config.icons[slot.dataset.siteIcon];
  if (!source) return;
  const image = new Image();
  image.className = slot.className;
  image.src = source;
  image.alt = '';
  slot.replaceWith(image);
});

function applyLinks() {
  document.querySelectorAll('[data-site-link]').forEach((link) => {
    const target = config.links[link.dataset.siteLink];
    if (!target) return;
    link.href = target;
    if (link.hasAttribute('data-site-link-text')) link.textContent = target.replace(/^mailto:/, '');
  });
}

document.querySelector('[data-site-compose]').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const mail = document.querySelector('[data-site-link="mail"]').getAttribute('href').split('?')[0];
  location.href = `${mail}?subject=${encodeURIComponent(form.elements.topic.value)}&body=${encodeURIComponent(form.elements.message.value)}`;
  form.reset();
  document.getElementById('site-compose').close();
});

document.querySelector('[data-site-year]').textContent = String(new Date().getFullYear());
document.querySelectorAll('[data-site-enhanced]').forEach((node) => { node.hidden = false; });
applyLanguage();
applyLinks();
setView(view, { updateUrl: false });
