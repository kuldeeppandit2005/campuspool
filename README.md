# CampusPool by Swiggy — Prototype (IIIT Gwalior)

Hostel ke liye slot-pooled delivery + AI **Mess-Skip Copilot**, Swiggy MCP par bana hua.
Ek restaurant × ek slot × ek hostel ke saare orders → **ek rider trip** → hostel ka **Drop Point** → delivery fee sirf ₹5–10.

---

## 1. Chalane ka tarika (5 minute)

Zaroorat: **Node.js 18 ya usse naya** (https://nodejs.org se LTS install karo).

```bash
cd campuspool
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm start
```

Browser mein kholo: **http://localhost:3000**

Desktop par left side phone-style app dikhega aur right side **"Swiggy MCP calls"** panel. Video record karte waqt dono ek saath dikhte hain.

---

## 2. Do modes

| Mode | Kab use karein | Kya hota hai |
|---|---|---|
| `MODE=demo` (default) | Practice aur video recording | Gwalior demo data. MCP panel mein wahi tool names dikhte hain jo live mein chalte hain (label: *demo*). Swiggy login nahi chahiye. |
| `MODE=live` | Asli Swiggy MCP dikhana ho | Top-right **Connect Swiggy** → Swiggy ka phone + OTP login (OAuth) → asli restaurants, menu, cart, coupons aur bill Swiggy se aate hain. |

### Live mode setup
1. `.env` mein `MODE=live` set karo aur `npm start` dobara chalao.
2. App mein **Connect Swiggy** dabao → phone + OTP se login karo → app par wapas aa jaoge.
3. Apne Swiggy account mein hostel ka address pehle se save hona chahiye (app `get_addresses` se default address uthata hai).
4. **Safety:** `LIVE_PLACE_ORDERS=false` (default) rehne par asli cart Swiggy par ban jaata hai, lekin order *place nahi hota* (simulate hota hai). Asli order ke liye `true` karo aur bill page par checkbox tick karo. Orders COD hote hain aur Builders Club ki limit ₹1000 hai.

> Redirect URI `http://localhost:3000/oauth/callback` hai. Swiggy ke docs ke hisaab se localhost development ke liye allowed hai aur redirect exact-match hota hai. Agar login par redirect error aaye to builders@swiggy.in se ye URI allowlist karwao, ya `BASE_URL`/`PORT` unke allowlisted URI se match karo.

### Optional: real AI
`.env` mein `ANTHROPIC_API_KEY` daalne par Copilot LLM se Hinglish samjhega. Key ke bina bhi built-in Hinglish parser kaam karta hai — budget (₹120), veg/Jain/vrat, slot (subah/raat) aur cravings (bedai, maggi, roll, thali…) samajh leta hai.

---

## 3. Screens (video mein yahi dikhana hai)

1. **Onboarding:** naam, hostel (BH-1…GH), veg/egg/non-veg/Jain, monthly budget.
2. **Home:** aaj ka mess menu ratings ke saath (weak dish laal), Copilot box, pocket-money meter, ⭐ Gwalior Legends (breakfast), open pools — har pool ka fill bar, cut-off timer aur fee live update hota hai.
3. **Copilot:** Hinglish mein maango → mess menu + budget + diet + open pools dekh kar 2–3 options → **Join pool**.
4. **Pool page:** menu, qty, pooled bill (delivery ₹10/₹5, platform ₹5, best coupon) aur "solo se kitna bacha".
5. **Order tracking:** Pool open → locked → restaurant batch cooking → rider pickup → drop point + **OTP**. Demo mein "⏩ Lock pool now" se poora flow ~30 second mein chalta hai.
6. **Outing:** weekend Dineout group table booking (demo data).
7. **Admin:** pooled orders, GOV, fill %, **delivery cost per order: solo vs pool**, slot/hostel charts, AI slot planner.
8. **MCP panel + Console:** har tool call (tool, args, time). Console se live mode mein kisi bhi tool ko list/call kar sakte ho (order wale tools tab tak blocked rehte hain jab tak `LIVE_PLACE_ORDERS=false` hai).

---

## 4. Swiggy MCP tools used (Food server, `mcp.swiggy.com/food`)

| Step | Tool | Arguments |
|---|---|---|
| Hostel address | `get_addresses` | `{}` |
| Copilot search | `search_menu` (fallback `search_restaurants`) | `{ addressId, query }` |
| Menu | `get_restaurant_menu` | `{ addressId, restaurantId }` |
| Student's cart | `update_food_cart` | `{ addressId, restaurantId, restaurantName, cartItems:[{menu_item_id, quantity}] }` |
| Best coupon | `fetch_food_coupons` → `apply_food_coupon` | `{ restaurantId, addressId }` / `{ couponCode, addressId }` |
| Bill | `get_food_cart` | `{ addressId, restaurantName }` → `pricing.to_pay` |
| Order | `place_food_order` | `{ addressId, paymentMethod: "Cash" }` (kabhi blindly retry nahi; fail par `get_food_orders` check) |
| Tracking | `track_food_order` | `{ orderId }` |

**Pool logic** (kaun join hua, fee, cut-off, batch, drop point, OTP) hamare apne backend mein simulate hota hai, kyunki Swiggy MCP mein har user ka cart alag hota hai. Har student ke apne items unke asli Swiggy cart mein jaate hain. Pitch mein ye honestly bolo: *"production mein ye Swiggy ke batching/route engine mein jayega."*

---

## 5. Files

```
server/index.js    Express API + routes
server/mcp.js      Swiggy MCP client: OAuth 2.1 + PKCE + Dynamic Client Registration
server/swiggy.js   Food tools wrapper (live / demo) + response parsing
server/pools.js    CampusPool engine: slots, fee rules, lock, batch timeline, admin stats
server/copilot.js  Mess-Skip Copilot (Hinglish parser + optional LLM)
server/mock.js     Gwalior demo restaurants, mess menu, slots, Dineout
public/            App UI (index.html, styles.css, app.js)
data/              Saved Swiggy login tokens (git ya submission mein mat daalna)
```

Pool rules `server/pools.js` ke `POOL_RULES` mein hain (unlock at 8, best at 15, ₹150/run). Apne survey ke numbers aane ke baad inhe update karo.

---

## 6. Demo video script (3–4 min)

1. **0:00–0:25** Problem: gate wali photo / WhatsApp pool ka screenshot + survey ka ek stat.
2. **0:25–1:40** Home → mess menu mein "Kaddu 2★" → Copilot: *"Aaj mess me kaddu hai, ₹120 me veg, 10:30 tak"* → option → Join pool → bill (₹X bache) → pay → tracking. Right side MCP panel point karo.
3. **1:40–2:20** "Bedai breakfast" quick chip → Legends pool bharta hua dikhao (dusre students join ho rahe hain).
4. **2:20–2:50** "Lock pool now" → batch cooking → 1 rider → drop point OTP.
5. **2:50–3:20** Admin: cost/order solo ₹40 vs pool ₹10–15, slot charts.
6. **3:20–3:40** Close: *"CampusPool — har mess-skip ek Swiggy order, profitably."*

Tip: agar live mode mein asli order place nahi kar rahe ho to video mein bolo "placement simulated" — judges ko honesty pasand hai.

⚠️ Competition rule: prototype/video ko Swiggy ki approval ke bina public mat karo (YouTube unlisted / Drive private rakho).
