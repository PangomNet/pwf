import { initDismissibles, showToast } from '../../dist/pwf.js';
import { initMediaPlayers } from '../../dist/addons/media-player/media-player.js';
import './shell.js';
import { t } from '../i18n/demo.js';
import { MOTION_GROUPS, clearMotion, playMotion } from '../../dist/addons/motion-library/motion-library.js';

initMediaPlayers(document);
initDismissibles(document);

const themePreviews = [...document.querySelectorAll('[data-showcase-theme]')];

function syncThemePreviews(themeId = document.documentElement.dataset.pwfTheme) {
  themePreviews.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.showcaseTheme === themeId));
  });
}

themePreviews.forEach((button) => {
  button.addEventListener('click', () => {
    const control = document.querySelector('[data-shell-theme]');
    if (!control) return;
    control.value = button.dataset.showcaseTheme;
    control.dispatchEvent(new Event('change', { bubbles: true }));
  });
});

document.documentElement.addEventListener('pwf:theme-change', (event) => {
  syncThemePreviews(event.detail.id);
});
syncThemePreviews();

document.querySelectorAll('[data-showcase-toast]').forEach((button) => {
  button.addEventListener('click', () => {
    showToast(t('Die Benachrichtigung wurde als unabhängiges Modul geladen.'));
  });
});

// Replaying restarts CSS animations by removing them for one frame.
document.querySelector('[data-showcase-replay]')?.addEventListener('click', () => {
  const items = [...document.querySelectorAll('[data-showcase-motion] > .pwf-motion')];
  items.forEach((item) => { item.style.animation = 'none'; });
  requestAnimationFrame(() => requestAnimationFrame(() => items.forEach((item) => { item.style.animation = ''; })));
});

document.querySelector('[data-showcase-header-tint]')?.addEventListener('change', (event) => {
  const header = document.querySelector('.pwf-app__header');
  if (event.target.value) header.dataset.pwfTint = event.target.value;
  else delete header.dataset.pwfTint;
});

// Motion library gallery.
const fxList = document.querySelector('[data-showcase-fx-list]');
const fxTarget = document.querySelector('[data-showcase-fx-target]');
if (fxList && fxTarget) {
  const fxName = document.querySelector('[data-showcase-fx-name]');
  const fxStatus = document.querySelector('[data-showcase-fx-status]');
  const fxAll = document.querySelector('[data-showcase-fx-all]');
  const effects = MOTION_GROUPS.flatMap((group) => group.effects);
  let run = 0;
  const play = async (effect) => {
    fxName.textContent = effect.name;
    await playMotion(fxTarget, effect.name);
  };
  // After an exit effect the box comes back so the next one can be seen.
  const restore = (effect, token) => {
    if (effect.exit) window.setTimeout(() => { if (token === run) clearMotion(fxTarget); }, 600);
  };
  MOTION_GROUPS.forEach((group) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'showcase-motion-group';
    const heading = document.createElement('h3');
    heading.textContent = t(group.title);
    const buttons = document.createElement('div');
    buttons.className = 'pwf-cluster';
    group.effects.forEach((effect) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pwf-button pwf-button--secondary';
      button.textContent = effect.name;
      button.addEventListener('click', async () => {
        const token = ++run;
        fxAll.setAttribute('aria-pressed', 'false');
        await play(effect);
        restore(effect, token);
      });
      buttons.append(button);
    });
    wrapper.append(heading, buttons);
    fxList.append(wrapper);
  });
  // A sequence is long-running movement, so the same button stops it.
  fxAll.addEventListener('click', async () => {
    const start = fxAll.getAttribute('aria-pressed') !== 'true';
    const token = ++run;
    fxAll.setAttribute('aria-pressed', String(start));
    if (!start) { clearMotion(fxTarget); fxStatus.textContent = t('Angehalten.'); return; }
    for (const [index, effect] of effects.entries()) {
      if (token !== run) return;
      fxStatus.textContent = t('{number} von {total}', { number: index + 1, total: effects.length });
      await play(effect);
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }
    fxAll.setAttribute('aria-pressed', 'false');
    clearMotion(fxTarget);
  });
}
