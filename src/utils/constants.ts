export const LAYER_A_URL =
  '/assets/aistudio/Moody_Golden-Hour_DSLR_Self-Portrait_7791817c.png';
export const LAYER_B_URL =
  '/assets/aistudio/Natural_DSLR_Mirror_Selfie__1_-Photoroom_773f7578.png';

export const MODEL_ALT_TEXT =
  'Model in a hooded rain shell, smoked visor and face mask, with a black sling bag';

export const FRAME_W = 1440;
export const FRAME_H = 900;
export const MODEL_TOP = -28;
export const MODEL_W = 1440;
export const MODEL_H = 956;
export const TRAIL_W = 360;
export const TRAIL_H = 239;

export interface KitPiece {
  id: 'visor' | 'mask' | 'hood' | 'sling' | 'shell';
  name: string;
  specs: [string, string, string];
  anchorFrame: { x: number; y: number };
}

export const KIT_PIECES: readonly KitPiece[] = [
  {
    id: 'visor',
    name: 'RAIN VISOR',
    specs: ['Smoked anti-fog lens', 'Wraps under the hood', 'Beads and sheds rain'],
    anchorFrame: { x: 705, y: 250 },
  },
  {
    id: 'mask',
    name: 'FILTER MASK',
    specs: ['Washable mesh shell', 'Swap-in filter insert', 'Magnetic quick release'],
    anchorFrame: { x: 708, y: 360 },
  },
  {
    id: 'hood',
    name: 'STORM HOOD',
    specs: ['Three-point adjust', 'Wired brim holds shape', 'Glove-friendly cord locks'],
    anchorFrame: { x: 705, y: 180 },
  },
  {
    id: 'sling',
    name: 'DRY SLING',
    specs: ['Welded roll-top body', 'Four litre volume', 'One-hand buckle release'],
    anchorFrame: { x: 750, y: 740 },
  },
  {
    id: 'shell',
    name: 'TAPED SHELL',
    specs: ['Three-layer membrane', 'Fully taped seams', 'Pit zips for airflow'],
    anchorFrame: { x: 470, y: 600 },
  },
] as const;

export interface NavInfoSpec {
  id: 'home' | 'ideal-books' | 'fav-cam' | 'fav-song' | 'journey' | 'contact';
  label: string;
  action: 'page-home' | 'page-books' | 'page-favcam' | 'page-favsong' | 'spec';
  title: string;
  specs: [string, string, string];
}

export const NAV_ITEMS: readonly NavInfoSpec[] = [
  {
    id: 'home',
    label: 'Home',
    action: 'page-home',
    title: 'HOME',
    specs: ['Opening interactive hero', 'Hover to unmask portrait', 'Scroll or use menu to explore'],
  },
  {
    id: 'ideal-books',
    label: 'Ideal Books',
    action: 'page-books',
    title: 'FOLIO ROOM',
    specs: ['3D orbiting design-book library', '12 interactive hardcover books', 'Drag to throw, search & shelf'],
  },
  {
    id: 'fav-cam',
    label: 'Fav Cam',
    action: 'page-favcam',
    title: 'APERTURE ROW',
    specs: ['Top-down rotating lens ring', '6 serviced vintage cameras', 'Berlin bench & catalog'],
  },
  {
    id: 'fav-song',
    label: 'Fav Song',
    action: 'page-favsong',
    title: 'RECORD WALL',
    specs: ['Record Wall vinyl showcase', '44 pull-out record spines', 'Interactive turntable playback'],
  },
  {
    id: 'journey',
    label: 'Journey',
    action: 'spec',
    title: 'JOURNEY',
    specs: ['Chapters & creative milestones', 'Crafted frames & field notes', 'Personal timeline / archive'],
  },
  {
    id: 'contact',
    label: 'Contact',
    action: 'spec',
    title: 'CONTACT',
    specs: ['Direct studio inquiries', 'Collaborations & projects', 'Open dispatch channel'],
  },
] as const;

export const PARALLAX_DEPTHS = {
  chevrons: 24,
  tags: 20,
  deco: 18,
  wordmark: 14,
  glass: 9,
  texture: 8,
  hud: 7,
} as const;
