import 'dotenv/config';
import express from 'express';
import path from 'path';
import * as mcp from './mcp.js';
import * as swiggy from './swiggy.js';
import * as pools from './pools.js';
import * as copilot from './copilot.js';
import { getLog, logCall } from './log.js';
import { messMenuToday, HOSTELS, DINEOUT, SLOTS } from './mock.js';

process.env.MODE = (process.env.MODE || 'demo').toLowerCase();
const app = express();
app.use(express.json());
app.use(express.static(path.resolve('public')));

const wrap = fn => (req, res) => Promise.resolve(fn(req, res)).catch(err => {
  console.error('[error]', err.message);
  res.status(err.code === 'NOT_CONNECTED' ? 401 : 500).json({ error: err.message, authUrl: err.authUrl });
});

// ---------- status & auth ----------
app.get('/api/status', (req, res) => res.json({
  mode: process.env.MODE, live: swiggy.isLive(),
  connected: { food: mcp.isConnected('food'), dineout: mcp.isConnected('dineout') },
  address: swiggy.addressInfo(), llm: !!process.env.ANTHROPIC_API_KEY,
  livePlaceOrders: process.env.LIVE_PLACE_ORDERS === 'true', hostels: HOSTELS, slots: SLOTS
}));

app.get('/api/auth/start', wrap(async (req, res) => {
  const server = req.query.server || 'food';
  let r;
  try { r = await mcp.connect(server); }
  catch (e) { throw new Error(`Could not reach mcp.swiggy.com (${e.message}). Check internet / firewall and try again.`); }
  if (r.connected && server === 'food') { try { await swiggy.getAddressId(); } catch { /* shown later */ } }
  res.json(r);
}));

app.get('/oauth/callback', wrap(async (req, res) => {
  if (req.query.error) return res.redirect(`/#home?auth_error=${encodeURIComponent(req.query.error)}`);
  const r = await mcp.finishAuth(req.query.code, req.query.state);
  if (r.server === 'food') { try { await swiggy.getAddressId(); } catch (e) { console.log('[address]', e.message); } }
  res.redirect('/#home?connected=' + r.server);
}));

app.post('/api/auth/logout', (req, res) => { mcp.logout(req.body.server || 'food'); res.json({ ok: true }); });

// ---------- campus data ----------
app.get('/api/mess-menu', (req, res) => res.json(messMenuToday(req.query.hostel)));
app.get('/api/pools', (req, res) => res.json(pools.listPools(req.query.hostel)));
app.get('/api/pools/:id', (req, res) => {
  const p = pools.getPool(req.params.id);
  if (!p) return res.status(404).json({ error: 'Pool not found' });
  res.json(pools.view(p));
});
app.get('/api/restaurants/:id/menu', wrap(async (req, res) => {
  res.json(await swiggy.getMenu(req.params.id, req.query.name || ''));
}));

// ---------- copilot ----------
app.post('/api/copilot', wrap(async (req, res) => {
  res.json(await copilot.ask({ message: req.body.message, profile: req.body.profile || {} }));
}));

// ---------- join a pool (cart -> coupon -> bill -> order) ----------
app.post('/api/pools/:id/join', wrap(async (req, res) => {
  const p = pools.getPool(req.params.id);
  if (!p) return res.status(404).json({ error: 'Pool not found' });
  const { user = 'You', hostel, items = [], confirmReal = false } = req.body;
  if (!items.length) return res.status(400).json({ error: 'Add at least one item' });
  const cart = await swiggy.buildCart({ restaurantId: p.restaurantId, restaurantName: p.restaurantName, items });
  const joinedAfter = p.members.length + 1;
  const fee = pools.feeFor(joinedAfter);
  const platform = pools.POOL_RULES.poolPlatform;
  const discount = cart.coupon?.discount || 0;
  const total = Math.max(0, cart.subtotal + fee + platform - discount);
  if (total > swiggy.CART_CAP) return res.status(400).json({ error: `Total ₹${total} is above the ₹${swiggy.CART_CAP} limit` });
  const soloTotal = cart.subtotal + pools.POOL_RULES.soloFee + pools.POOL_RULES.soloPlatform - discount;
  const placed = await swiggy.placeOrder({ confirmReal });
  const bill = { subtotal: cart.subtotal, deliveryFee: fee, platform, coupon: cart.coupon, total, soloTotal, saved: soloTotal - total, swiggyToPay: cart.swiggyToPay };
  const order = pools.join(p.id, { user, hostel, items, bill, swiggy: { live: cart.live, orderId: placed.orderId, simulated: placed.simulated } });
  res.json(pools.getOrder(order.id));
}));

app.post('/api/pools/:id/lock', (req, res) => { pools.lockPool(req.params.id); res.json({ ok: true }); });

app.get('/api/orders', (req, res) => res.json(pools.listOrders(req.query.user)));
app.get('/api/orders/:id', wrap(async (req, res) => {
  const o = pools.getOrder(req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (o.swiggy?.orderId) { try { o.liveTracking = await swiggy.trackOrder(o.swiggy.orderId); } catch (e) { o.liveTracking = { error: e.message }; } }
  res.json(o);
}));

// ---------- dineout (weekend group outing) ----------
app.get('/api/dineout', (req, res) => {
  logCall({ server: 'dineout', tool: 'search_restaurants (demo)', args: { area: 'Gwalior', guests: Number(req.query.guests || 6) }, ms: 90, ok: true, mode: 'demo', summary: 'Demo Dineout search' });
  res.json(DINEOUT);
});
app.post('/api/dineout/book', (req, res) => {
  const { restaurantId, slot, guests } = req.body;
  logCall({ server: 'dineout', tool: 'book_table (demo)', args: { restaurantId, slot, guests }, ms: 120, ok: true, mode: 'demo', summary: 'Demo booking' });
  const r = DINEOUT.find(x => x.id === restaurantId);
  res.json({ ok: true, bookingId: 'DO' + Math.floor(Math.random() * 1e6), restaurant: r?.name, slot, guests });
});

// ---------- admin & MCP console ----------
app.get('/api/admin/stats', (req, res) => res.json(pools.stats()));
app.get('/api/mcp/log', (req, res) => res.json(getLog(Number(req.query.since || 0))));
app.get('/api/mcp/tools', wrap(async (req, res) => res.json(await mcp.listTools(req.query.server || 'food'))));
app.post('/api/mcp/call', wrap(async (req, res) => {
  const { server = 'food', tool, args = {} } = req.body;
  if (/place_food_order|checkout|book_table|confirm_order/.test(tool) && process.env.LIVE_PLACE_ORDERS !== 'true') {
    return res.status(403).json({ error: `${tool} is blocked in the console while LIVE_PLACE_ORDERS=false` });
  }
  const r = await mcp.callTool(server, tool, args, 'MCP console');
  res.json({ data: r.data, text: r.text });
}));

const PORT = Number(process.env.PORT || 3000);
pools.seed();
pools.startTicker();
app.listen(PORT, async () => {
  console.log(`\n  CampusPool running →  http://localhost:${PORT}   (mode: ${process.env.MODE})\n`);
  if (process.env.MODE === 'live') await mcp.tryAutoConnect();
});
