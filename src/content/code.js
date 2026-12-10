/* Code examples in more than one language.
   A lesson carries one example itself (code: { title, lang, src }); every other version is a real source file,
   code/<lesson id>.<extension>, loaded here as plain text. Dropping in a file is enough to add a tab. */
const files = import.meta.glob('./code/*.{js,py,java,kt,swift}', { query: '?raw', import: 'default', eager: true });
const EXT = { js: 'js', py: 'py', java: 'java', kt: 'kotlin', swift: 'swift' };

const EXTRA = {};
for (const [path, src] of Object.entries(files)) {
  const [, id, ext] = path.match(/([^/]+)\.(\w+)$/);
  (EXTRA[id] ||= []).push({ lang: EXT[ext], src });
}

/* Lessons that do not name a language: Python for algorithms and backend design, JavaScript for the rest. */
const ownLang = l => l.code.lang || (l.track === 'dsa' || l.track === 'sd' ? 'py' : 'js');

export function codeFor(l) {
  const own = { lang: ownLang(l), src: l.code.src };
  return [own, ...(EXTRA[l.id] || []).filter(v => v.lang !== own.lang)];
}
