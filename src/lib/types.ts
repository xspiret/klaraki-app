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
};

export type Adoption = {
  tree_id: string;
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
