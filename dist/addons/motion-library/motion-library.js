/**
 * PWF Motion Library add-on. Importing it has no side effects.
 * The stylesheet works on its own; this module lists the effects and replays them.
 */
export const MOTION_GROUPS = Object.freeze([{"id":"attention","title":"Aufmerksamkeit","effects":[{"name":"bounce","exit":false},{"name":"flash","exit":false},{"name":"pulse","exit":false},{"name":"rubber-band","exit":false},{"name":"shake-x","exit":false},{"name":"shake-y","exit":false},{"name":"head-shake","exit":false},{"name":"swing","exit":false},{"name":"tada","exit":false},{"name":"wobble","exit":false},{"name":"jello","exit":false},{"name":"heart-beat","exit":false}]},{"id":"back-in","title":"Anlauf: herein","effects":[{"name":"back-in-down","exit":false},{"name":"back-in-left","exit":false},{"name":"back-in-right","exit":false},{"name":"back-in-up","exit":false}]},{"id":"back-out","title":"Anlauf: hinaus","effects":[{"name":"back-out-down","exit":true},{"name":"back-out-left","exit":true},{"name":"back-out-right","exit":true},{"name":"back-out-up","exit":true}]},{"id":"bounce-in","title":"Hüpfen: herein","effects":[{"name":"bounce-in","exit":false},{"name":"bounce-in-down","exit":false},{"name":"bounce-in-left","exit":false},{"name":"bounce-in-right","exit":false},{"name":"bounce-in-up","exit":false}]},{"id":"bounce-out","title":"Hüpfen: hinaus","effects":[{"name":"bounce-out","exit":true},{"name":"bounce-out-down","exit":true},{"name":"bounce-out-left","exit":true},{"name":"bounce-out-right","exit":true},{"name":"bounce-out-up","exit":true}]},{"id":"fade-in","title":"Einblenden","effects":[{"name":"fade-in","exit":false},{"name":"fade-in-down","exit":false},{"name":"fade-in-down-big","exit":false},{"name":"fade-in-left","exit":false},{"name":"fade-in-left-big","exit":false},{"name":"fade-in-right","exit":false},{"name":"fade-in-right-big","exit":false},{"name":"fade-in-up","exit":false},{"name":"fade-in-up-big","exit":false},{"name":"fade-in-top-left","exit":false},{"name":"fade-in-top-right","exit":false},{"name":"fade-in-bottom-left","exit":false},{"name":"fade-in-bottom-right","exit":false}]},{"id":"fade-out","title":"Ausblenden","effects":[{"name":"fade-out","exit":true},{"name":"fade-out-down","exit":true},{"name":"fade-out-down-big","exit":true},{"name":"fade-out-left","exit":true},{"name":"fade-out-left-big","exit":true},{"name":"fade-out-right","exit":true},{"name":"fade-out-right-big","exit":true},{"name":"fade-out-up","exit":true},{"name":"fade-out-up-big","exit":true},{"name":"fade-out-top-left","exit":true},{"name":"fade-out-top-right","exit":true},{"name":"fade-out-bottom-left","exit":true},{"name":"fade-out-bottom-right","exit":true}]},{"id":"flip","title":"Drehkarten","effects":[{"name":"flip","exit":false},{"name":"flip-in-x","exit":false},{"name":"flip-out-x","exit":true},{"name":"flip-in-y","exit":false},{"name":"flip-out-y","exit":true}]},{"id":"light-speed","title":"Lichtgeschwindigkeit","effects":[{"name":"light-speed-in-right","exit":false},{"name":"light-speed-out-right","exit":true},{"name":"light-speed-in-left","exit":false},{"name":"light-speed-out-left","exit":true}]},{"id":"rotate-in","title":"Rotieren: herein","effects":[{"name":"rotate-in","exit":false},{"name":"rotate-in-down-left","exit":false},{"name":"rotate-in-down-right","exit":false},{"name":"rotate-in-up-left","exit":false},{"name":"rotate-in-up-right","exit":false}]},{"id":"rotate-out","title":"Rotieren: hinaus","effects":[{"name":"rotate-out","exit":true},{"name":"rotate-out-down-left","exit":true},{"name":"rotate-out-down-right","exit":true},{"name":"rotate-out-up-left","exit":true},{"name":"rotate-out-up-right","exit":true}]},{"id":"special","title":"Spezial","effects":[{"name":"hinge","exit":true},{"name":"jack-in-the-box","exit":false},{"name":"roll-in","exit":false},{"name":"roll-out","exit":true}]},{"id":"zoom-in","title":"Zoom: herein","effects":[{"name":"zoom-in","exit":false},{"name":"zoom-in-down","exit":false},{"name":"zoom-in-left","exit":false},{"name":"zoom-in-right","exit":false},{"name":"zoom-in-up","exit":false}]},{"id":"zoom-out","title":"Zoom: hinaus","effects":[{"name":"zoom-out","exit":true},{"name":"zoom-out-down","exit":true},{"name":"zoom-out-left","exit":true},{"name":"zoom-out-right","exit":true},{"name":"zoom-out-up","exit":true}]},{"id":"slide-in","title":"Gleiten: herein","effects":[{"name":"slide-in-down","exit":false},{"name":"slide-in-left","exit":false},{"name":"slide-in-right","exit":false},{"name":"slide-in-up","exit":false}]},{"id":"slide-out","title":"Gleiten: hinaus","effects":[{"name":"slide-out-down","exit":true},{"name":"slide-out-left","exit":true},{"name":"slide-out-right","exit":true},{"name":"slide-out-up","exit":true}]}]);

const NAMES = new Set(MOTION_GROUPS.flatMap((group) => group.effects.map((effect) => effect.name)));
const CLASS_PREFIX = 'pwf-fx--';

/** Remove any library effect from an element. */
export function clearMotion(element) {
  [...element.classList].filter((name) => name.startsWith(CLASS_PREFIX)).forEach((name) => element.classList.remove(name));
  element.classList.remove('pwf-motion');
}

/**
 * Play one effect from the start.
 * @param {Element} element
 * @param {string} name effect name such as "tada"
 * @returns {Promise<void>} settles when the animation ends, is replaced or
 *   canceled, or right away when no animation runs (for example on a hidden element)
 */
export function playMotion(element, name) {
  if (!NAMES.has(name)) return Promise.reject(new RangeError(`Unknown PWF motion effect: ${name}`));
  clearMotion(element);
  // Reading layout restarts a CSS animation that was just removed.
  void element.offsetWidth;
  element.classList.add('pwf-motion', CLASS_PREFIX + name);
  if (typeof element.getAnimations === 'function') {
    // Waiting for events alone would never end without a running animation.
    const running = element.getAnimations().filter((animation) => animation.animationName === `pwf-fx-${name}`);
    return Promise.allSettled(running.map((animation) => animation.finished)).then(() => {});
  }
  return new Promise((resolve) => {
    const done = (event) => {
      if (event.target !== element) return;
      element.removeEventListener('animationend', done);
      element.removeEventListener('animationcancel', done);
      resolve();
    };
    element.addEventListener('animationend', done);
    element.addEventListener('animationcancel', done);
  });
}
