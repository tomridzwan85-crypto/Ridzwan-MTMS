import { evaluateMissedDoseGuardrail } from '../src/utils/sopGuardrails';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

// 0-2 days missed: safe, original dose
const safeEval = evaluateMissedDoseGuardrail(2, 80, 'PPP / Jururawat');
assert(safeEval.severity === 'safe' && safeEval.suggestedDoseMg === 80, '0-2 hari gagal');

// 3 days missed: 50% if > 60mg
const warnEval = evaluateMissedDoseGuardrail(3, 80, 'Pegawai Farmasi');
assert(warnEval.severity === 'warning' && warnEval.suggestedDoseMg === 40, '3 hari >60mg gagal');

// 4 days missed: blocked for non-doctor, allowed for doctor
const blockNonDoc = evaluateMissedDoseGuardrail(4, 90, 'Pegawai Farmasi');
assert(blockNonDoc.blockedForCurrentRole && blockNonDoc.suggestedDoseMg === 40, '4 hari non-doctor gagal');

const allowDoc = evaluateMissedDoseGuardrail(4, 90, 'Pegawai Perubatan');
assert(!allowDoc.blockedForCurrentRole && allowDoc.requiresDoctorOverride, '4 hari doctor gagal');

// >= 5 days missed: full block
const fullBlock = evaluateMissedDoseGuardrail(5, 80, 'Pegawai Perubatan');
assert(fullBlock.severity === 'blocked_full' && fullBlock.requiresDoctorOverride, '>=5 hari gagal');
