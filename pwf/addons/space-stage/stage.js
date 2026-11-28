/**
 * The stage turns an ordinary page with several sections into one screen: a hero
 * with an orbit menu, one panel at a time, and a horizon that carries the color
 * of the open panel. Without JavaScript every section simply follows the hero.
 *
 * Markup contract (see docs/space-stage.md):
 *   [data-pwf-stage]              the root
 *   [data-pwf-stage-hero]         shown while no panel is open
 *   [data-pwf-stage-panel][id]    the sections
 *   a.pwf-orbit__item[href="#id"] the menu entry of a section
 *   [data-pwf-stage-close]        returns to the hero
 *   [data-pwf-stage-anchor]       optional horizon link while a panel is open
 */

const TILT_LIMIT = 18;

/** Translate a pointer movement into the tilt of the stage, in degrees. */
export function tiltFor(dx, dy) {
  const limit = (value) => Math.max(-TILT_LIMIT, Math.min(TILT_LIMIT, value));
  return { x: limit(-dy / 12), y: limit(dx / 12) };
}

/** The panel id named by a location hash, or '' when it names none. */
export function panelFromHash(hash, ids) {
  let id = String(hash || '').replace(/^#/, '');
  try {
    id = decodeURIComponent(id);
  } catch {
    return '';
  }
  return ids.includes(id) ? id : '';
}

const isTyping = (node) => Boolean(node?.closest?.('input, textarea, select, [contenteditable="true"]'));

/**
 * @param {HTMLElement} root
 * @param {object} [options]
 * @param {{ warp?: () => void }|null} [options.scene]
 * @param {boolean} [options.keyboard] Escape closes a panel; 1-9 open orbit entries
 * @param {boolean} [options.tilt] dragging the hero tilts it
 * @param {(id: string) => void} [options.onChange]
 * @returns {{ open: (id: string) => void, close: () => void, current: () => string, destroy: () => void }}
 */
export function initStage(root, { scene = null, keyboard = true, tilt = true, onChange = () => {} } = {}) {
  if (!root) throw new TypeError('initStage requires a stage element.');
  const documentRef = root.ownerDocument;
  const view = documentRef.defaultView;
  const page = documentRef.documentElement;
  const hero = root.querySelector('[data-pwf-stage-hero]');
  const anchor = root.querySelector('[data-pwf-stage-anchor]');
  const panels = [...root.querySelectorAll('[data-pwf-stage-panel][id]')];
  const ids = panels.map((panel) => panel.id);
  const orbitItems = () => [...root.querySelectorAll('.pwf-orbit__item[href^="#"]')];
  const itemFor = (id) => orbitItems().find((item) => item.getAttribute('href') === `#${id}`);
  const isActive = () => !root.closest('[hidden]');
  let current = '';

  const motionReduced = () => page.dataset.pwfMotion === 'reduce' ||
    (page.dataset.pwfMotion !== 'full' && Boolean(view.matchMedia?.('(prefers-reduced-motion: reduce)').matches));

  function paintAnchor(id) {
    if (!anchor) return;
    anchor.classList.toggle('is-active', Boolean(id));
    anchor.tabIndex = id ? 0 : -1;
    anchor.setAttribute('aria-hidden', String(!id));
    if (!id) return;
    const item = itemFor(id);
    const label = item?.querySelector('.pwf-orbit__label')?.textContent.trim() || id;
    anchor.style.setProperty('--pwf-orb-color', item ? view.getComputedStyle(item).getPropertyValue('--pwf-orb-color') : '');
    const text = anchor.querySelector('[data-pwf-stage-anchor-label]');
    if (text) text.textContent = label;
  }

  function show(id, { focus = true } = {}) {
    const previous = current;
    current = id;
    panels.forEach((panel) => {
      const selected = panel.id === id;
      panel.hidden = !selected;
      panel.classList.remove('is-shown');
    });
    root.toggleAttribute('data-pwf-stage-open', Boolean(id));
    if (hero) hero.inert = Boolean(id);
    orbitItems().forEach((item) => {
      if (item.getAttribute('href') === `#${id}`) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
    paintAnchor(id);
    const panel = panels.find((candidate) => candidate.id === id);
    if (panel) {
      // Reading the layout starts the entrance from the hidden state, also in a
      // background tab where animation frames are paused.
      void panel.offsetWidth;
      panel.classList.add('is-shown');
    }
    if (id !== previous) {
      view.scrollTo({ top: 0, behavior: 'instant' });
      if (focus) {
        const target = panel ? panel.querySelector('h1, h2') : itemFor(previous);
        if (panel && target && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target?.focus({ preventScroll: true });
      }
      if (id) scene?.warp?.();
      onChange(id);
    }
  }

  // A fragment navigation fires both popstate and hashchange; act only once.
  const sync = () => {
    const id = panelFromHash(view.location.hash, ids);
    if (isActive() && id !== current) show(id);
  };

  function open(id) {
    if (!ids.includes(id)) return;
    if (view.location.hash === `#${id}`) sync();
    else view.location.hash = id;
  }

  function close() {
    if (view.location.hash) view.history.pushState(null, '', view.location.pathname + view.location.search);
    sync();
  }

  const onClick = (event) => {
    if (!event.target.closest?.('[data-pwf-stage-close]') && !event.target.closest?.('[data-pwf-stage-anchor]')) return;
    event.preventDefault();
    close();
  };

  const onKeyDown = (event) => {
    if (!keyboard || !isActive() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (documentRef.querySelector('dialog[open]') || isTyping(event.target)) return;
    if (event.key === 'Escape' && current) {
      close();
    } else if (/^[1-9]$/.test(event.key)) {
      const item = orbitItems()[Number(event.key) - 1];
      if (item) open(item.getAttribute('href').slice(1));
    }
  };

  // Dragging is purely playful: it tilts the hero, which springs back.
  let drag = null;
  const setTilt = (x, y) => {
    root.style.setProperty('--pwf-tilt-x', `${x}deg`);
    root.style.setProperty('--pwf-tilt-y', `${y}deg`);
  };
  const onPointerDown = (event) => {
    if (!tilt || current || motionReduced() || event.button > 0) return;
    if (!event.target.closest?.('.pwf-stage__world') || event.target.closest('a, button, input, select, textarea')) return;
    drag = { x: event.clientX, y: event.clientY };
    root.classList.add('is-dragging');
  };
  const onPointerMove = (event) => {
    if (!drag) return;
    const angles = tiltFor(event.clientX - drag.x, event.clientY - drag.y);
    setTilt(angles.x, angles.y);
  };
  const onPointerUp = () => {
    if (!drag) return;
    drag = null;
    root.classList.remove('is-dragging');
    setTilt(0, 0);
  };

  const onHashChange = () => sync();
  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onPointerDown);
  view.addEventListener('pointermove', onPointerMove);
  view.addEventListener('pointerup', onPointerUp);
  view.addEventListener('pointercancel', onPointerUp);
  view.addEventListener('hashchange', onHashChange);
  view.addEventListener('popstate', onHashChange);
  documentRef.addEventListener('keydown', onKeyDown);

  root.setAttribute('data-pwf-stage-ready', '');
  // A deep link opens its panel without moving focus on page load.
  show(panelFromHash(view.location.hash, ids), { focus: false });

  return {
    open,
    close,
    current: () => current,
    destroy() {
      root.removeEventListener('click', onClick);
      root.removeEventListener('pointerdown', onPointerDown);
      view.removeEventListener('pointermove', onPointerMove);
      view.removeEventListener('pointerup', onPointerUp);
      view.removeEventListener('pointercancel', onPointerUp);
      view.removeEventListener('hashchange', onHashChange);
      view.removeEventListener('popstate', onHashChange);
      documentRef.removeEventListener('keydown', onKeyDown);
      root.removeAttribute('data-pwf-stage-ready');
      root.removeAttribute('data-pwf-stage-open');
      if (hero) hero.inert = false;
      panels.forEach((panel) => { panel.hidden = false; });
    }
  };
}
