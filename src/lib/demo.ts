import type { Adoption, Message, Tenant, Tree, Update } from './types';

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
  contact_email: 'info@klaraki.com'
};

export const demoTree: Tree = {
  id: 'demo-tree-24',
  tenant_id: 'demo-tenant',
  number: 24,
  code: 'KLR-24-DEMO',
  package: 'New Roots',
  tree_name: 'Γιαγιά Μαρία',
  planted_for: 'Mum',
  planted_on: '2026-10-21',
  row_label: 'Row 3',
  lat: 36.791412,
  lng: 21.898034,
  hero_photo: '/demo/scene_planting.jpg'
};

export const demoAdoption: Adoption = {
  tree_id: demoTree.id,
  gift_from: 'Maria K.',
  gift_note: 'For Mum, who taught us that good things grow slowly. Merry Christmas! Maria',
  unwrapped_at: null,
  created_at: daysAgo(38)
};

export const demoUpdates: Update[] = [
  { id: 'u1', moment: 'rain', title: 'First winter rain', author: 'Giorgos',
    body: 'The first proper rain of the season. Perfect for her new roots. We checked her stake and her ribbon is holding tight.',
    photo: '/demo/scene_grove.jpg', created_at: daysAgo(2), hearts: 12, hearted: false },
  { id: 'u2', moment: 'planted', title: 'Planted in the red earth', author: 'Anna',
    body: 'She is in the ground, in row 3, right next to the old trees. Welcome to the grove!',
    photo: '/demo/scene_planting.jpg', created_at: daysAgo(38), hearts: 31, hearted: false },
  { id: 'u3', moment: 'grove', title: 'A quiet night in Koroni', author: 'Giorgos',
    body: 'The harvest is over and the grove is resting. Next up: blossom season in spring.',
    photo: '/demo/scene_night.jpg', created_at: daysAgo(41), hearts: 8, hearted: false }
];

export const demoMessages: Message[] = [
  { id: 'm1', from_grove: true, created_at: daysAgo(30),
    body: 'Welcome to the grove! Your tree is planted in row 3, right next to the old trees. Ask us anything, any time.' },
  { id: 'm2', from_grove: false, created_at: daysAgo(3), body: 'Thank you! Does she need anything for the winter?' },
  { id: 'm3', from_grove: true, created_at: daysAgo(2),
    body: 'Just rain, and we’ve had plenty this week. We check her stake and ribbon every time we pass by.' }
];
