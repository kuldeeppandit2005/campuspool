// One service layer over Swiggy Food MCP. In demo mode it returns Gwalior demo data but still
// records the SAME tool names in the MCP log, so the demo shows exactly which calls happen live.
import { callTool, isConnected } from './mcp.js';
import { logCall } from './log.js';
import { RESTAURANTS } from './mock.js';

export const CART_CAP = 1000; // Builders Club hard cap on order value (Rs)

export function isLive() {
  return process.env.MODE === 'live' && isConnected('food');
}

function mockLog(tool, args, summary) {
  logCall({ server: 'food', tool, args, ms: 40 + Math.floor(Math.random() * 120), ok: true, mode: 'demo', summary });
}

let addressCache = null;

// ---------- helpers to read Swiggy responses defensively ----------
function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}
function priceOf(o) {
  const p = num(o.finalPrice ?? o.price ?? o.defaultPrice ?? o.itemPrice ?? o.cost ?? o.mrp);
  if (p === null) return null;
  return p > 3000 ? Math.round(p / 100) : p;   // some APIs return paise
}
function vegOf(o) {
  if (typeof o.isVeg === 'boolean') return o.isVeg;
  if (typeof o.veg === 'boolean') return o.veg;
  const c = (o.vegClassifier || o.itemAttribute?.vegClassifier || o.type || '').toString().toUpperCase();
  if (c.includes('NONVEG') || c.includes('NON_VEG') || c.includes('EGG')) return false;
  if (c.includes('VEG')) return true;
  return null;
}
function looksLikeItem(o) { return o && typeof o === 'object' && o.name && (o.id || o.menu_item_id || o.itemId) && priceOf(o) !== null; }
function looksLikeRestaurant(o) {
  return o && typeof o === 'object' && o.name && o.id && !looksLikeItem(o) &&
    ('availabilityStatus' in o || 'cuisines' in o || 'areaName' in o || 'items' in o || 'dishes' in o || 'avgRating' in o);
}
function collectItems(node, parentRest = null, out = []) {
  if (Array.isArray(node)) { node.forEach(n => collectItems(n, parentRest, out)); return out; }
  if (!node || typeof node !== 'object') return out;
  const rest = node.restaurant && typeof node.restaurant === 'object' ? node.restaurant : (looksLikeRestaurant(node) ? node : parentRest);
  if (looksLikeItem(node)) {
    out.push({
      id: String(node.id ?? node.menu_item_id ?? node.itemId),
      name: node.name,
      price: priceOf(node),
      veg: vegOf(node),
      inStock: node.inStock !== false,
      restaurantId: String(node.restaurantId ?? rest?.id ?? ''),
      restaurantName: node.restaurantName ?? rest?.name ?? '',
      restaurantOpen: (rest?.availabilityStatus ?? 'OPEN') === 'OPEN'
    });
  }
  for (const v of Object.values(node)) if (v && typeof v === 'object') collectItems(v, rest, out);
  return out;
}
function findArray(node, key) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node[key])) return node[key];
  for (const v of Object.values(node)) { const r = v && typeof v === 'object' ? findArray(v, key) : null; if (r) return r; }
  return null;
}

function findKey(node, key) {
  if (!node || typeof node !== 'object') return undefined;
  if (key in node && node[key] !== null && typeof node[key] !== 'object') return node[key];
  for (const v of Object.values(node)) { const r = v && typeof v === 'object' ? findKey(v, key) : undefined; if (r !== undefined) return r; }
  return undefined;
}

// ---------- API ----------
export async function getAddressId() {
  if (!isLive()) { mockLog('get_addresses', {}, 'Demo: IIITM hostel address'); return 'demo-iiitm-hostel'; }
  if (addressCache) return addressCache.id;
  const { data } = await callTool('food', 'get_addresses', {}, 'Resolve hostel address');
  const list = findArray(data, 'addresses') || [];
  const def = data?.resolution?.defaultAddressId;
  const chosen = list.find(a => a.id === def) || list[0];
  if (!chosen) throw new Error('No saved address on this Swiggy account. Add your hostel address in the Swiggy app first.');
  addressCache = { id: chosen.id, line: chosen.addressLine, category: chosen.addressCategory };
  return chosen.id;
}
export function addressInfo() { return addressCache; }

export async function searchDishes(query) {
  if (!isLive()) {
    mockLog('search_menu', { addressId: 'demo-iiitm-hostel', query }, `Demo search "${query}"`);
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const out = [];
    for (const r of RESTAURANTS) for (const it of r.items) {
      const hay = (it.name + ' ' + (it.tags || []).join(' ') + ' ' + r.cuisine).toLowerCase();
      const score = words.reduce((s, w) => s + (hay.includes(w) ? 1 : 0), 0);
      if (score > 0 || words.length === 0) out.push({ ...it, restaurantId: r.id, restaurantName: r.name, restaurantOpen: true, score });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  const addressId = await getAddressId();
  const { data } = await callTool('food', 'search_menu', { addressId, query }, `Search dishes "${query}"`);
  let items = collectItems(data).filter(i => i.inStock && i.restaurantOpen);
  if (!items.length) {
    // fallback: restaurants, then first items from menus
    const r = await callTool('food', 'search_restaurants', { addressId, query }, `Search restaurants "${query}"`);
    const rests = (findArray(r.data, 'restaurants') || []).filter(x => (x.availabilityStatus ?? 'OPEN') === 'OPEN').slice(0, 3);
    for (const rest of rests) {
      const menu = await getMenu(String(rest.id), rest.name);
      items.push(...menu.items.slice(0, 4).map(i => ({ ...i, restaurantId: String(rest.id), restaurantName: rest.name })));
    }
  }
  return items;
}

export async function getMenu(restaurantId, restaurantName = '') {
  if (!isLive()) {
    const r = RESTAURANTS.find(x => x.id === restaurantId);
    mockLog('get_restaurant_menu', { addressId: 'demo-iiitm-hostel', restaurantId }, `Demo menu: ${r?.name}`);
    return { restaurantId, restaurantName: r?.name || restaurantName, items: r ? r.items : [] };
  }
  const addressId = await getAddressId();
  const { data } = await callTool('food', 'get_restaurant_menu', { addressId, restaurantId }, `Menu: ${restaurantName}`);
  const items = collectItems(data).filter(i => i.inStock).map(i => ({ ...i, restaurantId, restaurantName }));
  const seen = new Set();
  return { restaurantId, restaurantName, items: items.filter(i => !seen.has(i.id) && seen.add(i.id)).slice(0, 40) };
}

// Builds the student's own cart, finds the best coupon and returns the bill.
export async function buildCart({ restaurantId, restaurantName, items }) {
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  if (!isLive()) {
    mockLog('update_food_cart', { addressId: 'demo-iiitm-hostel', restaurantId, restaurantName,
      cartItems: items.map(i => ({ menu_item_id: i.id, quantity: i.qty })) }, `Demo cart ₹${subtotal}`);
    mockLog('fetch_food_coupons', { restaurantId, addressId: 'demo-iiitm-hostel' }, 'Demo coupons');
    const coupon = subtotal >= 99 ? { code: 'STUDENT10', discount: 10, note: 'Student Rewards (demo)' } : null;
    if (coupon) mockLog('apply_food_coupon', { couponCode: coupon.code, addressId: 'demo-iiitm-hostel' }, 'Applied STUDENT10');
    mockLog('get_food_cart', { addressId: 'demo-iiitm-hostel', restaurantName }, 'Demo bill');
    return { subtotal, coupon, swiggyToPay: null, live: false };
  }
  const addressId = await getAddressId();
  await callTool('food', 'update_food_cart', {
    addressId, restaurantId, restaurantName,
    cartItems: items.map(i => ({ menu_item_id: i.id, quantity: i.qty }))
  }, `Cart ₹${subtotal} at ${restaurantName}`);

  let coupon = null;
  try {
    const c = await callTool('food', 'fetch_food_coupons', { restaurantId, addressId }, 'Find best coupon');
    const sections = findArray(c.data, 'coupon_sections') || [];
    const coupons = sections.flatMap(s => s.coupons || []).filter(x => x.applicable);
    if (coupons.length) {
      const best = coupons[0];
      await callTool('food', 'apply_food_coupon', { couponCode: best.id, addressId }, `Apply ${best.id}`);
      coupon = { code: best.id, discount: num(best.discount ?? best.discountAmount) || 0, note: best.title || best.description || '' };
    }
  } catch (e) { /* coupons are optional */ }

  const cart = await callTool('food', 'get_food_cart', { addressId, restaurantName }, 'Read final bill');
  const toPay = num(findKey(cart.data, 'to_pay')); // data.pricing.to_pay per Swiggy docs
  return { subtotal, coupon, swiggyToPay: toPay, live: true };
}

// Places the real order only when LIVE_PLACE_ORDERS=true. COD only for Builders Club recipe.
export async function placeOrder({ confirmReal }) {
  if (!isLive() || process.env.LIVE_PLACE_ORDERS !== 'true' || !confirmReal) {
    mockLog('place_food_order', { addressId: isLive() ? '(your address)' : 'demo-iiitm-hostel', paymentMethod: 'Cash' },
      isLive() ? 'SIMULATED (LIVE_PLACE_ORDERS=false)' : 'Demo order');
    return { orderId: null, simulated: true };
  }
  const addressId = await getAddressId();
  const cart = await callTool('food', 'get_food_cart', { addressId }, 'Cap check before order');
  const toPay = num(findKey(cart.data, 'to_pay'));
  if (toPay && toPay > CART_CAP) throw new Error(`Cart ₹${toPay} is above the ₹${CART_CAP} Builders Club cap`);
  try {
    const r = await callTool('food', 'place_food_order', { addressId, paymentMethod: 'Cash' }, 'REAL order (COD)');
    return { orderId: findKey(r.data, 'orderId'), simulated: false };
  } catch (e) {
    // place_food_order is NOT idempotent: never retry blindly, check history instead
    const h = await callTool('food', 'get_food_orders', {}, 'Check if order went through');
    e.message += ' — checked get_food_orders, please verify in the Swiggy app before retrying.';
    e.history = h.data; throw e;
  }
}

export async function trackOrder(orderId) {
  if (!isLive() || !orderId) return null;
  const { data } = await callTool('food', 'track_food_order', { orderId }, `Track ${orderId}`);
  const o = (findArray(data, 'orders') || [])[0] || data;
  return { status: o?.orderStatus, eta: o?.etaText };
}
