export type Tenant = {
  id: string;
  slug: string;
  name: string;
  species: string;
  species_label: string;
  location: string | null;
  accent_color: string;
  logo_url: string | null;
  contact_email: string | null;
  login_photo?: string | null;
  tree_photo?: string | null;
  google_review?: string | null;
  trustpilot_review?: string | null;
};

export type Tree = {
  id: string;
  tenant_id: string;
  number: number;
  code: string;
  package: string;
  tree_name: string | null;
  planted_for: string | null;
  planted_on: string | null;
  row_label: string | null;
  lat: number | null;
  lng: number | null;
  hero_photo: string | null;
  adopted_on: string;
  term_ends_on: string | null;
  oil_deliveries_total: number;
  oil_deliveries_done: number;
  gift_from?: string | null;
  gift_note?: string | null;
};

export type Adoption = {
  tree_id: string;
  role: 'owner' | 'family';
  gift_from: string | null;
  gift_note: string | null;
  unwrapped_at: string | null;
  created_at: string;
};

export type Update = {
  id: string;
  moment: string;
  title: string;
  body: string | null;
  photo: string | null;
  author: string | null;
  created_at: string;
  hearts: number;
  hearted: boolean;
};

export type Message = {
  id: string;
  from_grove: boolean;
  body: string;
  created_at: string;
};

export type Product = {
  id: string; sku: string; kind: 'oil' | 'renewal';
  name_en: string; name_el: string; about_en: string; about_el: string;
  price_cents: number; years: number; stock: number | null; max_qty: number;
  adopter_discount_pct: number; adopter_discount_from: string | null; adopter_discount_until?: string | null; active: boolean;
  /** percent off for this person right now, decided by the server */
  discount: number;
};
export type Rate = { country: string; cents: number };
export type OrderStatus = 'pending' | 'expired' | 'paid' | 'preparing' | 'shipped' | 'delivered' | 'refunded';
export type Order = {
  id: string; number: number; kind: 'oil' | 'renewal'; title_en: string; title_el: string; tree_id: string | null;
  qty: number; unit_cents: number; shipping_cents: number; total_cents: number; country: string | null;
  ship_to: { name?: string; phone?: string; address?: Record<string, string | null> } | null;
  status: OrderStatus; carrier: string | null; tracking: string | null; needs_review: string | null;
  email: string; created_at: string; paid_at: string | null;
};
export type Thread = { tree: Tree; last: Message };
export type QuickReply = { id: string; title: string; body: string };
