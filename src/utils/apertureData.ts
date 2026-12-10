const AR_PNG_BASE =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_';

export function arImgUrl(id: string, width: number): string {
  const pngUrl = `${AR_PNG_BASE}${id}.png`;
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(pngUrl)}&w=${width}&q=85`;
}

export const AR_CAMERA_IDS = {
  cam1: '20261123_063459_193f84da-199e-41b5-8799-928ad67fd4e7',
  cam2: '20261123_063501_0cebf6fd-58cd-4cff-83c8-ecaa026bc315',
  cam3: '20261123_063500_3aaf0fbc-be7e-4aaa-b9e3-c05576fca584',
  cam4: '20261123_063501_5bb9fba1-e90d-42a3-86de-f3781bf93890',
  cam5: '20261123_063500_febed648-3445-48b8-8a77-95ed640de074',
  cam6: '20261123_063459_46765ae9-cef1-4d57-be66-cf4874b98c88',
} as const;

export const AR_ACCESSORY_IDS = {
  a1: '20261123_063500_52268785-384c-458a-bba8-48e8e31dc1b7',
  a2: '20261123_063500_5da68034-0d53-430b-b2e7-125f951b8edd',
  a3: '20261123_063529_7e251229-2a86-4bf0-b1ce-a0c322b72a10',
  a4: '20261123_063528_42a9482e-5de3-463d-96c9-2a55aaa21c03',
  a5: '20261123_063528_3b261fd2-e255-4dad-8620-4a697efdf68d',
  a6: '20261123_063528_6371899e-449a-4370-a795-94acddce62ef',
  a7: '20261123_063529_160252d7-09c5-4e0f-99f4-8b7f443705d7',
  a8: '20261123_063528_8f1f255c-addc-4ec1-8c5e-4b04a91439ed',
} as const;

export const AR_PHOTO_IDS = {
  p1: '20261123_063528_7094557c-58c4-4ba4-9166-0336dd238901',
  p2: '20261123_063529_aa416f7c-8fd5-4a58-bd98-25614addbb3f',
  p3: '20261123_063555_769d745e-3f9e-4c8d-a6d9-95f7f2da27f5',
  p4: '20261123_063554_53d93f22-8b9c-4147-8f61-a53f9d8785ce',
} as const;

export type AccessoryKey = keyof typeof AR_ACCESSORY_IDS;
export type PhotoKey = keyof typeof AR_PHOTO_IDS;

export const AR_PHOTO_META: Record<PhotoKey, { alt: string; frameCode: string }> = {
  p1: { alt: 'Berlin street with yellow tram shot on film', frameCode: '14A' },
  p2: { alt: 'Laughing woman on sunlit Berlin rooftop shot on film', frameCode: '19A' },
  p3: { alt: 'Misty lake with wooden rowing boat shot on film', frameCode: '07A' },
  p4: { alt: 'Black-and-white portrait of a man reading in a café', frameCode: '23A' },
};

export const AR_ACCESSORY_LABELS: Record<AccessoryKey, string> = {
  a1: 'Halide 400 film canister',
  a2: 'Silvr 100 film canister',
  a3: 'Aperture Row lens cap',
  a4: '35mm negative strip',
  a5: 'Luxo handheld light meter',
  a6: 'Coiled cable release',
  a7: 'Panora 160 medium format roll',
  a8: 'Chrome lens filter',
};

export interface AccessoryPlacement {
  asset: AccessoryKey;
  x: number;
  y: number;
  rot: number;
  size: number;
  spinSign: number;
}

export interface ApertureCamera {
  key: keyof typeof AR_CAMERA_IDS;
  id: string;
  name: string;
  type: string;
  year: number;
  maxAperture: string;
  price: number;
  col: 0 | 1 | 2;
  scale: number;
  description: string;
  chips: [string, string, string];
  specs: readonly [string, string][];
  condition: [string, string, string];
  shots: [PhotoKey, PhotoKey, PhotoKey];
  accessories: readonly AccessoryPlacement[];
}

export const AR_CAMERAS: readonly ApertureCamera[] = [
  {
    key: 'cam1',
    id: AR_CAMERA_IDS.cam1,
    name: 'Ranger 35',
    type: 'Rangefinder',
    year: 1966,
    maxAperture: 'f/2',
    price: 890,
    col: 0,
    scale: 1,
    description:
      'A pocketable 35mm rangefinder with a bright-frame finder and a whisper-quiet leaf shutter. The camera street photographers keep for life.',
    chips: ['Rangefinder', '35mm', 'Leaf shutter'],
    specs: [
      ['Format', '35mm film'],
      ['Lens', '50mm f/2, fixed'],
      ['Shutter', 'Leaf · 1s – 1/500'],
      ['Metering', 'Selenium, coupled'],
      ['Weight', '520 g'],
      ['Made', '1966'],
    ],
    condition: ['Grade A · excellent', 'Seals replaced', 'Shutter timed'],
    shots: ['p1', 'p4', 'p2'],
    accessories: [
      { asset: 'a1', x: -0.66, y: -0.12, rot: -22, size: 0.2, spinSign: -0.85 },
      { asset: 'a3', x: 0.66, y: 0.2, rot: 0, size: 0.2, spinSign: 0.9 },
      { asset: 'a4', x: -0.52, y: 0.44, rot: 24, size: 0.22, spinSign: 0.72 },
      { asset: 'a6', x: 0.6, y: -0.4, rot: 0, size: 0.24, spinSign: -0.78 },
    ],
  },
  {
    key: 'cam2',
    id: AR_CAMERA_IDS.cam2,
    name: 'Okta 6×6',
    type: 'Twin-lens reflex',
    year: 1958,
    maxAperture: 'f/3.5',
    price: 1150,
    col: 2,
    scale: 1.42,
    description:
      'Look down into the ground glass and the world goes square. A medium format TLR with a sharp 75mm taking lens and a crank that feels like clockwork.',
    chips: ['Medium format', '120 film', 'Waist-level'],
    specs: [
      ['Format', '6×6 cm on 120'],
      ['Lens', '75mm f/3.5'],
      ['Shutter', 'Leaf · 1s – 1/500'],
      ['Finder', 'Waist-level, bright screen'],
      ['Weight', '1,080 g'],
      ['Made', '1958'],
    ],
    condition: ['Grade A · excellent', 'New focusing screen', 'Film counter checked'],
    shots: ['p3', 'p2', 'p1'],
    accessories: [
      { asset: 'a7', x: -0.6, y: -0.16, rot: -14, size: 0.22, spinSign: -0.76 },
      { asset: 'a5', x: 0.62, y: 0.06, rot: 12, size: 0.24, spinSign: 0.88 },
      { asset: 'a3', x: -0.46, y: 0.46, rot: 0, size: 0.17, spinSign: -0.65 },
      { asset: 'a8', x: 0.48, y: 0.48, rot: 0, size: 0.17, spinSign: 0.82 },
    ],
  },
  {
    key: 'cam3',
    id: AR_CAMERA_IDS.cam3,
    name: 'Norda SLR',
    type: 'Single-lens reflex',
    year: 1974,
    maxAperture: 'f/1.8',
    price: 640,
    col: 1,
    scale: 1,
    description:
      'All-mechanical, built like a tank, with a split-prism finder that snaps into focus. The SLR we hand to every first-time film shooter.',
    chips: ['SLR', '35mm', 'Fully mechanical'],
    specs: [
      ['Format', '35mm film'],
      ['Lens', '50mm f/1.8'],
      ['Shutter', 'Focal-plane · 1s – 1/1000'],
      ['Metering', 'TTL match-needle'],
      ['Weight', '740 g'],
      ['Made', '1974'],
    ],
    condition: ['Grade A+ · near mint', 'Mirror foam new', 'Meter calibrated'],
    shots: ['p4', 'p1', 'p3'],
    accessories: [
      { asset: 'a2', x: -0.64, y: -0.22, rot: 16, size: 0.2, spinSign: 0.92 },
      { asset: 'a8', x: 0.62, y: 0.3, rot: 0, size: 0.18, spinSign: -0.74 },
      { asset: 'a4', x: 0.54, y: -0.44, rot: -30, size: 0.22, spinSign: -0.84 },
      { asset: 'a1', x: -0.56, y: 0.42, rot: 38, size: 0.19, spinSign: 0.69 },
    ],
  },
  {
    key: 'cam4',
    id: AR_CAMERA_IDS.cam4,
    name: 'Pip 90',
    type: 'Compact',
    year: 1994,
    maxAperture: 'f/3.5',
    price: 280,
    col: 0,
    scale: 1,
    description:
      'A champagne point-and-shoot with a sharp little zoom and a flash that makes every night out look like 1996.',
    chips: ['Compact', 'Autofocus', 'Zoom'],
    specs: [
      ['Format', '35mm film'],
      ['Lens', '38–90mm f/3.5–7.8'],
      ['Exposure', 'Programmed AE'],
      ['Flash', 'Built-in, red-eye'],
      ['Weight', '285 g'],
      ['Made', '1994'],
    ],
    condition: ['Grade A · excellent', 'Clean LCD', 'Battery included'],
    shots: ['p2', 'p1', 'p3'],
    accessories: [
      { asset: 'a1', x: -0.64, y: 0.08, rot: 10, size: 0.19, spinSign: 0.77 },
      { asset: 'a2', x: 0.64, y: -0.2, rot: -26, size: 0.19, spinSign: -0.86 },
      { asset: 'a4', x: -0.44, y: -0.48, rot: 70, size: 0.2, spinSign: -0.71 },
      { asset: 'a3', x: 0.52, y: 0.46, rot: 0, size: 0.17, spinSign: 0.83 },
    ],
  },
  {
    key: 'cam5',
    id: AR_CAMERA_IDS.cam5,
    name: 'Kino 8',
    type: 'Super 8 cine',
    year: 1971,
    maxAperture: 'f/1.8',
    price: 420,
    col: 1,
    scale: 1,
    description:
      'Home movies the way they should feel: grainy, golden and a little shaky. Power zoom, auto exposure and a viewfinder that hums.',
    chips: ['Super 8', 'Cine', 'Power zoom'],
    specs: [
      ['Format', 'Super 8 cartridge'],
      ['Lens', '8–40mm f/1.8 zoom'],
      ['Speeds', '18 / 24 fps'],
      ['Metering', 'Through-the-lens'],
      ['Weight', '1,240 g'],
      ['Made', '1971'],
    ],
    condition: ['Grade B+ · very good', 'Motor serviced', 'Zoom tested'],
    shots: ['p3', 'p4', 'p2'],
    accessories: [
      { asset: 'a6', x: -0.64, y: -0.2, rot: 0, size: 0.24, spinSign: -0.82 },
      { asset: 'a8', x: 0.62, y: 0.36, rot: 0, size: 0.17, spinSign: 0.75 },
      { asset: 'a4', x: 0.56, y: -0.46, rot: 20, size: 0.22, spinSign: 0.88 },
      { asset: 'a2', x: -0.52, y: 0.46, rot: -40, size: 0.18, spinSign: -0.68 },
    ],
  },
  {
    key: 'cam6',
    id: AR_CAMERA_IDS.cam6,
    name: 'Falta 6×9',
    type: 'Folding',
    year: 1953,
    maxAperture: 'f/4.5',
    price: 560,
    col: 2,
    scale: 1.2,
    description:
      'Unfold the bellows and you are holding the biggest negative that still fits in a coat pocket: eight huge frames on every roll.',
    chips: ['Folding', '120 film', '6×9 negatives'],
    specs: [
      ['Format', '6×9 cm on 120'],
      ['Lens', '105mm f/4.5'],
      ['Shutter', 'Leaf · 1s – 1/250'],
      ['Focus', 'Scale, front cell'],
      ['Weight', '690 g'],
      ['Made', '1953'],
    ],
    condition: ['Grade A · excellent', 'Bellows light-tight', 'Shutter timed'],
    shots: ['p1', 'p3', 'p4'],
    accessories: [
      { asset: 'a7', x: 0.62, y: -0.24, rot: 20, size: 0.22, spinSign: 0.85 },
      { asset: 'a5', x: -0.64, y: 0.1, rot: -15, size: 0.24, spinSign: -0.79 },
      { asset: 'a6', x: 0.56, y: 0.44, rot: 0, size: 0.22, spinSign: -0.72 },
      { asset: 'a3', x: -0.46, y: -0.48, rot: 0, size: 0.16, spinSign: 0.81 },
    ],
  },
] as const;

export interface ExtraCatalogRow {
  id: string;
  name: string;
  meta: string;
  price: number;
  status: 'Reserved' | 'In stock' | 'Sold out' | 'Waitlist';
  col: 0 | 1 | 2;
}

export const AR_EXTRA_ROWS: readonly ExtraCatalogRow[] = [
  {
    id: 'tomo-half',
    name: 'Tomo Half',
    meta: 'Half-frame · 1965',
    price: 310,
    status: 'Reserved',
    col: 0,
  },
  {
    id: 'brio-35',
    name: 'Brio 35',
    meta: 'Compact · 1989',
    price: 160,
    status: 'In stock',
    col: 0,
  },
  {
    id: 'velo-400',
    name: 'Velo 400',
    meta: 'Instant · 1978',
    price: 190,
    status: 'Sold out',
    col: 1,
  },
  {
    id: 'luma-67',
    name: 'Luma 6×7',
    meta: 'Medium format SLR · 1982',
    price: 1690,
    status: 'Waitlist',
    col: 2,
  },
] as const;

export const AR_CATALOG_COLUMNS = [
  'RANGEFINDER & COMPACT',
  'SLR & CINE',
  'MEDIUM FORMAT',
] as const;

export const AR_VISIT_SESSIONS = [
  'Condition check · free',
  'Repair estimate',
  'Film 101 workshop · 35 €',
  'Private viewing',
] as const;

export const AR_VISIT_TIMES = [
  '11:00',
  '12:30',
  '14:00',
  '15:30',
  '17:00',
  '18:00',
] as const;

export const AR_WARRANTY_PRICE = 39;
