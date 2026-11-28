/**
 * Control a full-page preloader. The stylesheet already shows it after a short
 * delay and gives it up after a maximum time, so a failed script can never lock
 * a page. This module takes it away as soon as the page is ready.
 */

/**
 * @param {HTMLElement} element a .pwf-preloader
 * @param {{ delay?: number, minimum?: number, maximum?: number }} [options]
 *   delay: how long loading may take before it appears; minimum: how long it
 *   stays once visible, against flicker; maximum: when it gives up. In ms.
 */
export function createPreloader(element, { delay = 150, minimum = 0, maximum = 8000 } = {}) {
  const view = element.ownerDocument.defaultView;
  element.style.setProperty('--pwf-preloader-delay', `${delay}ms`);
  element.style.setProperty('--pwf-preloader-maximum', `${maximum}ms`);
  let shownAt = view.performance.now();
  let timer = 0;

  const isVisible = () => !element.hidden && view.getComputedStyle(element).visibility === 'visible';
  const remove = () => {
    element.hidden = true;
    element.removeAttribute('data-pwf-preloader-done');
  };

  return {
    show() {
      view.clearTimeout(timer);
      element.removeAttribute('data-pwf-preloader-done');
      element.hidden = true;
      // Showing it again restarts the delay and the give-up time.
      void element.offsetWidth;
      element.hidden = false;
      shownAt = view.performance.now();
    },
    hide() {
      view.clearTimeout(timer);
      if (!isVisible()) {
        remove();
        return;
      }
      const visibleFor = view.performance.now() - shownAt - delay;
      timer = view.setTimeout(() => {
        element.setAttribute('data-pwf-preloader-done', '');
        timer = view.setTimeout(remove, 300);
      }, Math.max(0, minimum - visibleFor));
    }
  };
}

/**
 * Take the page's preloader away once the page has loaded, or once a promise of
 * the application settles, whether it succeeds or not.
 *
 * @param {Document} [root]
 * @param {{ ready?: Promise<unknown>, delay?: number, minimum?: number, maximum?: number }} [options]
 * @returns {ReturnType<typeof createPreloader>|null}
 */
export function initPreloader(root = document, { ready, ...options } = {}) {
  const element = root.querySelector('[data-pwf-preloader]');
  if (!element) return null;
  const preloader = createPreloader(element, options);
  const loaded = ready || new Promise((resolve) => {
    if (root.readyState === 'complete') resolve();
    else root.defaultView.addEventListener('load', resolve, { once: true });
  });
  Promise.allSettled([loaded]).then(() => preloader.hide());
  return preloader;
}
