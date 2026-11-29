/**
 * Form fields for the settings visitors may change. Loaded on demand by
 * initSettingsPanels(). It uses only ordinary PWF form components, so it fits
 * into any page, with or without the application shell.
 */
import { SETTINGS } from './config.js';
import { variantName } from './theme-picker.js';

const LABELS = Object.freeze({
  en: { 'appearance.theme': 'Theme', 'appearance.themeVariant': 'Variation', 'appearance.colorScheme': 'Color scheme', 'appearance.contrast': 'Contrast', 'appearance.motion': 'Motion', 'appearance.scale': 'Scale', 'appearance.layout': 'Content width', 'progress.enabled': 'Show the loading bar', auto: 'Automatic', light: 'Light', dark: 'Dark', standard: 'Standard', more: 'More contrast', full: 'Full', reduce: 'Reduced', normal: 'Normal', wide: 'Wide', fluid: 'Fluid', reset: 'Reset to the defaults', none: 'There is nothing to set here.' },
  de: { 'appearance.theme': 'Theme', 'appearance.themeVariant': 'Variation', 'appearance.colorScheme': 'Farbschema', 'appearance.contrast': 'Kontrast', 'appearance.motion': 'Bewegung', 'appearance.scale': 'Skalierung', 'appearance.layout': 'Inhaltsbreite', 'progress.enabled': 'Ladebalken anzeigen', auto: 'Automatisch', light: 'Hell', dark: 'Dunkel', standard: 'Standard', more: 'Mehr Kontrast', full: 'Voll', reduce: 'Reduziert', normal: 'Normal', wide: 'Breit', fluid: 'Fluid', reset: 'Auf Vorgaben zurücksetzen', none: 'Hier gibt es nichts einzustellen.' }
});

let panels = 0;

/**
 * @param {HTMLElement} container its content is replaced
 * @param {object} options see initSettingsPanels(); only limits the settings
 * @returns {() => void} cleanup
 */
export function renderSettingsPanel(container, { store, language, themes = [], labels = {}, only = [] }) {
  const documentRef = container.ownerDocument;
  const code = String(language || documentRef.documentElement.lang || '').slice(0, 2).toLowerCase();
  const text = { ...(LABELS[code] || LABELS.en), ...labels };
  const prefix = `pwf-setting-${panels += 1}`;
  const keys = store.userSettings().filter((key) => !only.length || only.some((name) => key === name || key.startsWith(`${name}.`)));
  const element = (tag, className, content) => {
    const node = documentRef.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  };

  const choicesFor = (key) => {
    if (key === 'appearance.theme') return themes.map((theme) => [theme.id, theme.name]);
    if (key === 'appearance.themeVariant') {
      const theme = themes.find((item) => item.id === store.get('appearance.theme'));
      return (theme?.variants || []).map((variant) => [variant.id, variantName(variant, code)]);
    }
    return (SETTINGS[key].userValues || SETTINGS[key].values).map((value) => [value, text[value] || value]);
  };

  const fields = new Map();
  const form = element('div', 'pwf-stack');
  for (const key of keys) {
    const rule = SETTINGS[key];
    // Without a list of themes there is nothing to choose from.
    if (rule.type === 'name' && !themes.length) continue;
    const id = `${prefix}-${key.replace('.', '-')}`;
    let control;
    let field;
    if (rule.type === 'boolean') {
      field = element('label', 'pwf-choice');
      control = element('input');
      control.type = 'checkbox';
      field.append(control, element('span', '', text[key]));
    } else {
      field = element('label', 'pwf-field');
      if (rule.type === 'number') {
        control = element('input', 'pwf-range');
        Object.assign(control, { type: 'range', min: rule.min, max: rule.max, step: 0.05 });
      } else {
        control = element('select', 'pwf-select');
      }
      field.append(element('span', 'pwf-label', text[key]), control);
    }
    control.id = id;
    control.dataset.pwfSetting = key;
    fields.set(key, { field, control });
    form.append(field);
  }

  const sync = () => {
    for (const [key, { field, control }] of fields) {
      const value = store.get(key);
      if (control.type === 'checkbox') control.checked = value === true;
      else if (control.type === 'range') {
        control.value = String(value);
        control.setAttribute('aria-valuetext', `${Math.round(value * 100)} %`);
      } else {
        const choices = choicesFor(key);
        control.replaceChildren(...choices.map(([choiceValue, name]) => {
          const option = element('option', '', name);
          option.value = choiceValue;
          return option;
        }));
        control.value = choices.some(([choiceValue]) => choiceValue === value) ? value : choices[0]?.[0] ?? '';
        if (key === 'appearance.themeVariant') field.hidden = !choices.length;
      }
    }
  };

  // "change" rather than "input": scaling while dragging would move the slider.
  const onChange = (event) => {
    const key = event.target.dataset?.pwfSetting;
    if (!key) return;
    store.set(key, event.target.type === 'checkbox' ? event.target.checked : event.target.value);
  };
  const reset = element('button', 'pwf-button pwf-button--secondary', text.reset);
  reset.type = 'button';
  const onReset = () => store.reset();
  reset.addEventListener('click', onReset);
  form.addEventListener('change', onChange);

  if (fields.size) {
    const actions = element('div');
    actions.append(reset);
    form.append(actions);
    container.replaceChildren(form);
  } else {
    container.replaceChildren(element('p', 'pwf-hint', text.none));
  }
  sync();
  const unsubscribe = store.subscribe(sync);

  return () => {
    unsubscribe();
    reset.removeEventListener('click', onReset);
    form.removeEventListener('change', onChange);
    container.replaceChildren();
  };
}
