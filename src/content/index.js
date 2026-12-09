/* Plain-language explainers and quizzes, one entry per lesson id.
   Each *-extra.js file exports { [lessonId]: { tldr, analogy, ideas, read, walk, try, complexity, pitfalls, quiz } }. */
const mods = import.meta.glob('./*-extra.js', { eager: true });
export const EXTRA = Object.assign({}, ...Object.values(mods).map(m => m.default || {}));
export const extraFor = id => EXTRA[id] || null;
