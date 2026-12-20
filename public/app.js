// CampusPool prototype front-end (vanilla JS, hash routing)
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = n => '₹' + Math.round(n);
const store = {
  get(k, d) { try { const v = localStorage.getItem('cp_' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cp_' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};

let STATUS = {};
let profile = store.get('profile', null);
let chat = [];
let cart = {};            // poolId -> { itemId: {item, qty} }
let timer = null;

async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'content-type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(j.error || 'Request failed'); e.authUrl = j.authUrl; throw e; }
  return j;
}
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), ms); }
function go(route) { location.hash = route; }
function fmtTime(sec) { const m = Math.floor(sec / 60), s = sec % 60; return `${m}:${String(s).padStart(2, '0')}`; }
function vegDot(v) { return v === false ? '<span class="veg nv"></span>' : '<span class="veg"></span>'; }

// ---------- boot ----------
async function boot() {
  STATUS = await api('/api/status');
  const badge = $('#modeBadge');
  badge.textContent = STATUS.live ? 'LIVE · Swiggy MCP' : (STATUS.mode === 'live' ? 'LIVE · not connected' : 'DEMO');
  badge.classList.toggle('live', STATUS.live);
  $('#connectBtn').classList.toggle('hidden', !(STATUS.mode === 'live' && !STATUS.connected.food));
  $('#mcpMode').textContent = STATUS.live ? 'real calls to mcp.swiggy.com' : 'demo mode: same tool names, mock data';
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  if (q.get('connected')) toast('Swiggy connected ✅');
  if (q.get('auth_error')) toast('Login failed: ' + q.get('auth_error'));
  window.addEventListener('hashchange', render);
  render();
  pollMcp();
}

async function connectSwiggy() {
  try {
    const r = await api('/api/auth/start?server=food');
    if (r.connected) { toast('Already connected'); return boot(); }
    if (r.authUrl) location.href = r.authUrl; else toast('Could not start login');
  } catch (e) { toast(e.message); }
}

function render() {
  clearInterval(timer);
  const [path] = location.hash.replace('#', '').split('?');
  const [route, id] = (path || 'home').split('/');
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === route));
  $('#hostelLabel').textContent = profile ? `${profile.hostel} · IIIT Gwalior` : 'by Swiggy';
  if (!profile && route !== 'onboard') return renderOnboard();
  ({ onboard: renderOnboard, home: renderHome, chat: renderChat, pool: () => renderPool(id), order: () => renderOrder(id),
     orders: renderOrders, outing: renderOuting, admin: renderAdmin }[route] || renderHome)();
}

// ---------- onboarding ----------
function renderOnboard() {
  const p = profile || { name: '', hostel: 'BH-2', diet: 'veg', monthlyBudget: 2500, perMealBudget: 150 };
  $('#view').innerHTML = `
    <div class="hero"><small>Swiggy Student Rewards · verified</small><h2>Welcome to CampusPool 👋</h2>
      <div style="font-size:13px">Hostel ke saath order karo — delivery ₹5–10, seedha hostel desk pe.</div></div>
    <div class="card form">
      <label>Your name</label><input id="fName" value="${esc(p.name)}" placeholder="e.g. Aditya" />
      <label>Hostel</label><select id="fHostel">${STATUS.hostels.map(h => `<option ${h === p.hostel ? 'selected' : ''}>${h}</option>`).join('')}</select>
      <label>Food preference</label>
      <div class="seg" id="fDiet">${[['veg', 'Veg'], ['egg', 'Veg + Egg'], ['nonveg', 'Non-veg'], ['jain', 'Jain']].map(([k, l]) => `<button data-v="${k}" class="${p.diet === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label>Monthly outside-food budget (₹)</label><input id="fBudget" type="number" value="${p.monthlyBudget}" />
      <label>Usual per-meal budget (₹)</label><input id="fMeal" type="number" value="${p.perMealBudget}" />
    </div>
    <button class="primary" id="fSave">Start pooling →</button>
    <p class="muted" style="text-align:center">Prototype · ${STATUS.live ? 'connected to Swiggy MCP' : 'demo data for Gwalior'}</p>`;
  let diet = p.diet;
  document.querySelectorAll('#fDiet button').forEach(b => b.onclick = () => { diet = b.dataset.v; document.querySelectorAll('#fDiet button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#fSave').onclick = () => {
    profile = { name: $('#fName').value.trim() || 'Student', hostel: $('#fHostel').value, diet, monthlyBudget: +$('#fBudget').value || 2500, perMealBudget: +$('#fMeal').value || 150 };
    store.set('profile', profile); go('home'); render();
  };
}

// ---------- home ----------
async function renderHome() {
  $('#view').innerHTML = `
    <div class="hero">
      <small>Hi ${esc(profile.name)} · ${esc(profile.hostel)}</small>
      <h2>Mess skip karna hai? 🍽️</h2>
      <div class="ask"><input id="homeAsk" placeholder="Aaj mess me lauki hai, ₹120 me veg…" /><button onclick="askFromHome()">Ask</button></div>
      <div class="quick">
        <button onclick="askFromHome('Kal subah bedai jalebi chahiye 8 baje tak')">🥟 Bedai breakfast</button>
        <button onclick="askFromHome('Raat ko coding, ₹100 me kuch late night')">🌙 Late night ₹100</button>
        <button onclick="askFromHome('Aaj vrat hai, kuch vrat ka khana')">🙏 Vrat food</button>
        <button onclick="askFromHome('Mess me tinda hai, ghar jaisa thali ₹130')">🍱 Ghar jaisa</button>
      </div>
    </div>
    <div class="card"><div class="row"><b>Today's mess menu · ${esc(profile.hostel)}</b><span class="chip grey">student ratings</span></div>
      <div id="mess" class="mess" style="margin-top:8px"><div>…</div></div></div>
    <div id="budgetCard"></div>
    <h3>⭐ Gwalior Legends <span class="muted">— famous breakfast, pooled</span></h3>
    <div class="legend-strip" id="legends"></div>
    <h3>🔥 Open pools for ${esc(profile.hostel)}</h3>
    <div id="pools"><div class="muted">Loading pools…</div></div>`;
  $('#homeAsk').addEventListener('keydown', e => { if (e.key === 'Enter') askFromHome(); });
  const mess = await api('/api/mess-menu?hostel=' + encodeURIComponent(profile.hostel));
  if (!$('#mess')) return;
  $('#mess').innerHTML = mess.meals.map(m => `<div class="${m.weak ? 'weak' : ''}"><b>${m.meal}</b>${esc(m.dish)}<div class="r">${m.rating}★</div></div>`).join('');
  renderBudget();
  const draw = async () => {
    const list = await api('/api/pools?hostel=' + encodeURIComponent(profile.hostel));
    if (!$('#pools')) return;
    const seenR = new Set();
    const legends = list.filter(p => p.legend && p.slotKey === 'breakfast' && !seenR.has(p.restaurantId) && seenR.add(p.restaurantId));
    $('#legends').innerHTML = legends.slice(0, 6).map(p => `
      <div class="card" onclick="go('pool/${p.id}')"><div class="emoji">${p.emoji}</div><b style="font-size:13px">${esc(p.restaurantName)}</b>
      <div class="muted">${esc(p.window)} · ${p.joined}/${p.unlockAt}</div></div>`).join('') || '<div class="muted">No legend pools right now</div>';
    $('#pools').innerHTML = list.map(poolCard).join('') || '<div class="muted">No open pools</div>';
  };
  await draw();
  timer = setInterval(draw, 3000);
}
function poolCard(p) {
  const pct = Math.min(100, (p.joined / p.bestAt) * 100);
  const mark = (p.unlockAt / p.bestAt) * 100;
  return `<div class="card pool" onclick="go('pool/${p.id}')">
    <div class="row"><div class="title">${p.emoji} ${esc(p.restaurantName)}</div>${p.legend ? '<span class="chip">Legend</span>' : ''}</div>
    <div class="muted">${esc(p.slotLabel)} · ${esc(p.window)} · drop: ${esc(p.dropPoint)}</div>
    <div class="bar ${p.unlocked ? 'unlocked' : ''}"><i style="width:${pct}%"></i><span class="mark" style="left:${mark}%"></span></div>
    <div class="row"><span class="muted">${p.joined} joined${p.recentNames.length ? ' · ' + esc(p.recentNames.join(', ')) : ''}</span>
      <span>${p.unlocked ? `<span class="fee">₹${p.fee} delivery</span>` : `<span class="muted">${p.unlockAt - p.joined} more to unlock ₹10</span>`}</span></div>
    <div class="row" style="margin-top:4px"><span class="chip grey">⏱ cut-off in ${fmtTime(p.cutoffInSec)}</span>${p.live ? '<span class="chip green">live Swiggy</span>' : ''}</div>
  </div>`;
}
async function renderBudget() {
  const orders = await api('/api/orders?user=' + encodeURIComponent(profile.name));
  const spent = orders.reduce((s, o) => s + o.bill.total, 0);
  const saved = orders.reduce((s, o) => s + o.bill.saved, 0);
  const pct = Math.min(100, (spent / profile.monthlyBudget) * 100);
  const el = $('#budgetCard'); if (!el) return;
  el.innerHTML = `<div class="card"><div class="row"><b>Pocket-money mode</b><span class="muted">${rs(spent)} / ${rs(profile.monthlyBudget)}</span></div>
    <div class="budget"><i style="width:${pct}%"></i></div>
    <div class="muted" style="margin-top:6px">Saved ${rs(saved)} vs solo delivery this month · ${orders.length} pooled orders</div></div>`;
}
function askFromHome(text) {
  const t = text || $('#homeAsk').value.trim();
  if (!t) return;
  go('chat'); setTimeout(() => sendChat(t), 50);
}

// ---------- copilot chat ----------
function renderChat() {
  if (!chat.length) chat.push({ who: 'bot', text: `Namaste ${profile.name}! Main aapka Mess-Skip Copilot hoon. Batao kya khana hai, budget kitna hai aur kab tak — main ${profile.hostel} ke open pools mein best option dhundh dunga.` });
  $('#view').innerHTML = `<h2>🤖 Mess-Skip Copilot</h2><div class="chat" id="chat"></div><div style="height:70px"></div>
    <div class="chatbox"><div class="ask"><input id="chatIn" placeholder="e.g. ₹100 me jain kuch, 10:30 tak" /><button onclick="sendChat()">Send</button></div></div>`;
  $('#chatIn').addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });
  drawChat();
}
function drawChat() {
  const el = $('#chat'); if (!el) return;
  el.innerHTML = chat.map(m => {
    if (m.who === 'me') return `<div class="msg me">${esc(m.text)}</div>`;
    if (m.typing) return `<div class="msg bot typing">Copilot soch raha hai… (mess menu + Swiggy search)</div>`;
    const picks = (m.picks || []).map(pk => `
      <div class="pick"><div class="row"><b>${vegDot(pk.item.veg)}${esc(pk.item.name)}</b><b>${rs(pk.item.price)}</b></div>
        <div class="muted">${pk.emoji} ${esc(pk.restaurantName)}${pk.legend ? ' · ⭐ Legend' : ''}</div>
        ${pk.pool ? `<div class="muted">${esc(pk.pool.slotLabel)} · ${pk.pool.joined}/${pk.pool.unlockAt} joined · delivery <b>₹${pk.pool.fee}</b></div>` : '<div class="muted">No pool yet</div>'}
        <div class="row" style="margin-top:6px"><span class="chip green">~${rs(pk.estTotal)} total · save ${rs(pk.soloTotal - pk.estTotal)}</span>
          ${pk.pool ? `<button class="ghost small" onclick="quickAdd('${pk.pool.id}', ${esc(JSON.stringify(JSON.stringify(pk.item)))})">Join pool →</button>` : ''}</div></div>`).join('');
    const meta = m.intent ? `<div class="muted" style="margin-top:6px">understood: ${esc(m.intent.query)} · ≤${rs(m.intent.budget)}${m.intent.veg ? ' · veg' : ''}${m.intent.jain ? ' · jain' : ''}${m.intent.vrat ? ' · vrat' : ''}${m.usedLLM ? ' · AI' : ''}</div>` : '';
    return `<div class="msg bot">${esc(m.text)}${picks}${meta}</div>`;
  }).join('');
  $('main').scrollTop = 1e6;
}
async function sendChat(text) {
  const input = $('#chatIn');
  const t = text || (input && input.value.trim());
  if (!t) return;
  if (input) input.value = '';
  chat.push({ who: 'me', text: t }, { who: 'bot', typing: true }); drawChat();
  try {
    const r = await api('/api/copilot', { method: 'POST', body: { message: t, profile } });
    chat.pop(); chat.push({ who: 'bot', text: r.reply, picks: r.picks, intent: r.intent, usedLLM: r.usedLLM });
  } catch (e) { chat.pop(); chat.push({ who: 'bot', text: '⚠️ ' + e.message }); if (e.authUrl) toast('Connect Swiggy first'); }
  drawChat();
}
function quickAdd(poolId, itemJson) {
  const item = JSON.parse(itemJson);
  cart[poolId] = cart[poolId] || {};
  cart[poolId][item.id] = { item, qty: (cart[poolId][item.id]?.qty || 0) + 1 };
  go('pool/' + poolId);
}

// ---------- pool detail / menu / bill ----------
async function renderPool(id) {
  $('#view').innerHTML = '<div class="muted">Loading pool…</div>';
  let pool;
  try { pool = await api('/api/pools/' + id); } catch (e) { $('#view').innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  cart[id] = cart[id] || {};
  $('#view').innerHTML = `
    <div class="card"><div class="row"><h2 style="margin:0">${pool.emoji} ${esc(pool.restaurantName)}</h2>${pool.legend ? '<span class="chip">Legend</span>' : ''}</div>
      <div class="muted">${esc(pool.slotLabel)} · arrives ${esc(pool.window)} · ${esc(pool.cutoffText)}</div>
      <div id="poolLive"></div>
      <div class="muted">📍 Drop point: <b>${esc(pool.dropPoint)}</b> — no gate walk, OTP pickup</div></div>
    <h3>Menu <span class="muted">${STATUS.live ? '(live from Swiggy)' : '(demo)'}</span></h3>
    <div class="card" id="menu"><div class="muted">Loading menu…</div></div>
    <div class="card bill" id="bill"></div>
    <div style="height:70px"></div>
    <div class="sticky"><button class="primary" id="joinBtn">Join pool & pay</button></div>`;
  const drawLive = async () => {
    const p = await api('/api/pools/' + id).catch(() => null); if (!p || !$('#poolLive')) return;
    pool = p;
    const pct = Math.min(100, (p.joined / p.bestAt) * 100);
    $('#poolLive').innerHTML = `<div class="bar ${p.unlocked ? 'unlocked' : ''}"><i style="width:${pct}%"></i><span class="mark" style="left:${(p.unlockAt / p.bestAt) * 100}%"></span></div>
      <div class="row"><span class="muted">${p.joined} joined · ₹10 at ${p.unlockAt} · ₹5 at ${p.bestAt}</span><span class="chip grey">⏱ ${fmtTime(p.cutoffInSec)}</span></div>`;
    drawBill();
  };
  const menu = await api(`/api/restaurants/${encodeURIComponent(pool.restaurantId)}/menu?name=${encodeURIComponent(pool.restaurantName)}`)
    .catch(e => ({ items: [], error: e.message }));
  const drawMenu = () => {
    if (!$('#menu')) return;
    $('#menu').innerHTML = menu.error ? `<div class="muted">${esc(menu.error)}</div>` : (menu.items.map(it => {
      const q = cart[id][it.id]?.qty || 0;
      return `<div class="menu-item"><div><div>${vegDot(it.veg)}<b style="font-size:13.5px">${esc(it.name)}</b></div><div class="muted">${rs(it.price)}</div></div>
        ${q ? `<div class="qty"><button data-a="-" data-i="${esc(it.id)}">−</button><span>${q}</span><button data-a="+" data-i="${esc(it.id)}">+</button></div>`
            : `<button class="add" data-a="+" data-i="${esc(it.id)}">ADD</button>`}</div>`;
    }).join('') || '<div class="muted">No items</div>');
    $('#menu').querySelectorAll('button[data-a]').forEach(b => b.onclick = () => {
      const it = menu.items.find(x => String(x.id) === b.dataset.i);
      const cur = cart[id][it.id]?.qty || 0;
      const n = b.dataset.a === '+' ? cur + 1 : cur - 1;
      if (n <= 0) delete cart[id][it.id]; else cart[id][it.id] = { item: it, qty: n };
      drawMenu(); drawBill();
    });
  };
  const drawBill = () => {
    if (!$('#bill')) return;
    const lines = Object.values(cart[id]);
    const sub = lines.reduce((s, l) => s + l.item.price * l.qty, 0);
    const fee = pool.joined + 1 >= pool.bestAt ? 5 : (pool.joined + 1 >= pool.unlockAt ? 10 : 20);
    const disc = sub >= 99 ? 10 : 0;
    const total = sub ? sub + fee + 5 - disc : 0;
    const solo = sub ? sub + 30 + 10 - disc : 0;
    $('#bill').innerHTML = !sub ? '<div class="muted">Add items to see your pooled bill</div>' : `
      <b>Your bill</b>
      <div class="row"><span>Items</span><span>${rs(sub)}</span></div>
      <div class="row"><span>Pool delivery (shared)</span><span>${rs(fee)}</span></div>
      <div class="row"><span>Platform fee (pool rate)</span><span>₹5</span></div>
      ${disc ? `<div class="row"><span>Student coupon (best auto-applied)</span><span>−${rs(disc)}</span></div>` : ''}
      <div class="row total"><span>To pay</span><span>${rs(total)}</span></div>
      <div class="save">💚 You save ${rs(solo - total)} vs ordering solo (${rs(solo)}) — and no walk to the gate.</div>
      ${STATUS.live ? `<label class="muted" style="display:block;margin-top:8px"><input type="checkbox" id="realOrder" ${STATUS.livePlaceOrders ? '' : 'disabled'}/> Place REAL Swiggy order (COD) ${STATUS.livePlaceOrders ? '' : '— disabled (LIVE_PLACE_ORDERS=false)'}</label>` : ''}`;
    $('#joinBtn').disabled = !sub;
    $('#joinBtn').textContent = sub ? `Join pool & pay ${rs(total)}` : 'Add items to join';
  };
  drawMenu(); drawLive();
  timer = setInterval(drawLive, 3000);
  $('#joinBtn').onclick = async () => {
    const items = Object.values(cart[id]).map(l => ({ id: l.item.id, name: l.item.name, price: l.item.price, qty: l.qty }));
    $('#joinBtn').disabled = true; $('#joinBtn').textContent = 'Building cart on Swiggy…';
    try {
      const o = await api(`/api/pools/${id}/join`, { method: 'POST', body: { user: profile.name, hostel: profile.hostel, items, confirmReal: !!$('#realOrder')?.checked } });
      cart[id] = {}; toast('You are in the pool! 🎉'); go('order/' + o.id);
    } catch (e) { toast(e.message, 4000); $('#joinBtn').disabled = false; drawBill(); }
  };
}

// ---------- order tracking ----------
async function renderOrder(id) {
  const draw = async () => {
    let o; try { o = await api('/api/orders/' + id); } catch (e) { $('#view').innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
    if (!location.hash.startsWith('#order/')) return;
    const st = o.stageIndex;
    $('#view').innerHTML = `
      <div class="card"><div class="row"><b>${esc(o.restaurantName)}</b><span class="chip ${st === 4 ? 'green' : ''}">${esc(o.stages[st])}</span></div>
        <div class="muted">${esc(o.slotLabel)} · ${esc(o.window)} · ${esc(o.dropPoint)}</div>
        ${o.pool && o.pool.status === 'open' ? `<div class="muted" style="margin-top:6px">Pool: ${o.pool.joined} joined · locks in ${fmtTime(o.pool.cutoffInSec)} · delivery ₹${o.pool.fee}</div>` : ''}</div>
      <div class="card"><ul class="steps">${o.stages.map((s, i) => `<li class="${i < st ? 'done' : i === st ? 'now' : ''}">${esc(s)}${i === 2 && st >= 2 ? ' — 1 batch ticket for the whole pool' : ''}${i === 3 && st >= 3 ? ' — 1 rider, 1 trip' : ''}</li>`).join('')}</ul>
        ${o.pool && o.pool.status === 'open' ? `<button class="ghost small" onclick="lockNow('${o.poolId}')">⏩ Lock pool now (demo)</button>` : ''}</div>
      <div class="card"><b>Pickup OTP at ${esc(o.dropPoint)}</b><div class="otp" style="margin-top:8px">${st === 4 ? esc(o.otp) : '• • • •'}</div>
        <div class="muted" style="margin-top:6px;text-align:center">${st === 4 ? 'Show this to the Campus Captain / desk' : 'OTP appears when your bag reaches the drop point'}</div></div>
      <div class="card bill"><b>Bill</b>${o.items.map(i => `<div class="row"><span>${i.qty} × ${esc(i.name)}</span><span>${rs(i.price * i.qty)}</span></div>`).join('')}
        <div class="row"><span>Pool delivery</span><span>${rs(o.bill.deliveryFee)}</span></div><div class="row"><span>Platform</span><span>${rs(o.bill.platform)}</span></div>
        ${o.bill.coupon ? `<div class="row"><span>Coupon ${esc(o.bill.coupon.code)}</span><span>−${rs(o.bill.coupon.discount)}</span></div>` : ''}
        <div class="row total"><span>Paid</span><span>${rs(o.bill.total)}</span></div><div class="save">Saved ${rs(o.bill.saved)} vs solo</div>
        <div class="muted" style="margin-top:6px">${o.swiggy.live ? (o.swiggy.orderId ? 'Real Swiggy order #' + esc(o.swiggy.orderId) : 'Real Swiggy cart built · order placement simulated') : 'Demo order'}</div>
        ${o.liveTracking ? `<div class="muted">Swiggy tracking: ${esc(o.liveTracking.status || o.liveTracking.error || '')} ${esc(o.liveTracking.eta || '')}</div>` : ''}</div>`;
  };
  await draw();
  timer = setInterval(draw, 3000);
}
async function lockNow(poolId) { await api(`/api/pools/${poolId}/lock`, { method: 'POST' }); toast('Pool locked — restaurant gets one batch ticket'); }

async function renderOrders() {
  const list = await api('/api/orders?user=' + encodeURIComponent(profile.name));
  $('#view').innerHTML = `<h2>🧾 Your pooled orders</h2><div id="budgetCard"></div>` + (list.map(o => `
    <div class="card pool" onclick="go('order/${o.id}')"><div class="row"><b>${esc(o.restaurantName)}</b><b>${rs(o.bill.total)}</b></div>
    <div class="muted">${esc(o.slotLabel)} · ${esc(o.stages[o.stageIndex])}</div><div class="muted">saved ${rs(o.bill.saved)}</div></div>`).join('') || '<div class="card muted">No orders yet — ask the Copilot!</div>')
    + `<button class="ghost" style="margin-top:8px" onclick="resetProfile()">Change profile</button>`;
  renderBudget();
}
function resetProfile() { profile = null; store.set('profile', null); go('onboard'); render(); }

// ---------- Dineout weekend outing ----------
async function renderOuting() {
  const list = await api('/api/dineout?guests=6');
  $('#view').innerHTML = `<h2>🍽️ Weekend group outing</h2><div class="muted" style="margin-bottom:10px">Dineout tables for your wing/club, with Student Rewards offers.</div>
    <div class="card form"><label>Guests</label><input id="guests" type="number" value="6" /></div>` +
    list.map(r => `<div class="card"><div class="row"><b>${esc(r.name)}</b><span class="chip green">${r.rating}★</span></div>
      <div class="muted">${esc(r.area)} · ₹${r.costForTwo} for two</div><div class="chip" style="margin:6px 0">${esc(r.studentOffer)}</div>
      <div class="seg">${r.slots.map(s => `<button onclick="bookTable('${r.id}','${esc(s)}')">${esc(s)}</button>`).join('')}</div></div>`).join('') +
    `<p class="muted">Demo data. In live mode these come from the Swiggy Dineout MCP server (mcp.swiggy.com/dineout) — use the Console to explore its tools.</p>`;
}
async function bookTable(rid, slot) {
  const r = await api('/api/dineout/book', { method: 'POST', body: { restaurantId: rid, slot, guests: +$('#guests').value || 6 } });
  toast(`Table booked at ${r.restaurant}, ${r.slot} for ${r.guests} ✅ (${r.bookingId})`, 3500);
}

// ---------- admin dashboard ----------
async function renderAdmin() {
  const draw = async () => {
    const s = await api('/api/admin/stats');
    if (!location.hash.startsWith('#admin')) return;
    const maxSlot = Math.max(1, ...s.bySlot.map(x => x.orders));
    const maxH = Math.max(1, ...s.byHostel.map(x => x.orders));
    if (!$('#view')) return;
    $('#view').innerHTML = `<h2>📊 Campus ops dashboard</h2><div class="muted" style="margin-bottom:8px">IIIT Gwalior pilot · live simulation</div>
      <div class="kpis">
        <div class="kpi"><b>${s.orders}</b><small>pooled orders</small></div>
        <div class="kpi"><b>${rs(s.gov)}</b><small>GOV (avg basket ${rs(s.avgBasket)})</small></div>
        <div class="kpi"><b>${s.avgFill}%</b><small>avg pool fill vs unlock</small></div>
        <div class="kpi"><b>${s.lockedRuns}</b><small>rider runs completed</small></div>
      </div>
      <h3>Delivery cost per order</h3>
      <div class="card">
        <div class="hbar"><span>Solo order</span><div class="track"><i class="d" style="width:100%"></i></div><b>${rs(s.costPerOrderSolo)}</b></div>
        <div class="hbar"><span>CampusPool</span><div class="track"><i class="g" style="width:${Math.min(100, (s.costPerOrderPool / s.costPerOrderSolo) * 100)}%"></i></div><b>₹${s.costPerOrderPool}</b></div>
        <div class="muted">Assumes ₹150 per pool run vs ₹40 per solo trip (illustrative — calibrate in pilot).</div></div>
      <h3>Orders by slot</h3><div class="card">${s.bySlot.map(x => `<div class="hbar"><span>${esc(x.slot.replace(' pool', ''))}</span><div class="track"><i style="width:${(x.orders / maxSlot) * 100}%"></i></div><b>${x.orders}</b></div>`).join('')}</div>
      <h3>Orders by hostel</h3><div class="card">${s.byHostel.map(x => `<div class="hbar"><span>${esc(x.hostel)}</span><div class="track"><i class="g" style="width:${(x.orders / maxH) * 100}%"></i></div><b>${x.orders}</b></div>`).join('')}</div>
      <div class="card"><b>AI slot planner (tomorrow)</b><div class="muted" style="margin-top:4px">Dinner rated ${'<'}3★ in 3 hostels → open extra Late-night pools for rolls & thali at 10:30 pm. Breakfast pools for Legends fill fastest in BH-1/BH-2 → add a second bedai batch.</div></div>
      <p class="muted">${s.realStudentOrders} orders from real users in this session · ${s.openPools} pools open now</p>`;
  };
  await draw();
  timer = setInterval(draw, 4000);
}

// ---------- MCP side panel + console ----------
let lastLogId = 0;
async function pollMcp() {
  try {
    const items = await api('/api/mcp/log?since=' + lastLogId);
    if (items.length) {
      lastLogId = Math.max(lastLogId, ...items.map(i => i.id));
      const el = $('#mcpLog');
      el.insertAdjacentHTML('afterbegin', items.map(c => `
        <div class="call"><div class="row"><span class="t">${esc(c.server)}.${esc(c.tool)}</span><span class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✗'} ${c.ms}ms</span></div>
          <div class="s">${new Date(c.time).toLocaleTimeString()} · ${c.mode === 'live' ? 'LIVE' : 'demo'} · ${esc(c.summary || '')}</div>
          <pre>${esc(JSON.stringify(c.args))}</pre>${c.error ? `<pre class="bad">${esc(c.error)}</pre>` : ''}</div>`).join(''));
      while (el.children.length > 60) el.lastChild.remove();
    }
  } catch { /* ignore */ }
  setTimeout(pollMcp, 1500);
}
function toggleConsole() { $('#mcpConsole').classList.toggle('hidden'); }
async function listTools() {
  try { const t = await api('/api/mcp/tools?server=' + $('#cServer').value); $('#cOut').textContent = t.map(x => `${x.name}\n  ${x.description || ''}\n  args: ${JSON.stringify(x.inputSchema?.properties ? Object.keys(x.inputSchema.properties) : [])}`).join('\n\n'); }
  catch (e) { $('#cOut').textContent = e.message; }
}
async function callConsole() {
  try { const args = JSON.parse($('#cArgs').value || '{}'); const r = await api('/api/mcp/call', { method: 'POST', body: { server: $('#cServer').value, tool: $('#cTool').value.trim(), args } }); $('#cOut').textContent = JSON.stringify(r.data ?? r.text, null, 2); }
  catch (e) { $('#cOut').textContent = e.message; }
}

boot();
