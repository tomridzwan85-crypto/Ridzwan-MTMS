import type { Patient } from '../src/types';
import { computePhaseScheduleSync } from '../src/utils/phaseScheduleSync';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

const basePatient: Patient = {
  id: 'pat_test',
  methadoneId: 'MTM-2026-0001',
  fullName: 'Pesakit Ujian',
  icNumber: '900101-01-1234',
  dob: '1990-01-01',
  phone: '012-0000000',
  address: 'Melaka',
  startDate: '2026-01-01',
  phase: 'Induksi',
  status: 'Aktif',
  dsm5Confirmed: true,
  consentSigned: true,
  activePrescription: {
    doseMg: 45,
    prescribedDate: '2026-01-01',
    expiryDate: '2026-04-01',
    prescribedBy: 'Dr. Ujian',
  },
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const week3 = computePhaseScheduleSync(basePatient, [], [], '2026-01-17');
assert(week3.suggestedPhase === 'Pentitratan' && week3.phaseMismatch, 'Minggu 3 mesti cadang Pentitratan');

const week9 = computePhaseScheduleSync(basePatient, [], [], '2026-03-01');
assert(week9.suggestedPhase === 'Pengekalan', 'Minggu >=9 mesti cadang Pengekalan');
