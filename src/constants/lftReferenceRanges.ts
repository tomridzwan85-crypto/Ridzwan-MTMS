import type { LftUpperBounds } from '../types';

export const DEFAULT_LFT_REFERENCE_RANGES: {
  key: keyof LftUpperBounds;
  label: string;
  unit: string;
  defaultUpperBound: number;
  normalRangeText: string;
}[] = [
  {
    key: 'alt',
    label: 'ALT (SGPT)',
    unit: 'U/L',
    defaultUpperBound: 40,
    normalRangeText: '≤ 40 U/L',
  },
  {
    key: 'ast',
    label: 'AST (SGOT)',
    unit: 'U/L',
    defaultUpperBound: 40,
    normalRangeText: '≤ 40 U/L',
  },
  {
    key: 'alp',
    label: 'ALP',
    unit: 'U/L',
    defaultUpperBound: 120,
    normalRangeText: '≤ 120 U/L',
  },
  {
    key: 'totalBilirubin',
    label: 'Total Bilirubin',
    unit: 'µmol/L',
    defaultUpperBound: 21,
    normalRangeText: '≤ 21 µmol/L',
  },
];

export const OPTIONAL_LFT_FIELDS = [
  { key: 'albumin', label: 'Albumin', unit: 'g/L', normalRangeText: '35–50 g/L' },
  { key: 'totalProtein', label: 'Total Protein', unit: 'g/L', normalRangeText: '60–80 g/L' },
] as const;
