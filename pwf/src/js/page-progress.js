/**
 * The accent line below the application header doubles as the page's loading
 * bar. While something loads, the part not yet reached is dimmed, so whatever
 * line the theme draws appears to fill up. With reduced motion the line simply
 * stays as it is. Importing this module has no side effects.
 */

const STEP_MS = 300;
const FINISH_MS = 350;
const GIVE_UP_MS = 10000;

/**
 * The timing of a progress bar, independent of any page.
 * @param {(value: number|null) => void} render value from 0 to 1, null when idle
 * @param {{ setTimeout: Function, clearTimeout: Function }} [timers]
 */
export function createProgress(render, timers = globalThis) {
  let running = 0;
  let value = null;
  let timer = 0;

  const show = (next) => {
    value = next;
    render(next);
  };
  const clear = () => timers.clearTimeout(timer);
  const trickle = () => {
    timer = timers.setTimeout(() => {
      // Ever smaller steps: the bar keeps moving but never claims to be done.
      show(value + (0.92 - value) * 0.12);
      trickle();
    }, STEP_MS);
  };

  return {
    /** Begin one task. Several tasks share the bar until all are done. */
    start() {
      running += 1;
      if (running > 1) return;
      clear();
      show(0.08);
      trickle();
    },
    /** Report real progress of the running task, from 0 to 1. */
    set(next) {
      if (!running) return;
      clear();
      show(Math.max(value, Math.min(0.99, Number(next) || 0)));
    },
    done() {
      if (!running) return;
      running -= 1;
      if (running) return;
      clear();
      show(1);
      timer = timers.setTimeout(() => show(null), FINISH_MS);
    },
    reset() {
      running = 0;
      clear();
      if (value !== null) show(null);
    },
    value: () => value
  };
}

/** Whether activating a link will load another page of this application. */
export function isPageNavigation(event, link, location) {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const target = link.getAttribute('target');
  if ((target && target !== '_self') || link.hasAttribute('download')) return false;
  let url;
  try {
    url = new URL(link.getAttribute('href') || '', location.href);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(url.protocol) || url.origin !== location.origin) return false;
  // A change of only the fragment stays on this page.
  return !(url.pathname === location.pathname && url.search === location.search && link.getAttribute('href').includes('#'));
}

/**
 * Drive the header line while the page loads and while the next one is on its
 * way. Without a header, or with reduced motion, nothing is shown.
 *
 * data-pwf-page-progress="off" on the root element turns it off.
 *
 * @param {Document} [root]
 * @param {{ header?: Element|null, navigation?: boolean }} [options]
 * @returns {{ start: () => void, set: (value: number) => void, done: () => void, destroy: () => void }}
 */
export function initPageProgress(root = document, { header = root.querySelector?.('.pwf-app__header'), navigation = true } = {}) {
  const view = root.defaultView || globalThis.window;
  const page = root.documentElement;
  let bar = null;

  const quiet = () => page.dataset.pwfPageProgress === 'off' || page.dataset.pwfMotion === 'reduce' ||
    (page.dataset.pwfMotion !== 'full' && Boolean(view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches));

  // Take over the thickness of the theme's line. Where a theme draws none, the
  // bar shows its own filled stroke instead of dimming the unreached part.
  const adapt = (node) => {
    const style = view.getComputedStyle?.(header);
    if (!style) return;
    const width = Number.parseFloat(style.borderBottomWidth) || 0;
    const clear = /^(transparent|rgba(d+, d+, d+, 0))$/.test(style.borderBottomColor);
    if (width && (!clear || style.backgroundImage !== 'none')) node.style.setProperty('--pwf-progress-height', `${width}px`);
    else node.setAttribute('data-pwf-progress-stroke', '');
  };

  const render = (value) => {
    if (!header) return;
    if (value === null || quiet()) {
      bar?.remove();
      bar = null;
      header.removeAttribute('data-pwf-progress');
      return;
    }
    if (!bar) {
      bar = root.createElement('span');
      bar.className = 'pwf-app__progress';
      bar.setAttribute('aria-hidden', 'true');
      adapt(bar);
      header.append(bar);
      header.setAttribute('data-pwf-progress', '');
      bar.style.setProperty('--pwf-load', '0');
      // Reading layout lets the first value animate instead of appearing.
      void bar.offsetWidth;
    }
    bar.style.setProperty('--pwf-load', String(value));
  };

  const progress = createProgress(render, view);
  let giveUp = 0;
  const leave = () => {
    progress.start();
    view.clearTimeout(giveUp);
    // A download or a canceled request never replaces the page.
    giveUp = view.setTimeout(() => progress.reset(), GIVE_UP_MS);
  };
  const onClick = (event) => {
    const link = event.target.closest?.('a[href]');
    if (link && isPageNavigation(event, link, view.location)) leave();
  };
  const onSubmit = (event) => {
    const method = String(event.submitter?.formMethod || event.target.method || '').toLowerCase();
    if (!event.defaultPrevented && method !== 'dialog' && !event.target.target) leave();
  };
  // Returning through the back button restores the page as it was left.
  const onPageShow = (event) => { if (event.persisted) progress.reset(); };
  const onLoad = () => progress.done();

  if (navigation) {
    // Listening on the window lets the application's own handlers cancel first.
    view.addEventListener('click', onClick);
    view.addEventListener('submit', onSubmit);
    view.addEventListener('pageshow', onPageShow);
  }
  if (root.readyState !== 'complete') {
    progress.start();
    view.addEventListener('load', onLoad, { once: true });
  }

  return {
    start: progress.start,
    set: progress.set,
    done: progress.done,
    destroy() {
      view.removeEventListener('click', onClick);
      view.removeEventListener('submit', onSubmit);
      view.removeEventListener('pageshow', onPageShow);
      view.removeEventListener('load', onLoad);
      view.clearTimeout(giveUp);
      progress.reset();
    }
  };
}
