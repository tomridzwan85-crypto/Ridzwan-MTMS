import { DEFAULT_LFT_REFERENCE_RANGES } from '../constants/lftReferenceRanges';
import type {
  LftComponents,
  LftEvaluationResult,
  LftUpperBounds,
} from '../types';

/**
 * Automatically evaluates LFT status based on entered component values and upper reference limits:
 * - 'Pending' if explicitly marked pending or any of the 4 core components (ALT, AST, ALP, Total Bilirubin) are missing.
 * - 'Abnormal' if any entered component exceeds its upper reference bound.
 * - 'Done Screening Yearly' if all core components are normal and annual screening cycle is marked complete.
 * - 'Normal' if all core components are within normal limits.
 */
export function evaluateLftStatus(
  components: LftComponents,
  upperBounds: LftUpperBounds,
  options: { isYearlyScreening?: boolean; markPending?: boolean } = {},
): LftEvaluationResult {
  const missingFields: string[] = [];
  const abnormalFields: LftEvaluationResult['abnormalFields'] = [];

  for (const def of DEFAULT_LFT_REFERENCE_RANGES) {
    const val = components[def.key];
    const upper = upperBounds[def.key] ?? def.defaultUpperBound;
    if (val === undefined || val === null || Number.isNaN(val)) {
      missingFields.push(def.label);
    } else if (val > upper) {
      abnormalFields.push({
        field: def.key,
        label: def.label,
        value: val,
        upperBound: upper,
        unit: def.unit,
      });
    }
  }

  if (options.markPending || missingFields.length > 0) {
    if (abnormalFields.length > 0) {
      return {
        autoStatus: 'Abnormal',
        abnormalFields,
        missingFields,
        summary: `Nilai melebihi julat normal: ${abnormalFields
          .map((a) => `${a.label} (${a.value} > ${a.upperBound} ${a.unit})`)
          .join(', ')}`,
      };
    }

    return {
      autoStatus: 'Pending',
      abnormalFields: [],
      missingFields,
      summary:
        missingFields.length > 0
          ? `Keputusan belum lengkap (${missingFields.join(', ')})`
          : 'Menunggu pengesahan keputusan makmal',
    };
  }

  if (abnormalFields.length > 0) {
    return {
      autoStatus: 'Abnormal',
      abnormalFields,
      missingFields,
      summary: `Keputusan Abnormal: ${abnormalFields
        .map((a) => `${a.label} (${a.value} > ${a.upperBound} ${a.unit})`)
        .join(', ')}`,
    };
  }

  if (options.isYearlyScreening) {
    return {
      autoStatus: 'Done Screening Yearly',
      abnormalFields: [],
      missingFields: [],
      summary: 'Semua komponen LFT normal · Saringan tahunan selesai direkodkan.',
    };
  }

  return {
    autoStatus: 'Normal',
    abnormalFields: [],
    missingFields: [],
    summary: 'Semua 4 komponen utama LFT berada dalam julat normal.',
  };
}
