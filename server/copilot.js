// Mess-Skip Copilot: understands a Hinglish request, checks today's mess menu, budget & diet,
// searches Swiggy (Food MCP: search_menu), and recommends items that have an open pool for the hostel.
import { messMenuToday, RESTAURANTS, SLOTS } from './mock.js';
import { searchDishes, isLive } from './swiggy.js';
import * as pools from './pools.js';

const CRAVINGS = [
  [/vrat|fast|upvas|navratri|sabudana|ekadashi/, 'vrat sabudana'],
  [/bedai|nashta|breakfast|subah|morning/, 'bedai poha kachori breakfast'],
  [/poha/, 'poha'], [/kachori/, 'kachori'], [/jalebi|meetha|sweet|dessert|mithai/, 'jalebi sweet'],
  [/samosa|chai|tea|snack/, 'samosa chai snack'], [/maggi|noodle/, 'maggi'], [/momo/, 'momos'],
  [/roll|wrap|kathi/, 'roll'], [/biryani/, 'biryani'], [/pizza/, 'pizza'], [/paneer/, 'paneer'],
  [/thali|ghar|homely|dal|roti|khana/, 'thali dal'], [/shake|coffee|cold/, 'shake coffee'],
  [/cake|birthday|bday/, 'cake birthday'], [/sandwich/, 'sandwich'], [/vrat|fast|upvas|navratri|sabudana/, 'vrat sabudana'],
  [/late|raat|night|midnight|neend|coding|assignment/, 'maggi roll late']
];

export function parseRules(msg, profile = {}) {
  const m = (msg || '').toLowerCase();
  const budgetMatch = m.match(/(?:₹|rs\.?|inr)\s*(\d{2,4})|(\d{2,4})\s*(?:₹|rs|rupay|rupee|ke andar|tak|me|mein)/);
  const budget = budgetMatch ? parseInt(budgetMatch[1] || budgetMatch[2], 10) : null;
  const nonveg = /non[\s-]?veg|chicken|mutton|egg|anda/.test(m);
  const veg = !nonveg && (/\bveg\b|vegetarian|shakahari/.test(m) || profile.diet === 'veg' || profile.diet === 'jain');
  const jain = /jain|no onion|bina pyaaz|no garlic/.test(m) || profile.diet === 'jain';
  const vrat = /vrat|fast|upvas|navratri|sabudana/.test(m);
  let query = '';
  for (const [re, q] of CRAVINGS) if (re.test(m)) { query = q; break; }
  let slotKey = null;
  if (/subah|breakfast|nashta|morning|kal subah/.test(m)) slotKey = 'breakfast';
  else if (/shaam|evening|chai|snack/.test(m)) slotKey = 'snack';
  else if (/midnight|12 baje|late late|11/.test(m)) slotKey = 'midnight';
  else if (/raat|night|dinner|10/.test(m)) slotKey = 'late';
  const messComplaint = /mess|lauki|tinda|kaddu|bekar|bakwas|boring|achha nahi|accha nahi/.test(m);
  return { query, budget, veg, nonveg, jain, vrat, slotKey, messComplaint };
}

async function parseLLM(msg, profile, mess) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || 'claude-sonnet-5-5',
        max_tokens: 300,
        system: 'You extract a food-ordering intent for a hostel student app in Gwalior, India. The user writes Hinglish. ' +
          'Return ONLY compact JSON with keys: query (2-4 English/Hindi dish keywords to search a food menu, e.g. "paneer roll"), ' +
          'budget (number in rupees or null), veg (bool), nonveg (bool), jain (bool), vrat (bool), ' +
          'slotKey (one of breakfast, snack, late, midnight or null), messComplaint (bool), ' +
          'reply (one friendly Hinglish sentence, max 20 words, no promises about prices).',
        messages: [{ role: 'user', content: `Profile: ${JSON.stringify(profile)}\nToday's mess: ${JSON.stringify(mess.meals)}\nMessage: ${msg}` }]
      })
    });
    if (!res.ok) return null;
    const j = await res.json();
    const text = (j.content || []).map(c => c.text || '').join('');
    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return parsed;
  } catch { return null; }
}

function dietOk(item, intent) {
  if (intent.vrat && !item.vrat && !/sabudana|vrat|kuttu|laddoo/i.test(item.name)) return false;
  if (intent.jain && item.jain === false) return false;
  if (intent.jain && !isLive() && item.jain !== true) return false;   // demo data has explicit Jain flags
  if (intent.jain && item.jain === undefined && /onion|garlic|pyaz|lahsun/i.test(item.name)) return false;
  if (intent.veg && item.veg === false) return false;
  return true;
}

export async function ask({ message, profile = {} }) {
  const hostel = profile.hostel || 'BH-2';
  const mess = messMenuToday(hostel);
  const llm = await parseLLM(message, profile, mess);
  const intent = { ...parseRules(message, profile), ...(llm || {}) };
  const budget = intent.budget || profile.perMealBudget || 150;

  const weakMeal = mess.meals.find(x => x.weak && (x.meal === 'dinner' || x.meal === 'breakfast'));
  let query = intent.query;
  if (!query) query = intent.slotKey === 'breakfast' ? 'bedai poha kachori' : (weakMeal ? 'thali roll maggi' : 'roll thali maggi');

  let found = await searchDishes(query);
  found = found.filter(i => dietOk(i, intent) && i.price <= budget);

  // one best item per restaurant, prefer restaurants with an open pool near unlock
  const byRest = new Map();
  for (const it of found) if (!byRest.has(it.restaurantId)) byRest.set(it.restaurantId, it);
  let picks = [...byRest.values()].map(it => {
    let pool = pools.findOpenPool(it.restaurantId, hostel);
    if (!pool && isLive()) pool = pools.ensurePool({ restaurantId: it.restaurantId, restaurantName: it.restaurantName, hostel, slotKey: intent.slotKey || 'late' });
    const pv = pool ? pools.view(pool) : null;
    const rest = RESTAURANTS.find(r => r.id === it.restaurantId);
    const fee = pv ? pv.fee : pools.POOL_RULES.soloFee;
    return {
      item: { id: it.id, name: it.name, price: it.price, veg: it.veg },
      restaurantId: it.restaurantId, restaurantName: it.restaurantName, legend: !!rest?.legend, emoji: rest?.emoji || '🍽️',
      pool: pv, estTotal: it.price + fee + pools.POOL_RULES.poolPlatform,
      soloTotal: it.price + pools.POOL_RULES.soloFee + pools.POOL_RULES.soloPlatform
    };
  });
  if (intent.slotKey) picks.sort((a, b) => (b.pool?.slotKey === intent.slotKey) - (a.pool?.slotKey === intent.slotKey));
  picks.sort((a, b) => ((b.pool ? b.pool.joined / b.pool.unlockAt : 0) - (a.pool ? a.pool.joined / a.pool.unlockAt : 0)) * 0.5 + (a.estTotal - b.estTotal) / 100);
  picks = picks.slice(0, 3);

  let reply;
  if (!picks.length) {
    reply = `Hmm, ₹${budget} ke andar ${intent.veg ? 'veg ' : ''}kuch match nahi hua. Budget thoda badhao ya "maggi", "roll", "thali" try karo.`;
  } else {
    const intro = intent.messComplaint && weakMeal
      ? `Haan, aaj ${weakMeal.meal} mein "${weakMeal.dish}" hai (${weakMeal.rating}★) — samajh sakta hoon 😅. `
      : (llm?.reply ? llm.reply + ' ' : '');
    const top = picks[0];
    const poolLine = top.pool
      ? (top.pool.unlocked
        ? `${top.pool.slotLabel} (${top.pool.window}) mein ${top.pool.joined} log already hain, delivery sirf ₹${top.pool.fee}.`
        : `${top.pool.slotLabel} (${top.pool.window}) mein ${top.pool.joined} log hain — ${top.pool.unlockAt - top.pool.joined} aur aaye to delivery ₹10.`)
      : '';
    reply = `${intro}₹${budget} ke andar ${picks.length} option${picks.length > 1 ? 's' : ''} mile${intent.veg ? ' (veg)' : ''}${intent.jain ? ' (Jain)' : ''}${intent.vrat ? ' (vrat)' : ''}. ${poolLine} Solo order se ~₹${top.soloTotal - top.estTotal} bachenge.`;
  }
  return { reply, intent: { ...intent, budget, query }, picks, mess, usedLLM: !!llm, live: isLive() };
}

export function slotsInfo() { return SLOTS; }
