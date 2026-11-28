/** Enhance the marked form fields of a page. Unmarked fields stay exactly as they are. */
import { createCombobox } from './combobox.js';
import { createDateField } from './date-field.js';
import { createNumberField } from './number-field.js';
import { createFileDrop } from './file-drop.js';
import { createValidation } from './form-validation.js';

const FIELDS = [
  ['select[data-pwf-combobox]', createCombobox],
  ['input[type="date"][data-pwf-date]', createDateField],
  ['input[type="number"][data-pwf-number]', createNumberField],
  ['input[type="file"][data-pwf-file-drop]', createFileDrop],
  // Last: validation places its messages next to the finished fields.
  ['form[data-pwf-validate]', createValidation]
];

const instances = new WeakMap();

/**
 * @param {Document|Element} [root]
 * @param {{ configure?: (element: Element) => object|undefined }} [options]
 *   configure returns the options of one field, for example a load function
 * @returns {{ get: (element: Element) => object|undefined, destroy: () => void }}
 */
export function initForms(root = document, { configure = () => undefined } = {}) {
  const created = [];
  for (const [selector, create] of FIELDS) {
    for (const node of root.querySelectorAll(selector)) {
      // Calling initForms twice never enhances a field twice.
      if (instances.has(node)) continue;
      const instance = create(node, configure(node) || {});
      instances.set(node, instance);
      created.push([node, instance]);
    }
  }
  return {
    get: (node) => instances.get(node),
    destroy() {
      created.splice(0).reverse().forEach(([node, instance]) => {
        instance.destroy();
        instances.delete(node);
      });
    }
  };
}
