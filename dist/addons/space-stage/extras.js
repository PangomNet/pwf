/** Small helpers of a playful site: rotating taglines, translations, and an escalating "no". */

/**
 * Pick one line from a pool. Now and then the optional timeLine is used instead.
 * @param {string[]} pool
 * @param {{ timeLine?: () => string, timeChance?: number, random?: () => number }} [options]
 */
export function pickLine(pool, { timeLine = null, timeChance = 0.06, random = Math.random } = {}) {
  if (timeLine && random() < timeChance) return timeLine();
  if (!pool?.length) return '';
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

/**
 * Replace the text of elements marked data-pwf-i18n="key", and the accessible
 * name of elements marked data-pwf-i18n-label="key". Elements without a
 * translation keep the text from the markup.
 */
export function applyStrings(root, strings = {}) {
  const lookup = (key) => (Object.hasOwn(strings, key) ? String(strings[key]) : null);
  root.querySelectorAll('[data-pwf-i18n]').forEach((node) => {
    const text = lookup(node.getAttribute('data-pwf-i18n'));
    if (text !== null) node.textContent = text;
  });
  root.querySelectorAll('[data-pwf-i18n-label]').forEach((node) => {
    const text = lookup(node.getAttribute('data-pwf-i18n-label'));
    if (text !== null) node.setAttribute('aria-label', text);
  });
}

/**
 * Tell a story one button press at a time.
 *
 * @param {HTMLElement} button
 * @param {object} options
 * @param {Array<object>} options.steps passed to onStep in order
 * @param {(step: object, number: number) => void} options.onStep
 * @param {() => void} [options.onExhausted] called by the press after the last step
 * @param {string} [options.finalLabel] button text once only the finale is left
 * @returns {() => void} cleanup
 */
export function initEscalation(button, { steps, onStep, onExhausted = () => {}, finalLabel = '' }) {
  let next = 0;
  const onClick = (event) => {
    event.preventDefault();
    if (next >= steps.length) {
      onExhausted();
      return;
    }
    onStep(steps[next], next + 1);
    next += 1;
    if (next === steps.length && finalLabel) button.textContent = finalLabel;
  };
  button.addEventListener('click', onClick);
  return () => button.removeEventListener('click', onClick);
}
