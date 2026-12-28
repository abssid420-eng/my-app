// What the shop pages may see and do (the app, or the offer page on its own at /hm, sets it).
// Kept apart from shop.js so the offer page can use it without loading the whole shop.
let C = null;
export const setCtx = (ctx) => { C = ctx; };
export const getCtx = () => C;
