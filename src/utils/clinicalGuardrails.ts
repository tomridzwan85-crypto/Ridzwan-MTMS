import type {
  DispensingRecord,
  EkgRecord,
  LabScreeningRecord,
  Patient,
  SopConfig,
} from '../types';
import { diffCalendarDays, formatShortDate, getTodayIsoDate } from './dateFormatters';

export interface PendingBottleReturnEvaluation {
  hasPendingReturn: boolean;
  hasOverdueReturn: boolean;
  pendingRecords: DispensingRecord[];
  totalUnreturnedBottles: number;
}

export function evaluatePendingDbbBottleReturns(
  patientId: string,
  dispensingRecords: DispensingRecord[],
  todayIso = getTodayIsoDate(),
): PendingBottleReturnEvaluation {
  const pendingRecords = dispensingRecords
    .filter(
      (r) =>
        !r.voided &&
        r.patientId === patientId &&
        r.dispensingType === 'DBB' &&
        r.dispensedDate < todayIso &&
        r.bottleReturnStatus !== 'Selesai Dipulangkan' &&
        r.bottleReturnStatus !== 'Hilang dengan Laporan',
    )
    .sort((a, b) => b.dispensedDate.localeCompare(a.dispensedDate));

  const totalUnreturnedBottles = pendingRecords.reduce((acc, r) => {
    const returned = Math.max(0, Number(r.bottlesReturnedCount || 0));
    const expected = Math.max(1, Number(r.bottleCount || 1));
    return acc + Math.max(0, expected - returned);
  }, 0);

  const hasOverdueReturn = pendingRecords.some((r) =>
    Boolean(r.bottleReturnDueDate && r.bottleReturnDueDate <= todayIso),
  );

  return {
    hasPendingReturn: pendingRecords.length > 0,
    hasOverdueReturn,
    pendingRecords,
    totalUnreturnedBottles,
  };
}

export interface ClinicalSafetyAlert {
  id: string;
  severity: 'critical' | 'warning';
  category: 'LFT' | 'EKG';
  title: string;
  message: string;
}

export interface ClinicalSafetyEvaluation {
  hasCriticalBlock: boolean;
  requiresClinicalOverride: boolean;
  hasWarnings: boolean;
  alerts: ClinicalSafetyAlert[];
  latestLab: LabScreeningRecord | null;
  latestEkg: EkgRecord | null;
  ekgDaysSinceLast: number | null;
}

export function evaluatePatientClinicalSafety(
  patient: Patient,
  labScreenings: LabScreeningRecord[],
  ekgRecords: EkgRecord[],
  sopConfig: SopConfig,
  todayIso = getTodayIsoDate(),
): ClinicalSafetyEvaluation {
  const alerts: ClinicalSafetyAlert[] = [];

  const patientLabs = labScreenings
    .filter((l) => l.patientId === patient.id)
    .sort((a, b) => {
      const d = b.testDate.localeCompare(a.testDate);
      return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
    });
  const latestLab = patientLabs[0] || null;

  if (latestLab && latestLab.lftStatus === 'Abnormal') {
    const bounds = sopConfig.lftUpperBounds;
    const alt = latestLab.lft.alt ?? 0;
    const ast = latestLab.lft.ast ?? 0;
    const alp = latestLab.lft.alp ?? 0;
    const bili = latestLab.lft.totalBilirubin ?? 0;

    const isSevere =
      alt > bounds.alt * 3 ||
      ast > bounds.ast * 3 ||
      alp > bounds.alp * 3 ||
      bili > bounds.totalBilirubin * 2;

    if (isSevere) {
      alerts.push({
        id: `lft_crit_${latestLab.id}`,
        severity: 'critical',
        category: 'LFT',
        title: 'Amaran Kritikal LFT (> 3× Had Atas Normal)',
        message: `Keputusan LFT (${formatShortDate(latestLab.testDate)}): ALT ${alt || '—'} U/L, AST ${ast || '—'} U/L, ALP ${alp || '—'} U/L, Bilirubin ${bili || '—'} µmol/L. Risiko hepatotoksisiti — memerlukan pengesahan klinikal Pegawai Perubatan sebelum mendispens.`,
      });
    } else {
      alerts.push({
        id: `lft_warn_${latestLab.id}`,
        severity: 'warning',
        category: 'LFT',
        title: 'Keputusan LFT Abnormal (Pemantauan Klinikal)',
        message: `Keputusan LFT pada ${formatShortDate(latestLab.testDate)} berstatus Abnormal (ALT ${alt || '—'}, AST ${ast || '—'}, ALP ${alp || '—'}). Sila pantau simptom hepatik dan jadualkan ulangan makmal.`,
      });
    }
  }

  const patientEkgs = ekgRecords
    .filter((e) => e.patientId === patient.id)
    .sort((a, b) => {
      const d = b.testDate.localeCompare(a.testDate);
      return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
    });
  const latestEkg = patientEkgs[0] || null;
  const ekgDaysSinceLast = latestEkg
    ? diffCalendarDays(todayIso, latestEkg.testDate)
    : null;

  if (latestEkg) {
    if (latestEkg.qtcMs > 500 || latestEkg.interpretation === 'Kritikal') {
      alerts.push({
        id: `ekg_crit_${latestEkg.id}`,
        severity: 'critical',
        category: 'EKG',
        title: `Amaran Kritikal EKG: QTc ${latestEkg.qtcMs} ms (> 500 ms)`,
        message: `Risiko aritmia Torsades de Pointes tinggi (${formatShortDate(latestEkg.testDate)}). Sekatan SOP KKM — memerlukan penilaian dan pengesahan override Pegawai Perubatan.`,
      });
    } else if (
      latestEkg.qtcMs >= 450 ||
      latestEkg.interpretation === 'Amaran'
    ) {
      alerts.push({
        id: `ekg_warn_${latestEkg.id}`,
        severity: 'warning',
        category: 'EKG',
        title: `Amaran QTc Borderline: ${latestEkg.qtcMs} ms (450–500 ms)`,
        message: `EKG bertarikh ${formatShortDate(latestEkg.testDate)} menunjukkan pemanjangan QTc sederhana. Elakkan peningkatan dos mendadak tanpa semakan MO.`,
      });
    }
  }

  const thresholdMg = sopConfig.ekgThresholdMg || 100;
  if (patient.activePrescription.doseMg > thresholdMg) {
    const overdue =
      !latestEkg || (ekgDaysSinceLast !== null && ekgDaysSinceLast > 365);
    if (overdue) {
      alerts.push({
        id: `ekg_overdue_${patient.id}`,
        severity: 'critical',
        category: 'EKG',
        title: `EKG Tahunan Tertunggak (Dos ${patient.activePrescription.doseMg} mg > ${thresholdMg} mg)`,
        message: latestEkg
          ? `EKG terakhir direkodkan ${ekgDaysSinceLast} hari lalu (${formatShortDate(latestEkg.testDate)}), melebihi tempoh 365 hari SOP KKM. Memerlukan pengesahan Pegawai Perubatan sebelum mendispens.`
          : `Tiada rekod EKG QTc ditemui untuk pesakit berdos tinggi (> ${thresholdMg} mg). Memerlukan pengesahan Pegawai Perubatan sebelum mendispens.`,
      });
    }
  }

  const hasCriticalBlock = alerts.some((a) => a.severity === 'critical');
  const hasWarnings = alerts.some((a) => a.severity === 'warning');

  return {
    hasCriticalBlock,
    requiresClinicalOverride: hasCriticalBlock,
    hasWarnings,
    alerts,
    latestLab,
    latestEkg,
    ekgDaysSinceLast,
  };
}
