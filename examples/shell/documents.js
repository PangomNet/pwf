/**
 * The allowlist of the documentation route. The viewer loads nothing else, so
 * every Markdown file of the repository is listed here; a test keeps it complete.
 * raw: true shows a file unrendered even without "?raw" on the link.
 */
export const DOCUMENTS = Object.freeze({
  readme: { title: 'PWF Projekt', section: 'Projekt', source: '../../README.md' },
  architecture: { title: 'Architektur', section: 'Projekt', source: '../../ARCHITECTURE.md' },
  roadmap: { title: 'Roadmap', section: 'Projekt', source: '../../ROADMAP.md' },
  changelog: { title: 'Änderungen', section: 'Projekt', source: '../../CHANGELOG.md' },
  contributing: { title: 'Regeln für Mitarbeit', section: 'Projekt', source: '../../AGENTS.md' },
  notices: { title: 'Hinweise zu Drittanbietern', section: 'Projekt', source: '../../THIRD_PARTY_NOTICES.md' },
  // Legal text is shown exactly as written.
  license: { title: 'MIT-Lizenz', section: 'Projekt', source: '../../LICENSE', raw: true },
  ona: { title: 'PWF und ONA Monitor', section: 'Projekt', source: '../../docs/ona-monitor-relationship.md' },
  core: { title: 'pwf – Kern', section: 'Teile', source: '../../pwf/README.md' },
  web: { title: 'pwf-w – Web und Server', section: 'Teile', source: '../../pwf-w/README.md' },
  executables: { title: 'pwf-x – Programme', section: 'Teile', source: '../../pwf-x/README.md' },
  calculator: { title: 'PWF Rechner', section: 'Teile', source: '../../pwf-x/apps/calculator/README.md' },
  'calculator-native': { title: 'PWF Rechner, nativ', section: 'Teile', source: '../../pwf-x/apps/calculator.exe/README.md' },
  'calculator-comparison': { title: 'PWF Rechner und Windows-10-Rechner', section: 'Teile', source: '../../pwf-x/apps/calculator.exe/COMPARISON.md' },
  'calculator-crates': { title: 'PWF Rechner, nativ: Bibliotheken', section: 'Teile', source: '../../pwf-x/apps/calculator.exe/THIRD_PARTY_CRATES.md' },
  docs: { title: 'Dokumentation', section: 'Handbuch', source: '../../docs/README.md' },
  principles: { title: 'Designprinzipien', section: 'Handbuch', source: '../../docs/design-principles.md' },
  behavior: { title: 'Framework-Verhalten', section: 'Handbuch', source: '../../docs/framework-behavior.md' },
  ai: { title: 'KI-Nutzung', section: 'Handbuch', source: '../../docs/ai-assistance.md' },
  standard: { title: 'PWF Standard', section: 'Design', source: '../../docs/design-standard.md' },
  themes: { title: 'Themes erstellen', section: 'Design', source: '../../docs/themes.md' },
  'player-themes': { title: 'Player-Themes', section: 'Design', source: '../../docs/player-themes.md' },
  addons: { title: 'Add-ons und Media', section: 'Entwicklung', source: '../../docs/addons.md' },
  'space-stage': { title: 'Space Stage', section: 'Entwicklung', source: '../../docs/space-stage.md' },
  'pangom-site': { title: 'Beispiel: Pangom-Website', section: 'Entwicklung', source: '../pangom-site/README.md' },
  migration: { title: 'Umstieg auf 0.1.0-alpha.7', section: 'Entwicklung', source: '../../docs/migration-0.1.0-alpha.7.md' },
  versioning: { title: 'Versionierung', section: 'Entwicklung', source: '../../docs/versioning.md' },
  documentation: { title: 'Dokumentationssystem', section: 'Entwicklung', source: '../../docs/documentation-system.md' },
  configuration: { title: 'Konfiguration und Einstellungen', section: 'Handbuch', source: '../../docs/configuration.md' },
  forms: { title: 'Formularfelder', section: 'Komponenten', source: '../../docs/components/forms.md' },
  loading: { title: 'Laden und Preloader', section: 'Komponenten', source: '../../docs/components/loading.md' },
  language: { title: 'Sprache und Übersetzung', section: 'Komponenten', source: '../../docs/components/language.md' },
  shell: { title: 'Application Shell', section: 'Komponenten', source: '../../docs/components/shell.md' },
  foundation: { title: 'Foundation-Komponenten', section: 'Komponenten', source: '../../docs/components/foundation.md' },
  coverage: { title: 'Komponentenabdeckung', section: 'Komponenten', source: '../../docs/component-coverage.md' },
  markdown: { title: 'Markdown-Viewer', section: 'Komponenten', source: '../../docs/components/markdown-viewer.md' },
  'scroll-rail': { title: 'Scroll-Leiste', section: 'Komponenten', source: '../../docs/components/scroll-rail.md' }
});

/** Address of a document on the reference route. */
export function documentRoute(id, { raw = false, fragment = '' } = {}) {
  return `./document.html?doc=${encodeURIComponent(id)}${raw ? '&raw=1' : ''}${fragment}`;
}
