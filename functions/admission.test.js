// node functions/admission.test.js — which admission reminders a student gets, at different times
const { admissionNotes } = require('./admission');

let failed = 0;
const check = (name, ok) => { if (!ok) { failed += 1; console.log('FAIL', name); } else console.log('ok  ', name); };
const at = (iso) => Date.parse(`${iso}+06:00`); // a Dhaka time
const exams = new Map([['du', { id: 'du', name: 'ঢাবি ক ইউনিট', appEnd: '2026-12-31T23:59', date: '2027-01-10', time: 'সকাল ১০টা' }]]);
const keys = (now, sent = []) => admissionNotes(exams, ['du'], new Set(sent), at(now)).map((n) => n.key);

check('10 days before the deadline: nothing', keys('2026-12-21T09:00').length === 0);
check('3 days before: the 3-day note', keys('2026-12-29T09:00').join() === 'du:app');
check('3-day note is not sent twice', keys('2026-12-30T09:00', ['du:app']).length === 0 || keys('2026-12-30T09:00', ['du:app']).join() === 'du:app1');
check('last day: the last-day note', keys('2026-12-31T09:00', ['du:app']).join() === 'du:app1');
check('last day, never warned before: only the last-day note', keys('2026-12-31T09:00').join() === 'du:app1');
check('last-day note not sent twice', keys('2026-12-31T20:00', ['du:app', 'du:app1']).length === 0);
check('after the deadline: nothing', keys('2027-01-01T09:00').length === 0);
check('day before the exam: exam note', keys('2027-01-09T09:00', ['du:app', 'du:app1']).join() === 'du:exam');
check('exam day passed: nothing', keys('2027-01-11T09:00', ['du:app', 'du:app1']).length === 0);
check('not in the list: nothing', admissionNotes(exams, ['other'], new Set(), at('2026-12-31T09:00')).length === 0);

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
