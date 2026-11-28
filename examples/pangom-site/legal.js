/** The placeholder legal pages in German and English. */
import { createTranslator, detectLanguage, languageAddress, translateDocument } from '../../dist/language.js';
import { readSettings, safeStorage } from './site-config.js';

export const ENGLISH = Object.freeze({
  'Impressum — Pangom': 'Imprint — Pangom', 'Datenschutz — Pangom': 'Privacy policy — Pangom',
  '← zur Startseite': '← to the start page', 'Impressum': 'Imprint', 'Datenschutz': 'Privacy policy', 'Rechtliches': 'Legal',
  'Platzhalter.': 'Placeholder.',
  'Das Beispiel enthält bewusst keine Rechtstexte und keine persönlichen Angaben.': 'The example deliberately contains no legal text and no personal data.',
  'Beim Übertragen auf eine echte Website kommen hier die eigenen Pflichtangaben hin.': 'When you move this to a real website, your own mandatory information belongs here.',
  'Hinweis für die eigene Erklärung: Das Beispiel merkt sich Sprache und Darstellung im lokalen Speicher des Browsers (Schlüssel pwf.pangom-site).': 'Note for your own policy: the example keeps language and display choices in the local storage of the browser (key pwf.pangom-site).'
});

const { language } = detectLanguage({
  available: ['de', 'en'], storage: { getItem: () => readSettings(safeStorage()).lang || '' }
});
document.documentElement.lang = language;
if (language === 'en') translateDocument(document.documentElement, createTranslator(ENGLISH));

const other = language === 'de' ? 'en' : 'de';
const link = document.createElement('a');
link.href = languageAddress(other, location.href);
link.lang = other;
link.textContent = other === 'en' ? 'English' : 'Deutsch';
document.querySelector('.pwf-classic__footer nav').append(link);
