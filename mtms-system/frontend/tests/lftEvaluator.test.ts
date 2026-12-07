import { DEFAULT_SOP_CONFIG } from '../src/constants/sopDefaults';
import { evaluateLftStatus } from '../src/utils/lftEvaluator';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

const bounds = DEFAULT_SOP_CONFIG.lftUpperBounds;

assert(evaluateLftStatus({}, false, bounds) === 'Pending', 'Kosong mesti Pending');
assert(
  evaluateLftStatus({ alt: 28, ast: 25, alp: 80, totalBilirubin: 12 }, true, bounds) === 'Done Screening Yearly',
  'Saringan tahunan normal mesti Done Screening Yearly',
);
assert(
  evaluateLftStatus({ alt: 65, ast: 30 }, false, bounds) === 'Abnormal',
  'ALT tinggi mesti Abnormal',
);
