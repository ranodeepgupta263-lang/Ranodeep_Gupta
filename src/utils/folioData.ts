export const FOLIO_SHEET_W = 2336;
export const FOLIO_SHEET_H = 1744;

export const FOLIO_SHEET_A_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261030_003447_7862e2d0-751c-4d7c-9c8a-e682415d908f.png&w=2336&q=90';

export const FOLIO_SHEET_B_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261030_003448_95f1eed5-2ae5-4736-a53c-f3b3f87acd3b.png&w=2336&q=90';

export interface BookCoverCell {
  sheet: 'A' | 'B';
  x: number;
  y: number;
  w: number;
  h: number;
  spine: string;
  title: string;
  author: string;
}

export const SHEET_A_CELLS: readonly BookCoverCell[] = [
  { sheet: 'A', x: 6, y: 0, w: 386, h: 575, spine: '#2c4f63', title: 'THE LAST HARBOR', author: 'Elise Moreau' },
  { sheet: 'A', x: 401, y: 0, w: 376, h: 575, spine: '#195433', title: 'Bright Rivers', author: 'Hana Sato' },
  { sheet: 'A', x: 787, y: 0, w: 377, h: 575, spine: '#c62420', title: 'The Quiet Room', author: 'Lila Hart' },
  { sheet: 'A', x: 1175, y: 0, w: 379, h: 575, spine: '#f4f3ef', title: 'STILL LIFE', author: 'Juno Reed' },
  { sheet: 'A', x: 1564, y: 0, w: 377, h: 575, spine: '#2d86cf', title: 'The Salt Between Us', author: 'Lila Barron' },
  { sheet: 'A', x: 1949, y: 0, w: 383, h: 575, spine: '#f7d547', title: 'THE BRIGHTER SIDE', author: 'Cassia Wren' },
  { sheet: 'A', x: 6, y: 583, w: 386, h: 573, spine: '#494e68', title: 'City of Ash', author: 'Tomás Reyes' },
  { sheet: 'A', x: 401, y: 583, w: 376, h: 573, spine: '#f2ecde', title: 'The Weight of Tomorrow', author: 'Eliot Grant' },
  { sheet: 'A', x: 787, y: 583, w: 377, h: 573, spine: '#7893a3', title: 'Vanishing Light', author: 'Marlowe Pierce' },
  { sheet: 'A', x: 1175, y: 583, w: 379, h: 573, spine: '#0c0b0b', title: 'THE GLASS GARDEN', author: 'Adelaide Cross' },
  { sheet: 'A', x: 1564, y: 583, w: 377, h: 573, spine: '#ddd0c1', title: 'Fragments of Us', author: 'Nova Keller' },
  { sheet: 'A', x: 1949, y: 583, w: 383, h: 573, spine: '#013eb0', title: 'Blue Hours', author: 'Jasper Lane' },
  { sheet: 'A', x: 6, y: 1164, w: 386, h: 578, spine: '#f2f1ed', title: 'THE SILENT BELL', author: 'Kai Mori' },
  { sheet: 'A', x: 401, y: 1164, w: 376, h: 578, spine: '#0a291c', title: 'All That Remains', author: 'Iris Vale' },
  { sheet: 'A', x: 787, y: 1164, w: 377, h: 578, spine: '#c61111', title: 'The Red Departure', author: 'Pesse Hall' },
  { sheet: 'A', x: 1175, y: 1164, w: 379, h: 578, spine: '#7f7263', title: 'A Brighter Tomorrow', author: 'Mira Lowe' },
  { sheet: 'A', x: 1564, y: 1164, w: 377, h: 578, spine: '#ae4716', title: 'NORTH OF NOWHERE', author: 'Sam Ortega' },
  { sheet: 'A', x: 1949, y: 1164, w: 383, h: 578, spine: '#021f42', title: 'Paper Moons', author: 'Ada Finch' },
];

export const SHEET_B_CELLS: readonly BookCoverCell[] = [
  { sheet: 'B', x: 3, y: 2, w: 383, h: 574, spine: '#d1cd8c', title: 'The Orchard Year', author: 'Clara Bell' },
  { sheet: 'B', x: 394, y: 2, w: 381, h: 574, spine: '#000621', title: 'SIGNAL', author: 'Theo Marsh' },
  { sheet: 'B', x: 784, y: 2, w: 381, h: 574, spine: '#b8acd3', title: 'Small Hours', author: 'June Park' },
  { sheet: 'B', x: 1172, y: 2, w: 381, h: 574, spine: '#e6bd7e', title: "The Cartographer's Daughter", author: 'Ines Duarte' },
  { sheet: 'B', x: 1562, y: 2, w: 381, h: 574, spine: '#076368', title: 'WILD SALT', author: 'Rory Quinn' },
  { sheet: 'B', x: 1952, y: 2, w: 382, h: 574, spine: '#ad8357', title: 'Low Tide', author: 'Mae Okafor' },
  { sheet: 'B', x: 3, y: 586, w: 383, h: 572, spine: '#cfa94d', title: 'The Long Field', author: 'Owen Hale' },
  { sheet: 'B', x: 394, y: 586, w: 381, h: 572, spine: '#497f9d', title: 'Houses of Glass', author: 'Vera Lind' },
  { sheet: 'B', x: 784, y: 586, w: 381, h: 572, spine: '#02878a', title: 'OPEN WATER', author: 'Lena Ruiz' },
  { sheet: 'B', x: 1172, y: 586, w: 381, h: 572, spine: '#170402', title: 'Nine Lanterns', author: 'Mei Tanaka' },
  { sheet: 'B', x: 1562, y: 586, w: 381, h: 572, spine: '#09150b', title: 'The Understory', author: 'Ash Kerr' },
  { sheet: 'B', x: 1952, y: 586, w: 382, h: 572, spine: '#f57664', title: 'Velvet Static', author: 'Remy Cole' },
  { sheet: 'B', x: 3, y: 1167, w: 383, h: 574, spine: '#f3f3f3', title: 'Lessons in Gravity', author: 'Noor Haddad' },
  { sheet: 'B', x: 394, y: 1167, w: 381, h: 574, spine: '#2a2929', title: 'THE ARCHIVE', author: 'Felix Brandt' },
  { sheet: 'B', x: 784, y: 1167, w: 381, h: 574, spine: '#3fb1b9', title: 'Summer, Elsewhere', author: 'Isla Grey' },
  { sheet: 'B', x: 1172, y: 1167, w: 381, h: 574, spine: '#6b1405', title: 'Ember & Bone', author: 'Kit Morrow' },
  { sheet: 'B', x: 1562, y: 1167, w: 381, h: 574, spine: '#ceba9f', title: 'A Map of Quiet Things', author: 'Sol Rivera' },
  { sheet: 'B', x: 1952, y: 1167, w: 382, h: 574, spine: '#1c565e', title: 'Northern Lights Hotel', author: 'Hugo Berg' },
];

export const ALL_FOLIO_COVERS: readonly BookCoverCell[] = [
  ...SHEET_A_CELLS,
  ...SHEET_B_CELLS,
];

// Front to back (i = 0..31)
export const FOLIO_BOOK_ORDER: readonly number[] = [
  0, 22, 5, 30, 9, 13, 26, 2, 19, 11, 33, 7, 15, 24, 4, 28,
  17, 21, 1, 31, 14, 8, 25, 35, 3, 18, 10, 29, 16, 23, 6, 34,
];

export const FOLIO_CATEGORY_LINKS: readonly string[] = [
  'New Releases',
  'Bestsellers',
  'Fiction',
  'Nonfiction',
  'Poetry',
  'Classics',
  'Independent Voices',
  'Gift Cards',
];
