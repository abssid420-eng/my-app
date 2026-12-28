// node functions/morning.test.js — the owner's morning summary text
const assert = require('assert');
const { morningRules: M } = require('./morning');

const t1 = M.text({ orders: 5, sales: 12794, cancelled: 1, todo: 2, visitors: 166, spend: 1350 });
assert.ok(t1.includes('অর্ডার ৫টি (৳১২,৭৯৪)'), t1);
assert.ok(t1.includes('বাতিল ১') && t1.includes('কল বাকি ২ জন') && t1.includes('/hm-এ ১৬৬ জন') && t1.includes('অ্যাড খরচ ৳১,৩৫০'), t1);
assert.ok(t1.includes('প্রতি ১ টাকায় ৯ টাকা বিক্রি'), t1);
const t2 = M.text({ orders: 0, sales: 0, cancelled: 0, todo: 0, visitors: 0, spend: 0 });
assert.strictEqual(t2, 'অর্ডার ০টি (৳০) · কল বাকি ০ জন');
console.log('morning: 2 passed');
