// CampusPool core: slot pools per (restaurant x slot x hostel), shared delivery fee, drop-point hand-off.
// Pool aggregation lives in our backend (Swiggy MCP carts are per user); each member's own items go to
// their real Swiggy cart in live mode.
import { RESTAURANTS, SLOTS, HOSTELS } from './mock.js';

export const POOL_RULES = { unlockAt: 8, bestAt: 15, max: 25, soloFee: 30, soloPlatform: 10, poolPlatform: 5, riderCostPerRun: 150, soloRiderCost: 40 };
const NAMES = ['Aarav', 'Ishita', 'Kabir', 'Riya', 'Vedant', 'Sneha', 'Arjun', 'Tanvi', 'Yash', 'Meera', 'Harsh', 'Pooja',
  'Dev', 'Nisha', 'Rohan', 'Ananya', 'Aditya', 'Kriti', 'Manav', 'Simran', 'Parth', 'Diya', 'Kunal', 'Sakshi'];
const STAGES = ['Pool open', 'Pool locked', 'Restaurant cooking batch', 'Rider picked up batch', 'Ready at drop point'];

const pools = new Map();
const orders = new Map();
let pid = 0, oid = 0;

export function feeFor(joined) {
  if (joined >= POOL_RULES.bestAt) return 5;
  if (joined >= POOL_RULES.unlockAt) return 10;
  return 20; // before unlock the fee shown is a "preview"; still cheaper than solo
}

function rand(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

function createPool({ restaurantId, restaurantName, emoji = '🍽️', legend = false, slotKey, hostel, joined, live = false }) {
  const slot = SLOTS.find(s => s.key === slotKey) || SLOTS[2];
  const id = `p${++pid}`;
  const pool = {
    id, restaurantId, restaurantName, emoji, legend, live,
    slotKey: slot.key, slotLabel: slot.label, window: slot.window, cutoffText: slot.cutoffText,
    hostel, dropPoint: `${hostel} reception desk`,
    cutoffAt: Date.now() + (slot.demoCutoffMin + rand(-3, 6)) * 60000,
    members: [], status: 'open', stage: 0, createdAt: Date.now()
  };
  const n = joined ?? rand(3, 11);
  for (let i = 0; i < n; i++) pool.members.push({ name: NAMES[(i + pid) % NAMES.length], simulated: true, total: rand(45, 170) });
  pools.set(id, pool);
  return pool;
}

export function seed() {
  for (const hostel of HOSTELS) {
    for (const r of RESTAURANTS) {
      for (const slotKey of r.slotKeys.slice(0, 2)) {
        createPool({ restaurantId: r.id, restaurantName: r.name, emoji: r.emoji, legend: r.legend, slotKey, hostel });
      }
    }
  }
}

export function view(p) {
  const joined = p.members.length;
  return {
    id: p.id, restaurantId: p.restaurantId, restaurantName: p.restaurantName, emoji: p.emoji, legend: p.legend, live: p.live,
    slotKey: p.slotKey, slotLabel: p.slotLabel, window: p.window, cutoffText: p.cutoffText,
    hostel: p.hostel, dropPoint: p.dropPoint, status: p.status, stage: STAGES[p.stage],
    joined, unlockAt: POOL_RULES.unlockAt, bestAt: POOL_RULES.bestAt, max: POOL_RULES.max,
    unlocked: joined >= POOL_RULES.unlockAt, fee: feeFor(joined),
    cutoffInSec: Math.max(0, Math.round((p.cutoffAt - Date.now()) / 1000)),
    recentNames: p.members.slice(-3).map(m => m.name)
  };
}

export function listPools(hostel) {
  return [...pools.values()].filter(p => (!hostel || p.hostel === hostel) && p.status === 'open')
    .map(view).sort((a, b) => (b.joined / b.unlockAt) - (a.joined / a.unlockAt));
}
export function getPool(id) { return pools.get(id); }

export function findOpenPool(restaurantId, hostel) {
  return [...pools.values()].find(p => p.restaurantId === restaurantId && p.hostel === hostel && p.status === 'open');
}

// Live mode: create a pool for any real Swiggy restaurant the copilot finds.
export function ensurePool({ restaurantId, restaurantName, hostel, slotKey = 'late', live = true }) {
  return findOpenPool(restaurantId, hostel) || createPool({ restaurantId, restaurantName, slotKey, hostel, live, joined: rand(2, 7) });
}

export function join(poolId, { user, hostel, items, bill, swiggy }) {
  const p = pools.get(poolId);
  if (!p) throw new Error('Pool not found');
  if (p.status !== 'open') throw new Error('This pool is already locked. Join the next one!');
  if (p.members.length >= POOL_RULES.max) throw new Error('Pool is full');
  p.members.push({ name: user, simulated: false, total: bill.total });
  const id = `o${++oid}`;
  const order = {
    id, poolId, user, hostel, items, bill, swiggy,
    restaurantName: p.restaurantName, slotLabel: p.slotLabel, window: p.window, dropPoint: p.dropPoint,
    otp: String(rand(1000, 9999)), createdAt: Date.now()
  };
  orders.set(id, order);
  return order;
}

export function orderView(o) {
  const p = pools.get(o.poolId);
  return { ...o, pool: p ? view(p) : null, stageIndex: p ? p.stage : 0, stages: STAGES };
}
export function listOrders(user) {
  return [...orders.values()].filter(o => !user || o.user === user).sort((a, b) => b.createdAt - a.createdAt).map(orderView);
}
export function getOrder(id) { const o = orders.get(id); return o ? orderView(o) : null; }

export function lockPool(id) {
  const p = pools.get(id);
  if (!p || p.status !== 'open') return;
  p.status = 'locked'; p.stage = 1; p.lockedAt = Date.now();
  // demo timeline: cooking -> picked -> at drop point
  [2, 3, 4].forEach((stage, i) => setTimeout(() => { p.stage = stage; if (stage === 4) p.status = 'delivered'; }, (i + 1) * 9000));
  // reopen a fresh pool for the same restaurant & slot so the demo never runs dry
  const r = RESTAURANTS.find(x => x.id === p.restaurantId);
  createPool({ restaurantId: p.restaurantId, restaurantName: p.restaurantName, emoji: p.emoji, legend: p.legend,
    slotKey: p.slotKey, hostel: p.hostel, live: p.live, joined: r ? rand(1, 4) : rand(1, 3) });
}

// Background: auto-lock at cut-off + (optional) simulated students joining.
export function startTicker() {
  setInterval(() => {
    for (const p of pools.values()) if (p.status === 'open' && Date.now() >= p.cutoffAt) lockPool(p.id);
  }, 5000);
  if (process.env.DEMO_SIM !== 'false') {
    setInterval(() => {
      const open = [...pools.values()].filter(p => p.status === 'open' && p.members.length < POOL_RULES.max - 2);
      for (let k = 0; k < 3 && open.length; k++) {
        const p = open[rand(0, open.length - 1)];
        p.members.push({ name: NAMES[rand(0, NAMES.length - 1)], simulated: true, total: rand(45, 170) });
      }
    }, 6000);
  }
}

export function stats() {
  const all = [...pools.values()];
  const done = all.filter(p => p.status !== 'open');
  const open = all.filter(p => p.status === 'open');
  const members = all.reduce((s, p) => s + p.members.length, 0);
  const gov = all.reduce((s, p) => s + p.members.reduce((a, m) => a + m.total, 0), 0);
  const fill = all.length ? all.reduce((s, p) => s + Math.min(1, p.members.length / POOL_RULES.unlockAt), 0) / all.length : 0;
  const lockedBags = done.reduce((s, p) => s + p.members.length, 0);
  const poolCost = done.length ? (done.length * POOL_RULES.riderCostPerRun) / Math.max(1, lockedBags) :
    POOL_RULES.riderCostPerRun / Math.max(1, open.reduce((s, p) => s + p.members.length, 0) / Math.max(1, open.length));
  const bySlot = SLOTS.map(s => {
    const ps = all.filter(p => p.slotKey === s.key);
    return { slot: s.label, window: s.window, pools: ps.length, orders: ps.reduce((a, p) => a + p.members.length, 0) };
  });
  const byHostel = HOSTELS.map(h => {
    const ps = all.filter(p => p.hostel === h);
    return { hostel: h, orders: ps.reduce((a, p) => a + p.members.length, 0) };
  });
  return {
    pools: all.length, openPools: open.length, lockedRuns: done.length, orders: members, gov,
    avgFill: Math.round(fill * 100), avgBasket: members ? Math.round(gov / members) : 0,
    costPerOrderSolo: POOL_RULES.soloRiderCost, costPerOrderPool: Math.round(poolCost * 10) / 10,
    realStudentOrders: [...orders.values()].length, bySlot, byHostel
  };
}
