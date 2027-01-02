// The order number the shop reads and says on the phone: BV100001 = Bangla Version, 1st paper only, the 1st such order.
//   BV1 / BV2 / BV3: 1st paper only, 2nd paper only, something of both papers (EV1 / EV2 / EV3 for English Version).
//   A Higher Math course without a book: CR1 / CR2 / CR3. Anything else gets no number (its OA… code stays as it is).
// Each prefix counts on its own (counters/orderNo), one after the other, inside a transaction, so two orders at the
// same moment never share a number. The OA… code is kept too: it is the key of the buyer's tracking page.
const { getFirestore } = require('firebase-admin/firestore');

function prefixOf(items) {
  let ver = '';
  const part = { 1: false, 2: false };
  let hm = false;
  for (const it of items || []) {
    const id = String((it && it.id) || '');
    if (/^gift-/.test(id)) continue;
    const v = /-(bv|ev)$/.exec(id);
    const base = v ? id.slice(0, -3) : id;
    let p = null;
    if (/^(set-all|set-main|crs-hm12|cpl-hm12)$/.test(base)) p = 3;
    else if (/^(hm1|hm1-sol|set-hm1|crs-hm1|cpl-hm1)$/.test(base)) p = 1;
    else if (/^(hm2|hm2-sol|set-hm2|crs-hm2|cpl-hm2)$/.test(base)) p = 2;
    if (!p) continue;
    hm = true;
    if (v && !ver) ver = v[1];
    if (p === 3) { part[1] = true; part[2] = true; } else part[p] = true;
  }
  if (!hm) return '';
  const n = part[1] && part[2] ? 3 : part[1] ? 1 : 2;
  return `${ver ? ver.toUpperCase() : 'CR'}${n}`;
}

// gives the order its number once (a second run of the trigger finds it numbered and leaves it)
async function numberOrder(db, ref) {
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    const o = snap.data();
    if (!o || o.no) return (o && o.no) || '';
    const pre = prefixOf(o.items);
    if (!pre) return '';
    const cRef = db.doc('counters/orderNo');
    const c = (await t.get(cRef)).data() || {};
    const next = (Number(c[pre]) || 0) + 1;
    const no = `${pre}${String(next).padStart(5, '0')}`;
    t.set(cRef, { [pre]: next, updatedAt: Date.now() }, { merge: true });
    t.update(ref, { no });
    return no;
  });
}

const onNewNo = async (e) => { if (e.data) await numberOrder(getFirestore(), e.data.ref).catch((er) => console.error('order no', er)); };

module.exports = { prefixOf, numberOrder, onNewNo };
