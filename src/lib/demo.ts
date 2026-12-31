import type { Adoption, Message, Order, Product, Rate, Tenant, Tree, Update } from './types';

const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();


export const demoTenant: Tenant = {
  id: 'demo-tenant',
  slug: 'klaraki',
  name: 'Klaraki',
  species: 'olive',
  species_label: 'olive tree',
  location: 'Koroni, Messinia, Greece',
  accent_color: '#3d4a1f',
  logo_url: '/logo.png',
  contact_email: 'info@klaraki.com',
  login_photo: 'https://klaraki.com/airo-assets/images/pages/home/family-2',
  tree_photo: 'https://klaraki.com/airo-assets/images/pages/home/journey-field'
};

export const demoTree: Tree = {
  id: 'demo-tree-24',
  tenant_id: 'demo-tenant',
  number: 24,
  code: 'KLR-24-DEMO',
  package: 'Whole Tree',
  tree_name: 'Γιαγιά Μαρία',
  planted_for: 'Mum',
  planted_on: daysAgo(38).slice(0, 10),
  row_label: 'Row 3',
  lat: 36.791412,
  lng: 21.898034,
  hero_photo: 'https://klaraki.com/airo-assets/images/pages/home/journey-field',
  adopted_on: daysAgo(47).slice(0, 10),
  term_ends_on: '2029-12-31',
  oil_deliveries_total: 3,
  oil_deliveries_done: 0
};

export const demoAdoption: Adoption = {
  tree_id: demoTree.id,
  role: 'family',
  gift_from: 'Maria K.',
  gift_note: 'For Mum, who taught us that good things grow slowly. Merry Christmas! Maria',
  unwrapped_at: null,
  created_at: daysAgo(38)
};

export const demoUpdates: Update[] = [
  { id: 'u1', moment: 'rain', title: 'First winter rain', author: 'Giorgos',
    body: 'The first proper rain of the season. Perfect for her new roots. We checked her stake and her ribbon is holding tight.',
    photo: 'https://klaraki.com/airo-assets/images/pages/home/family-2', created_at: daysAgo(2), hearts: 12, hearted: false },
  { id: 'u2', moment: 'planted', title: 'Planted in the red earth', author: 'Anna',
    body: 'She is in the ground, in row 3, right next to the old trees. Welcome to the grove!',
    photo: 'https://klaraki.com/airo-assets/images/pages/home/journey-field', created_at: daysAgo(38), hearts: 31, hearted: false },
  { id: 'u3', moment: 'grove', title: 'A quiet night in Koroni', author: 'Giorgos',
    body: 'The harvest is over and the grove is resting. Next up: blossom season in spring.',
    photo: 'https://klaraki.com/airo-assets/images/pages/home/journey-field', created_at: daysAgo(41), hearts: 8, hearted: false }
];

export const demoMessages: Message[] = [
  { id: 'm1', from_grove: true, created_at: daysAgo(30),
    body: 'Welcome to the grove! Your tree is planted in row 3, right next to the old trees. Ask us anything, any time.' },
  { id: 'm2', from_grove: false, created_at: daysAgo(3), body: 'Thank you! Does she need anything for the winter?' },
  { id: 'm3', from_grove: true, created_at: daysAgo(2),
    body: 'Just rain, and we’ve had plenty this week. We check her stake and ribbon every time we pass by.' }
];

export const demoProducts: Product[] = [
  { id: 'p1', sku: 'oil-1500', kind: 'oil', name_en: 'Extra virgin olive oil, 1.5 L', name_el: 'Εξαιρετικό παρθένο ελαιόλαδο, 1,5 L',
    about_en: '3 tins of 500 ml from our family grove in Koroni.', about_el: '3 δοχεία των 500 ml από τον οικογενειακό μας ελαιώνα στην Κορώνη.',
    price_cents: 6900, years: 0, stock: 4, max_qty: 3, adopter_discount_pct: 10, adopter_discount_from: '2027-10-01', active: true, discount: 0 },
  { id: 'p2', sku: 'renew-1y', kind: 'renewal', name_en: 'Keep my tree for one more year', name_el: 'Κρατάω το δέντρο μου έναν χρόνο ακόμη',
    about_en: 'Your plaque stays, and you keep getting its yearly photo and news.', about_el: 'Η πινακίδα σου μένει και συνεχίζεις να παίρνεις την ετήσια φωτογραφία και τα νέα του.',
    price_cents: 2900, years: 1, stock: null, max_qty: 1, adopter_discount_pct: 0, adopter_discount_from: null, active: true, discount: 0 }
];
export const demoRates: Rate[] = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE US GB CA AU'.split(' ')
  .map((country) => ({ country, cents: ['US', 'GB', 'CA', 'AU'].includes(country) ? 3000 : 0 }));
export const demoOrders: Order[] = [
  { id: 'o1', number: 1001, kind: 'oil', title_en: demoProducts[0].name_en, title_el: demoProducts[0].name_el, tree_id: null, qty: 1, unit_cents: 6900,
    shipping_cents: 0, total_cents: 6900, country: 'DE', ship_to: { name: 'Maria K.', address: { line1: 'Musterstr. 1', postal_code: '10115', city: 'Berlin', country: 'DE' } },
    status: 'shipped', carrier: 'FedEx', tracking: 'DEMO-0000', needs_review: null, email: 'maria@example.com', created_at: daysAgo(6), paid_at: daysAgo(6) }
];
