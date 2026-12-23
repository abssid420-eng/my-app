// Actions any page can call without importing app.js (which would load it twice):
// report a mistake in a question, and share a result as a picture. app.js fills these in.
export const hooks = {
  report: null, // (key, question, picked) -> opens the "প্রশ্নে ভুল আছে?" form
  share: null, // (line, card) -> shares the result card; card = { title, big, sub }
};
// a course quiz question { q, o, a, e } in the shape the report form expects
export const asBankQ = (q, id) => ({ id, stem: q.q, opts: q.o, ans: q.a, expl: q.e || '', stim: q.s || '' });
