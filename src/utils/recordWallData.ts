export const RW_ROOM_PHOTO_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_090202_4d0fafbd-23da-4c57-9c79-70ab572912b6.png&w=2400&q=88';

export const RW_AVATAR_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_091142_4df1dac5-3f19-4814-8d95-b9e4deee83cf.png&w=160&q=88';

export type VinylGrade = 'VG+' | 'NM' | 'VG' | 'M';
export type PlainMotif = 'rings' | 'stripes' | 'sun' | 'dots' | 'bars';

export interface VinylRecord {
  id: string;
  shelfIndex: number;
  illustratedIndex: number | null; // 0..11 for illustrated albums, null for plain
  title: string;
  artist: string;
  year: number;
  color: string;
  grade: VinylGrade;
  price: number;
  firstTrack: string;
  coverUrl?: string;
  coverAlt: string;
  motif?: PlainMotif;
  spineHeight: number; // 101..111 px
  leanDeg: number; // within ±0.85 deg
  isLightSpine: boolean;
}

interface IllustratedSeed {
  title: string;
  artist: string;
  year: number;
  color: string;
  grade: VinylGrade;
  price: number;
  firstTrack: string;
  coverAlt: string;
  coverUrl: string;
}

const ILLUSTRATED_SEEDS: readonly IllustratedSeed[] = [
  {
    title: 'Cautionary Bloom',
    artist: 'Odessa Vale',
    year: 2017,
    color: '#f2d312',
    grade: 'VG+',
    price: 30,
    firstTrack: 'Moth Season',
    coverAlt: 'Yellow sleeve with a black engraved moth and wildflowers',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_090400_76b6c330-8f70-4c36-835d-34f2bb31b76c.png&w=800&q=85',
  },
  {
    title: 'Salt Arcade',
    artist: 'The Paper Moths',
    year: 2011,
    color: '#d8ccb0',
    grade: 'NM',
    price: 26,
    firstTrack: 'Low Tide Hymn',
    coverAlt: 'Cream paper sleeve with a teal diving helmet and crossed oars',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_091108_3bedfa0b-da92-44d1-88ea-c2f3a8693981.png&w=800&q=85',
  },
  {
    title: 'Mesa Hours',
    artist: 'Lumen Kato',
    year: 2019,
    color: '#2c8c84',
    grade: 'NM',
    price: 28,
    firstTrack: 'Dry Lightning',
    coverAlt: 'Teal sky over a red desert mesa',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_090438_64a26b3b-b0ef-47e6-90e6-d972bca28c84.png&w=800&q=85',
  },
  {
    title: 'Slow Orbit',
    artist: 'Wren Halloway',
    year: 2021,
    color: '#e7c2c3',
    grade: 'M',
    price: 34,
    firstTrack: 'Apogee',
    coverAlt: 'Dusty pink sleeve with a pale moon and a falling dancer',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_090504_0e399c06-9148-4e0c-bbd5-5535103f5ca0.png&w=800&q=85',
  },
  {
    title: 'Third Summer',
    artist: 'Kid Meridian',
    year: 2016,
    color: '#ee4f4d',
    grade: 'VG+',
    price: 24,
    firstTrack: 'Blue Jacket',
    coverAlt: 'Coral clouds and a cyclist in a blue jacket',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_090544_acb269ad-4031-4c64-8d4b-ab755b86cec1.png&w=800&q=85',
  },
  {
    title: 'Profile in Grey',
    artist: 'Imani Rhodes',
    year: 2014,
    color: '#18181a',
    grade: 'NM',
    price: 32,
    firstTrack: 'Upturned',
    coverAlt: 'Black-and-white profile portrait',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_091343_6b4e429d-c76b-47ba-b24a-32e075a56f13.png&w=800&q=85',
  },
  {
    title: 'Kaleido',
    artist: 'Sable Arcade',
    year: 2009,
    color: '#d65f2a',
    grade: 'VG',
    price: 19,
    firstTrack: 'Diamond Eyes',
    coverAlt: 'Painted patchwork of diamonds and eyes',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_090724_281119a3-bfb3-43e1-b1d9-115c6464875b.png&w=800&q=85',
  },
  {
    title: 'Night Swim',
    artist: 'Nova Tern',
    year: 2022,
    color: '#222a6c',
    grade: 'M',
    price: 36,
    firstTrack: 'Portal',
    coverAlt: 'Indigo dunes with a glowing violet doorway',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_090751_d9ffd9d8-0b0c-4024-b6a5-b6eb642138a0.png&w=800&q=85',
  },
  {
    title: 'Soft Machines',
    artist: 'Halcyon Dept',
    year: 2018,
    color: '#d61f5b',
    grade: 'NM',
    price: 27,
    firstTrack: 'Bloomfilter',
    coverAlt: 'Blurred bands of pink, crimson and green',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_090846_980d0c2a-fb8e-4042-b673-c450a322bbbd.png&w=800&q=85',
  },
  {
    title: 'Field Recordings',
    artist: 'Marlo Finch',
    year: 2013,
    color: '#b6995c',
    grade: 'VG+',
    price: 22,
    firstTrack: 'Bare Tree',
    coverAlt: 'Film photo of a golden field with a bare tree',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_091235_e3b77c94-f495-40b5-b2bb-949a99ba064a.png&w=800&q=85',
  },
  {
    title: 'Red Room',
    artist: 'Ottoline',
    year: 2020,
    color: '#c5141d',
    grade: 'NM',
    price: 29,
    firstTrack: 'Eyes Closed',
    coverAlt: 'Red duotone portrait with braids',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_091006_ee5809cd-2a07-4a43-b98a-09c8250bb061.png&w=800&q=85',
  },
  {
    title: 'Static Bloom',
    artist: 'Glass Canyon',
    year: 2015,
    color: '#0d0d0f',
    grade: 'VG+',
    price: 25,
    firstTrack: 'Carrier Wave',
    coverAlt: 'Black sleeve with a white sine wave',
    coverUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261130_091037_9f5d0ca4-8c4a-4348-85da-85a2153b2c61.png&w=800&q=85',
  },
] as const;

const PLAIN_SEEDS: readonly [title: string, artist: string, color: string, track: string][] = [
  ['Harbour Lights', 'Tessa Quill', '#3d6b8e', 'Foghorn Suite'],
  ['Paper Planets', 'Moss & Ivory', '#8a9a5b', 'Folded Orbit'],
  ['Good Static', 'Rue Calder', '#e08a2e', 'Warm Tape'],
  ['Lowlands', 'The Fennel Club', '#5c4a3d', 'Peat & Rain'],
  ['Undertow', 'Mira Sol', '#1f4e5f', 'Deep Shelf'],
  ['Golden Hour Tapes', 'Bo Lindqvist', '#d9a441', 'Amber Reel'],
  ['After the Parade', 'June Okafor', '#b23a48', 'Confetti Dust'],
  ['Small Engines', 'Pilot Year', '#6c757d', 'Idle Hum'],
  ['Velvet Static', 'Anouk Vey', '#6a3d9a', 'Late Signal'],
  ['Northern Rooms', 'Hollis Park', '#3a5a40', 'Cedar Floor'],
  ['Saltwater Hymns', 'Dune Choir', '#7fb7be', 'Breakwater'],
  ['Plain Language', 'Ada Brandt', '#e9e2d0', 'Clear Note'],
  ['Long Division', 'Kestrel Hours', '#c1440e', 'Remainder'],
  ['Second Light', 'Yuki Marrow', '#f0a6ca', 'First Window'],
  ['Night Buses', 'Tom Ferrant', '#14213d', 'Last Stop'],
  ['Green Room', 'Sunday Static', '#2a9d8f', 'Tuning Fork'],
  ['Loose Change', 'Petra Vale', '#9c6644', 'Copper Pocket'],
  ['Halfway Houses', 'The Quiet Sea', '#577590', 'Midchannel'],
  ['Tangerine Sky', 'Lola Beck', '#f3722c', 'Citrus Air'],
  ['Open Windows', 'Arlo Senn', '#a7c957', 'Drafts'],
  ['Minor Planets', 'Odd Numbers', '#4a4e69', 'Asteroid 14'],
  ['Paper Tigers', 'Ines Roux', '#e63946', 'Origami Claw'],
  ['Slow Dissolve', 'Hana Whit', '#cdb4db', 'Soft Focus'],
  ['Bright Corners', 'Field Day', '#ffb703', 'Sunlit Sill'],
  ['Cold Harbour', 'Elias Rook', '#264653', 'Pier Four'],
  ['Sugar Glass', 'Mono Lake', '#ff8fab', 'Thin Pane'],
  ['The Long Way', 'Cass Arden', '#606c38', 'Gravel Lane'],
  ['Quiet Riot Act', 'Vera Lune', '#22223b', 'Hushed March'],
  ['Tin Roof', 'Delta Fold', '#bc6c25', 'Summer Hail'],
  ['Swimmers', 'Oslo Fern', '#48cae4', 'Cold Plunge'],
  ['Homecoming', 'Nell Travers', '#7f5539', 'Porch Lamp'],
  ['Parallels', 'Atlas Minor', '#e5e5e5', 'Two Lines'],
] as const;

const GRADES: readonly VinylGrade[] = ['VG+', 'NM', 'VG', 'M'];
const MOTIFS: readonly PlainMotif[] = ['rings', 'stripes', 'sun', 'dots', 'bars'];

/** Relative luminance (0..1) of a 6-digit hex color */
export function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Deterministic pseudo-random float in [0, 1) from integer index */
function detHash(n: number, salt: number): number {
  const x = Math.sin((n + 1) * 127.1 + salt * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Build the ordered 44-record shelf: each of the 12 illustrated albums followed by 3 (every 3rd by 2) plain albums */
function buildShelf(): {
  shelf: VinylRecord[];
  illustrated: VinylRecord[];
} {
  const shelf: VinylRecord[] = [];
  const illustrated: VinylRecord[] = [];
  let plainCursor = 0;

  for (let i = 0; i < ILLUSTRATED_SEEDS.length; i++) {
    const seed = ILLUSTRATED_SEEDS[i];
    const shelfIdx = shelf.length;
    const height = Math.round(101 + detHash(shelfIdx, 1) * 10);
    const leanDeg = Number(((detHash(shelfIdx, 2) * 2 - 1) * 0.85).toFixed(2));
    const rec: VinylRecord = {
      id: `ill-${i}`,
      shelfIndex: shelfIdx,
      illustratedIndex: i,
      title: seed.title,
      artist: seed.artist,
      year: seed.year,
      color: seed.color,
      grade: seed.grade,
      price: seed.price,
      firstTrack: seed.firstTrack,
      coverUrl: seed.coverUrl,
      coverAlt: seed.coverAlt,
      spineHeight: height,
      leanDeg,
      isLightSpine: hexLuminance(seed.color) > 0.34,
    };
    shelf.push(rec);
    illustrated.push(rec);

    const followCount = (i + 1) % 3 === 0 ? 2 : 3;
    for (let f = 0; f < followCount && plainCursor < PLAIN_SEEDS.length; f++) {
      const pIdx = plainCursor++;
      const [title, artist, color, track] = PLAIN_SEEDS[pIdx];
      const pShelfIdx = shelf.length;
      const pHeight = Math.round(101 + detHash(pShelfIdx, 1) * 10);
      const pLean = Number(((detHash(pShelfIdx, 2) * 2 - 1) * 0.85).toFixed(2));
      const price = 14 + ((pIdx * 7 + 5) % 23); // 14..36 inclusive
      const plainRec: VinylRecord = {
        id: `plain-${pIdx}`,
        shelfIndex: pShelfIdx,
        illustratedIndex: null,
        title,
        artist,
        year: 1998 + (pIdx % 27), // 1998..2024
        color,
        grade: GRADES[pIdx % GRADES.length],
        price,
        firstTrack: track,
        coverAlt: `${title} by ${artist} graphic sleeve`,
        motif: MOTIFS[pIdx % MOTIFS.length],
        spineHeight: pHeight,
        leanDeg: pLean,
        isLightSpine: hexLuminance(color) > 0.34,
      };
      shelf.push(plainRec);
    }
  }

  return { shelf, illustrated };
}

const BUILT = buildShelf();
export const RW_SHELF: readonly VinylRecord[] = BUILT.shelf;
export const RW_ILLUSTRATED: readonly VinylRecord[] = BUILT.illustrated;
export const RW_INITIAL_FOCUS_INDEX = 5; // Sixth cover: Profile in Grey — Imani Rhodes
