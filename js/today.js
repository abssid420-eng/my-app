// The top of the home page: one "আজ কী করব" card (at most three things, the most useful first) and a row
// of small buttons for everything else, so a new feature does not mean one more big card.
import { esc, toBn, ic, icon } from './ui.js';

// items: [{ href, icon, title, note }], already in order of importance
export function todayCardHtml(items, bare = false) {
  const list = items.filter(Boolean).slice(0, 3);
  return `<section class="card td-card">${bare ? '' : `<h3>${ic('target')} আজ কী করব</h3>`}${list.length
    ? list.map((x, i) => `<a class="td-row ${i ? '' : 'first'}" href="${esc(x.href)}"><span class="td-ico">${icon(x.icon)}</span><span class="grow"><b>${esc(x.title)}</b><small>${esc(x.note)}</small></span>${ic('next')}</a>`).join('')
    : '<p class="muted small">আজকের সব কাজ শেষ। চাইলে যেকোনো অধ্যায় থেকে আরও পড়ো।</p>'}</section>`;
}

export const battleCardHtml = () => '<a class="bt-home" href="#/battle"><span>⚔️</span><span class="grow"><b>গেম জোন</b><small>একা খেলো বা বন্ধুর সাথে 1v1 · র‍্যাঙ্ক বাড়াও</small></span><em>খেলো</em></a>';

export function moreRowHtml() {
  const tile = (href, ico, label) => `<a class="td-tile" href="${href}"><span>${icon(ico)}</span><b>${label}</b></a>`;
  return `<nav class="td-more" aria-label="আরও">${tile('#/arena', 'trophy', 'খেলা')}${tile('#/mock', 'clock', 'মক পরীক্ষা')}${tile('#/ask', 'chat', 'প্রশ্ন করো')}${tile('#/counsel', 'video', 'পরামর্শ')}${tile('#/plan', 'calendar', 'প্ল্যান')}</nav>`;
}

export const todayItems = ({ due, weekly, plan }) => [
  due ? { href: '#/revise/due', icon: 'refresh', title: 'আজকের রিভিশন', note: `আগে ভুল করা ${toBn(Math.min(due, 30))}টি প্রশ্ন` } : null,
  weekly,
  plan,
];
