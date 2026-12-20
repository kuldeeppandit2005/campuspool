// DEMO data: fictional Gwalior-style restaurants used when MODE=demo (or when Swiggy is not connected).
// Names are invented for the prototype; in live mode real restaurants come from Swiggy MCP.

export const HOSTELS = ['BH-1', 'BH-2', 'BH-3', 'BH-4', 'Girls Hostel'];

export const RESTAURANTS = [
  {
    id: 'r_bedai', name: 'Naya Bazaar Bedai & Kachori', area: 'Naya Bazaar, Lashkar', legend: true, distanceKm: 5.1,
    cuisine: 'Gwalior breakfast', slotKeys: ['breakfast'], emoji: '🥟',
    items: [
      { id: 'i1', name: 'Bedai (4) + Aloo Sabzi', price: 40, veg: true, jain: false, tags: ['bedai', 'breakfast', 'nashta', 'gwalior'] },
      { id: 'i2', name: 'Bedai + Jalebi Combo', price: 55, veg: true, tags: ['bedai', 'jalebi', 'breakfast', 'nashta', 'sweet', 'gwalior'] },
      { id: 'i3', name: 'Khasta Kachori (2) + Chutney', price: 35, veg: true, tags: ['kachori', 'breakfast', 'nashta', 'snack', 'gwalior'] },
      { id: 'i4', name: 'Hot Jalebi (100 g)', price: 30, veg: true, jain: true, tags: ['jalebi', 'sweet', 'breakfast'] },
      { id: 'i5', name: 'Samosa (2)', price: 30, veg: true, tags: ['samosa', 'snack', 'chai'] }
    ]
  },
  {
    id: 'r_poha', name: 'Lashkar Poha House', area: 'Daal Bazaar', legend: true, distanceKm: 4.6,
    cuisine: 'Indori-style poha', slotKeys: ['breakfast', 'snack'], emoji: '🍛',
    items: [
      { id: 'p1', name: 'Poha with Sev & Jeeravan', price: 35, veg: true, tags: ['poha', 'breakfast', 'nashta', 'light'] },
      { id: 'p2', name: 'Jain Poha (no onion)', price: 40, veg: true, jain: true, tags: ['poha', 'jain', 'breakfast', 'nashta'] },
      { id: 'p3', name: 'Poha + Jalebi', price: 55, veg: true, tags: ['poha', 'jalebi', 'breakfast', 'nashta', 'sweet'] },
      { id: 'p4', name: 'Sabudana Khichdi (vrat)', price: 60, veg: true, jain: true, vrat: true, tags: ['sabudana', 'vrat', 'fast', 'navratri', 'light'] },
      { id: 'p5', name: 'Masala Chai', price: 15, veg: true, jain: true, tags: ['chai', 'tea', 'snack'] }
    ]
  },
  {
    id: 'r_rolls', name: 'Fort View Rolls & Shakes', area: 'Morena Link Road', legend: false, distanceKm: 2.2,
    cuisine: 'Rolls, wraps, shakes', slotKeys: ['late', 'snack', 'midnight'], emoji: '🌯',
    items: [
      { id: 'f1', name: 'Paneer Tikka Roll', price: 99, veg: true, tags: ['roll', 'paneer', 'late', 'night'] },
      { id: 'f2', name: 'Veg Masala Roll', price: 79, veg: true, tags: ['roll', 'late', 'night', 'cheap'] },
      { id: 'f3', name: 'Egg Double Roll', price: 89, veg: false, egg: true, tags: ['roll', 'egg', 'late', 'night'] },
      { id: 'f4', name: 'Chicken Tikka Roll', price: 129, veg: false, tags: ['roll', 'chicken', 'nonveg', 'late'] },
      { id: 'f5', name: 'Cold Coffee', price: 69, veg: true, jain: true, tags: ['shake', 'coffee', 'cold'] },
      { id: 'f6', name: 'Oreo Shake', price: 89, veg: true, tags: ['shake', 'sweet', 'cold'] }
    ]
  },
  {
    id: 'r_maggi', name: 'Midnight Maggi Point', area: 'Near Thatipur', legend: false, distanceKm: 3.0,
    cuisine: 'Maggi, momos, sandwiches', slotKeys: ['late', 'midnight'], emoji: '🍜',
    items: [
      { id: 'm1', name: 'Masala Maggi', price: 49, veg: true, tags: ['maggi', 'late', 'night', 'cheap', 'midnight'] },
      { id: 'm2', name: 'Cheese Butter Maggi', price: 69, veg: true, tags: ['maggi', 'cheese', 'late', 'midnight'] },
      { id: 'm3', name: 'Veg Steam Momos (8)', price: 70, veg: true, tags: ['momos', 'late', 'snack'] },
      { id: 'm4', name: 'Paneer Fried Momos (8)', price: 99, veg: true, tags: ['momos', 'paneer', 'late'] },
      { id: 'm5', name: 'Grilled Veg Sandwich', price: 75, veg: true, tags: ['sandwich', 'snack', 'late'] }
    ]
  },
  {
    id: 'r_thali', name: 'Chambal Rasoi Thali', area: 'City Centre', legend: false, distanceKm: 6.3,
    cuisine: 'North Indian thali', slotKeys: ['snack', 'late'], emoji: '🍱',
    items: [
      { id: 't1', name: 'Mini Veg Thali (2 roti, dal, sabzi, rice)', price: 99, veg: true, tags: ['thali', 'dinner', 'ghar', 'homely', 'dal'] },
      { id: 't2', name: 'Paneer Butter Masala + 3 Roti', price: 149, veg: true, tags: ['paneer', 'dinner', 'roti'] },
      { id: 't3', name: 'Jain Thali (no onion-garlic)', price: 119, veg: true, jain: true, tags: ['thali', 'jain', 'dinner'] },
      { id: 't4', name: 'Vrat Thali (sabudana, aloo, kuttu puri)', price: 129, veg: true, jain: true, vrat: true, tags: ['vrat', 'fast', 'navratri', 'thali'] },
      { id: 't5', name: 'Dal Makhani + Jeera Rice', price: 119, veg: true, tags: ['dal', 'rice', 'dinner'] }
    ]
  },
  {
    id: 'r_biryani', name: 'Morena Road Biryani Co.', area: 'Morar', legend: false, distanceKm: 4.0,
    cuisine: 'Biryani', slotKeys: ['late'], emoji: '🍗',
    items: [
      { id: 'b1', name: 'Veg Dum Biryani (half)', price: 119, veg: true, tags: ['biryani', 'rice', 'dinner'] },
      { id: 'b2', name: 'Egg Biryani (half)', price: 129, veg: false, egg: true, tags: ['biryani', 'egg', 'dinner'] },
      { id: 'b3', name: 'Chicken Dum Biryani (half)', price: 159, veg: false, tags: ['biryani', 'chicken', 'nonveg', 'dinner'] }
    ]
  },
  {
    id: 'r_pizza', name: 'City Centre Pizza Co.', area: 'City Centre', legend: false, distanceKm: 6.0,
    cuisine: 'Pizza, garlic bread', slotKeys: ['late', 'midnight'], emoji: '🍕',
    items: [
      { id: 'z1', name: 'Margherita (7")', price: 129, veg: true, tags: ['pizza', 'cheese', 'party'] },
      { id: 'z2', name: 'Paneer Makhani Pizza (7")', price: 169, veg: true, tags: ['pizza', 'paneer', 'party'] },
      { id: 'z3', name: 'Garlic Bread Sticks', price: 89, veg: true, tags: ['garlic', 'snack', 'party'] }
    ]
  },
  {
    id: 'r_sweets', name: 'Bada Market Mithai & Cakes', area: 'Bada, Lashkar', legend: true, distanceKm: 5.5,
    cuisine: 'Mithai, birthday cakes', slotKeys: ['midnight', 'snack'], emoji: '🎂',
    items: [
      { id: 's1', name: 'Gwalior Gajak (250 g)', price: 120, veg: true, jain: true, tags: ['gajak', 'sweet', 'gwalior', 'mithai'] },
      { id: 's2', name: 'Boondi Laddoo (4)', price: 60, veg: true, jain: true, tags: ['laddoo', 'sweet', 'mithai', 'vrat'] },
      { id: 's3', name: 'Chocolate Truffle Cake (½ kg)', price: 449, veg: true, tags: ['cake', 'birthday', 'party', 'sweet'] },
      { id: 's4', name: 'Rasmalai (2)', price: 80, veg: true, tags: ['rasmalai', 'sweet', 'mithai'] }
    ]
  }
];

// Delivery slots built around mess timings & hostel gate rules.
export const SLOTS = [
  { key: 'breakfast', label: 'Breakfast pool', window: '7:45–8:15 am', cutoffText: 'order by 7:15 am', demoCutoffMin: 18 },
  { key: 'snack', label: 'Chai-snack pool', window: '5:30–6:00 pm', cutoffText: 'order by 5:00 pm', demoCutoffMin: 26 },
  { key: 'late', label: 'Late-night pool', window: '10:30–10:45 pm', cutoffText: 'order by 10:00 pm', demoCutoffMin: 12 },
  { key: 'midnight', label: 'Midnight pool', window: '11:30–11:45 pm', cutoffText: 'order by 11:00 pm', demoCutoffMin: 34 }
];

// Crowd-sourced mess menu (posted by mess secretaries / rated by students). Rating out of 5.
const WEEK = [
  { breakfast: ['Aloo Paratha', 4.1], lunch: ['Rajma Chawal', 3.9], snacks: ['Bread Pakoda', 3.2], dinner: ['Lauki Chana, Dal, Rice', 2.1] },
  { breakfast: ['Poha', 3.0], lunch: ['Kadhi Chawal', 3.4], snacks: ['Tea + Biscuit', 2.4], dinner: ['Paneer Do Pyaza', 4.3] },
  { breakfast: ['Upma', 2.3], lunch: ['Chole Rice', 3.8], snacks: ['Samosa', 3.9], dinner: ['Tinda Sabzi, Dal', 1.9] },
  { breakfast: ['Idli Sambar', 3.5], lunch: ['Aloo Gobhi, Dal', 2.8], snacks: ['Maggi', 3.6], dinner: ['Egg Curry / Kofta', 3.7] },
  { breakfast: ['Bread Omelette / Butter', 3.3], lunch: ['Veg Pulao, Raita', 3.1], snacks: ['Tea + Rusk', 2.2], dinner: ['Mix Veg, Dal Fry', 2.6] },
  { breakfast: ['Chole Bhature', 4.4], lunch: ['Dal Baati', 3.9], snacks: ['Pav Bhaji', 4.0], dinner: ['Kaddu, Dal, Rice', 2.0] },
  { breakfast: ['Masala Dosa', 4.2], lunch: ['Special Thali', 4.0], snacks: ['Jalebi', 3.8], dinner: ['Khichdi, Papad', 2.5] }
];

export function messMenuToday(hostel = 'BH-2') {
  const d = new Date().getDay();
  const day = WEEK[(d + HOSTELS.indexOf(hostel) + 7) % 7] || WEEK[0];
  const meals = Object.entries(day).map(([meal, [dish, rating]]) => ({
    meal, dish, rating, weak: rating < 3
  }));
  return { hostel, date: new Date().toDateString(), meals };
}

export const DINEOUT = [
  { id: 'd1', name: 'Rooftop Fort View Cafe', area: 'Near Gwalior Fort', costForTwo: 600, studentOffer: '20% off on bills above ₹799 (Student Rewards)', slots: ['7:00 pm', '8:00 pm', '9:00 pm'], rating: 4.3 },
  { id: 'd2', name: 'Scindia Spice Kitchen', area: 'City Centre', costForTwo: 700, studentOffer: '20% off on bills above ₹799 (Student Rewards)', slots: ['7:30 pm', '8:30 pm'], rating: 4.1 },
  { id: 'd3', name: 'Lashkar Courtyard Dhaba', area: 'Lashkar', costForTwo: 450, studentOffer: 'Free dessert for groups of 6+', slots: ['1:00 pm', '8:00 pm', '9:30 pm'], rating: 4.0 }
];
