import { WeavePattern } from './weaveTextures';

export interface StockingPreset {
  id: string;
  name: string;
  pattern: WeavePattern;
  color: string;
  sheenColor: string;
  defaultDenier: number;
  defaultElasticity: number;
  repeat: [number, number];
  isOpenWeave: boolean;
  sheenIntensity: number;
}

export interface SkirtPreset {
  id: string;
  name: string;
  pattern: WeavePattern;
  color: string;
  accentColor: string;
  stripeColor: string | null;
  roughness: number;
  sheen: number;
  defaultWeight: number;
  defaultStiffness: number;
}

export const STOCKING_PRESETS: StockingPreset[] = [
  {
    id: 'ink-black',
    name: 'Đen mực',
    pattern: 'knit',
    color: '#17191f',
    sheenColor: '#768394',
    defaultDenier: 20,
    defaultElasticity: 65,
    repeat: [26, 36],
    isOpenWeave: false,
    sheenIntensity: 0.42,
  },
  {
    id: 'pearl-white',
    name: 'Trắng ngọc trai',
    pattern: 'knit',
    color: '#f2efe7',
    sheenColor: '#ffffff',
    defaultDenier: 35,
    defaultElasticity: 60,
    repeat: [26, 36],
    isOpenWeave: false,
    sheenIntensity: 0.55,
  },
  {
    id: 'fine-mesh',
    name: 'Lưới đen mảnh',
    pattern: 'mesh',
    color: '#191b20',
    sheenColor: '#5c6670',
    defaultDenier: 30,
    defaultElasticity: 75,
    repeat: [16, 22],
    isOpenWeave: true,
    sheenIntensity: 0.28,
  },
  {
    id: 'white-lace',
    name: 'Ren hoa trắng',
    pattern: 'lace',
    color: '#f5f2ea',
    sheenColor: '#ffffff',
    defaultDenier: 45,
    defaultElasticity: 55,
    repeat: [8, 12],
    isOpenWeave: true,
    sheenIntensity: 0.45,
  },
];

export const SKIRT_PRESETS: SkirtPreset[] = [
  {
    id: 'charcoal-pleat',
    name: 'Xám than sọc kem',
    pattern: 'twill',
    color: '#41454d',
    accentColor: '#e8e4d8',
    stripeColor: '#e9e5d8',
    roughness: 0.82,
    sheen: 0.35,
    defaultWeight: 180,
    defaultStiffness: 70,
  },
  {
    id: 'forest-tartan',
    name: 'Xanh rêu caro',
    pattern: 'tartan',
    color: '#263d35',
    accentColor: '#d7c9a6',
    stripeColor: null,
    roughness: 0.85,
    sheen: 0.25,
    defaultWeight: 210,
    defaultStiffness: 75,
  },
  {
    id: 'ivory-linen',
    name: 'Kem vải lanh',
    pattern: 'linen',
    color: '#dfd8c8',
    accentColor: '#f3efe4',
    stripeColor: '#3a4842',
    roughness: 0.9,
    sheen: 0.2,
    defaultWeight: 150,
    defaultStiffness: 55,
  },
  {
    id: 'obsidian-silk',
    name: 'Đen lụa bóng',
    pattern: 'satin',
    color: '#1b2026',
    accentColor: '#8d9ba8',
    stripeColor: null,
    roughness: 0.38,
    sheen: 0.85,
    defaultWeight: 110,
    defaultStiffness: 40,
  },
];
