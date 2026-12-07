import { MALAY_MONTHS } from '../constants/sopDefaults';
import type { DispensingRecord, MtmsDatabase, Patient } from '../types';
import {
  addDaysToIsoDate,
  diffCalendarDays,
  formatShortDate,
  isPrescriptionExpired,
} from './dateFormatters';

export type CalendarTreatmentCategory =
  | 'DOT'
  | 'DOT_DBB'
  | 'SPLIT_DOSE'
  | 'LAIN_LAIN';

export interface CalendarPatientEntry {
  patientId: string;
  methadoneId: string;
  fullName: string;
  doseMg: number;
  phase: Patient['phase'];
  category: CalendarTreatmentCategory;
  source: 'Direkod' | 'Dijadualkan';
  detailLabel: string;
  targetPage: 'dispensi' | 'patients';
}

export interface CalendarDbbTakeHomeEntry {
  patientId: string;
  methadoneId: string;
  fullName: string;
  doseMg: number;
  phase: Patient['phase'];
  source: 'Direkod' | 'Dijadualkan';
  detailLabel: string;
  targetPage: 'dispensi' | 'patients';
}

export interface PatientDateScheduleEvaluation {
  patientId: string;
  dateIso: string;
  /**
   * TRUE hanya jika pesakit dijadualkan hadir / hadir di kaunter pada tarikh ini
   * (DOT setiap hari, hari ambil DOT bagi DOT & DBB, Split Dose, atau TCA/Bypass pickup).
   * FALSE pada hari liputan DBB (Dos Bawa Balik dibekalkan — tidak dikira kedatangan harian).
   */
  countsAsDailyAttendance: boolean;
  isDbbTakeHomeDay: boolean;
  attendedOnDate: boolean;
  category: CalendarTreatmentCategory | 'DBB_AKTIF';
  source: 'Direkod' | 'Dijadualkan';
  detailLabel: string;
  targetPage: 'dispensi' | 'patients';
  recordsOnDate: DispensingRecord[];
  activeDbbRecord?: DispensingRecord;
}

export interface CalendarDaySummary {
  dateIso: string;
  dayNumber: number;
  weekdayIndex: number; // 0 = Isnin ... 6 = Ahad
  isToday: boolean;
  isPast: boolean;
  isWeekend: boolean;
  totalCount: number;
  dbbTakeHomeCount: number;
  counts: {
    DOT: number;
    DOT_DBB: number;
    SPLIT_DOSE: number;
    LAIN_LAIN: number;
  };
  entries: CalendarPatientEntry[];
  dbbTakeHomeEntries: CalendarDbbTakeHomeEntry[];
}

export interface MonthlyTreatmentCalendarData {
  year: number;
  month: number; // 1-12
  monthLabel: string;
  leadingEmptyCells: number; // 0 (Isnin) .. 6 (Ahad)
  days: CalendarDaySummary[];
  monthlyTotals: {
    totalPatientDays: number;
    DOT: number;
    DOT_DBB: number;
    SPLIT_DOSE: number;
    LAIN_LAIN: number;
    dbbTakeHomeDays: number;
    activeDatesCount: number;
  };
}

export interface DailyAttendanceOverview {
  dateIso: string;
  expectedCount: number;
  attendedCount: number;
  pendingCount: number;
  dbbTakeHomeCount: number;
  attendedPatientIds: Set<string>;
  expectedPatientIds: Set<string>;
  dbbTakeHomePatientIds: Set<string>;
  byPatientId: Map<string, PatientDateScheduleEvaluation>;
}

export const CALENDAR_CATEGORY_META: Record<
  CalendarTreatmentCategory,
  {
    key: CalendarTreatmentCategory;
    shortLabel: string;
    label: string;
    description: string;
    textColorClass: string;
    cellBgClass: string;
    borderClass: string;
    swatchBgClass: string;
  }
> = {
  DOT: {
    key: 'DOT',
    shortLabel: 'DOT',
    label: 'DOT (Setiap Hari)',
    description: 'Rawatan terus harian di kaunter (dikira hadir setiap hari)',
    textColorClass: 'text-[#0F766E]',
    cellBgClass: 'bg-[#F0FDFA]',
    borderClass: 'border-teal-200',
    swatchBgClass: 'bg-[#0F766E]',
  },
  DOT_DBB: {
    key: 'DOT_DBB',
    shortLabel: 'DOT+DBB',
    label: 'DOT & DBB (Hari DOT)',
    description:
      'Hanya hari hadir DOT / ambil bekalan dikira; hari liputan DBB tidak dikira kedatangan',
    textColorClass: 'text-[#1D4ED8]',
    cellBgClass: 'bg-[#EFF6FF]',
    borderClass: 'border-blue-200',
    swatchBgClass: 'bg-[#1D4ED8]',
  },
  SPLIT_DOSE: {
    key: 'SPLIT_DOSE',
    shortLabel: 'Split',
    label: 'Split Dose',
    description: 'Regimen dos terbahagi harian (Pagi & Petang/Malam)',
    textColorClass: 'text-[#B45309]',
    cellBgClass: 'bg-[#FFFBEB]',
    borderClass: 'border-amber-200',
    swatchBgClass: 'bg-[#D97706]',
  },
  LAIN_LAIN: {
    key: 'LAIN_LAIN',
    shortLabel: 'Lain',
    label: 'Lain-lain',
    description: 'Permohonan TCA agensi lain, Bypass DBB atau semakan khas',
    textColorClass: 'text-[#6D28D9]',
    cellBgClass: 'bg-[#F5F3FF]',
    borderClass: 'border-violet-200',
    swatchBgClass: 'bg-[#6D28D9]',
  },
};

export function resolvePatientDbbCycleBottles(patient: Patient): number {
  const fromProfile = Number(patient.dbbCycleBottles || 0);
  if (fromProfile >= 1 && fromProfile <= 6) {
    return Math.floor(fromProfile);
  }
  const fromAssessment = patient.dbbAssessment?.eligible
    ? Number(patient.dbbAssessment.maxDaysAllowed || 0)
    : 0;
  if (fromAssessment >= 1 && fromAssessment <= 6) {
    return Math.floor(fromAssessment);
  }
  return 2;
}

function getMondayBasedWeekday(year: number, month: number, day: number): number {
  const jsDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 6) % 7; // 0=Mon..6=Sun
}

function classifyRecordedAttendanceOnDate(
  recordsOnDate: DispensingRecord[],
): {
  category: CalendarTreatmentCategory;
  detailLabel: string;
  targetPage: 'dispensi' | 'patients';
} {
  const first = recordsOnDate[0];

  const tcaOrBypass = recordsOnDate.find(
    (r) =>
      r.regimenCategory === 'Request Due to TCA other agency' ||
      Boolean(r.tcaAgencyName) ||
      Boolean(r.isBypassDbb),
  );
  if (tcaOrBypass) {
    const detailLabel = tcaOrBypass.isBypassDbb
      ? `Bypass DBB (${tcaOrBypass.bypassReasonType || 'Farmasi'}) · ${tcaOrBypass.bottleCount} btl`
      : `TCA: ${tcaOrBypass.tcaAgencyName || 'Agensi Lain'} · ${tcaOrBypass.bottleCount} btl`;
    return {
      category: 'LAIN_LAIN',
      detailLabel,
      targetPage: 'dispensi',
    };
  }

  const splitRec = recordsOnDate.find(
    (r) =>
      r.regimenCategory === 'Split Dose' || r.mode === 'Split-Dose',
  );
  if (splitRec) {
    const splitInfo =
      splitRec.splitMorningDoseMg && splitRec.splitEveningDoseMg
        ? `Pagi ${splitRec.splitMorningDoseMg} mg + Petang ${splitRec.splitEveningDoseMg} mg`
        : `${splitRec.doseMg} mg (Split Dose)`;
    return {
      category: 'SPLIT_DOSE',
      detailLabel: splitInfo,
      targetPage: 'dispensi',
    };
  }

  const dbbRec = recordsOnDate.find(
    (r) =>
      r.regimenCategory === 'DOT & DBB (1-6 Botol)' ||
      r.dispensingType === 'DBB',
  );
  if (dbbRec) {
    const bottleTxt = dbbRec.bottleCount
      ? `${dbbRec.bottleCount} btl`
      : 'DBB';
    const dotRec = recordsOnDate.find((r) => r.dispensingType === 'DOT');
    const summaryLabel = dotRec
      ? `Hadir DOT (${dotRec.doseMg} mg) + Bekalan DBB ${bottleTxt}`
      : `Ambil Bekalan DBB ${bottleTxt} (${formatShortDate(dbbRec.coverageStartDate)}–${formatShortDate(dbbRec.coverageEndDate)})`;
    return {
      category: 'DOT_DBB',
      detailLabel: summaryLabel,
      targetPage: 'dispensi',
    };
  }

  return {
    category: 'DOT',
    detailLabel: `Hadir DOT (${first.doseMg} mg · ${first.volumeMl} ml)`,
    targetPage: 'dispensi',
  };
}

/**
 * Menilai status jadual & kiraan kedatangan harian bagi seorang pesakit pada tarikh `dateIso`.
 * Undang-undang sistem:
 * - Kategori DOT: dikira hadir setiap hari.
 * - Kategori DOT & DBB (1–6 Botol): HANYA hari DOT / ambil bekalan dikira hadir; hari liputan DBB tidak dikira.
 * - Kategori Split Dose: dikira hadir setiap hari.
 */
export function evaluatePatientScheduleOnDate(
  patient: Patient,
  rawPatientRecords: DispensingRecord[],
  dateIso: string,
  todayIso: string,
): PatientDateScheduleEvaluation {
  const patientRecords = rawPatientRecords.filter((r) => !r.voided);
  const recordsOnDate = patientRecords.filter(
    (r) => r.dispensedDate === dateIso,
  );
  const dotOnDate = recordsOnDate.find((r) => r.dispensingType === 'DOT');

  // 1. Jika ada rekod pendispensan DOT pada tarikh ini -> SAH HADIR DI KAUNTER (Dikira)
  if (dotOnDate) {
    const classified = classifyRecordedAttendanceOnDate(recordsOnDate);
    return {
      patientId: patient.id,
      dateIso,
      countsAsDailyAttendance: true,
      isDbbTakeHomeDay: false,
      attendedOnDate: true,
      category: classified.category,
      source: 'Direkod',
      detailLabel: classified.detailLabel,
      targetPage: classified.targetPage,
      recordsOnDate,
    };
  }

  // 2. Jika tiada DOT pada tarikh ini, semak sama ada tarikh ini diliputi oleh rekod DBB/TCA bawa balik
  const coveringTakeHome = patientRecords
    .filter(
      (r) =>
        (r.dispensingType === 'DBB' ||
          (r.regimenCategory === 'Request Due to TCA other agency' &&
            (r.daysSupply || 0) > 1)) &&
        Boolean(r.coverageStartDate) &&
        Boolean(r.coverageEndDate) &&
        r.coverageStartDate <= dateIso &&
        r.coverageEndDate >= dateIso,
    )
    .sort((a, b) => b.dispensedAt.localeCompare(a.dispensedAt))[0];

  // Jika pesakit hanya datang ke kaunter untuk ambil DBB pada dateIso bagi liputan esok dan seterusnya
  const dbbPickupOnlyToday = recordsOnDate.find(
    (r) => r.dispensingType === 'DBB' && dateIso < r.coverageStartDate,
  );
  if (dbbPickupOnlyToday) {
    const classified = classifyRecordedAttendanceOnDate(recordsOnDate);
    return {
      patientId: patient.id,
      dateIso,
      countsAsDailyAttendance: true,
      isDbbTakeHomeDay: false,
      attendedOnDate: true,
      category: classified.category,
      source: 'Direkod',
      detailLabel: classified.detailLabel,
      targetPage: 'dispensi',
      recordsOnDate,
      activeDbbRecord: dbbPickupOnlyToday,
    };
  }

  if (coveringTakeHome) {
    const isTca =
      coveringTakeHome.regimenCategory === 'Request Due to TCA other agency';
    return {
      patientId: patient.id,
      dateIso,
      countsAsDailyAttendance: false,
      isDbbTakeHomeDay: true,
      attendedOnDate: false,
      category: 'DBB_AKTIF',
      source: 'Direkod',
      detailLabel: isTca
        ? `Liputan Bekalan TCA (${coveringTakeHome.tcaAgencyName || 'Agensi Lain'} · ${coveringTakeHome.bottleCount} btl · ${formatShortDate(coveringTakeHome.coverageStartDate)}–${formatShortDate(coveringTakeHome.coverageEndDate)}) — Tidak dikira kedatangan`
        : `Liputan DBB Aktif (${coveringTakeHome.bottleCount} btl · ${formatShortDate(coveringTakeHome.coverageStartDate)}–${formatShortDate(coveringTakeHome.coverageEndDate)}) — Tidak dikira kedatangan`,
      targetPage: 'dispensi',
      recordsOnDate,
      activeDbbRecord: coveringTakeHome,
    };
  }

  // Jika ada rekod lain pada tarikh ini (bukan DOT dan bukan DBB dalam liputan)
  if (recordsOnDate.length > 0) {
    const classified = classifyRecordedAttendanceOnDate(recordsOnDate);
    return {
      patientId: patient.id,
      dateIso,
      countsAsDailyAttendance: true,
      isDbbTakeHomeDay: false,
      attendedOnDate: true,
      category: classified.category,
      source: 'Direkod',
      detailLabel: classified.detailLabel,
      targetPage: classified.targetPage,
      recordsOnDate,
    };
  }

  // 3. Tiada rekod sebenar pada tarikh ini -> Unjuran jadual berdasarkan kategori pendaftaran
  if (dateIso >= todayIso) {
    const activeBypass = patient.dbbAssessment?.bypassApproval;
    if (activeBypass?.active) {
      const bypassEnd = addDaysToIsoDate(
        activeBypass.startDate,
        Math.max(1, activeBypass.requestedBottles) - 1,
      );
      if (dateIso === activeBypass.startDate) {
        return {
          patientId: patient.id,
          dateIso,
          countsAsDailyAttendance: true,
          isDbbTakeHomeDay: false,
          attendedOnDate: false,
          category: 'LAIN_LAIN',
          source: 'Dijadualkan',
          detailLabel: `Jadual Ambil Bypass DBB (${activeBypass.reasonType} · ${activeBypass.requestedBottles} btl)`,
          targetPage: 'dispensi',
          recordsOnDate,
        };
      }
      if (dateIso > activeBypass.startDate && dateIso <= bypassEnd) {
        return {
          patientId: patient.id,
          dateIso,
          countsAsDailyAttendance: false,
          isDbbTakeHomeDay: true,
          attendedOnDate: false,
          category: 'DBB_AKTIF',
          source: 'Dijadualkan',
          detailLabel: `Jadual Liputan Bypass DBB (${activeBypass.requestedBottles} btl) — Tidak dikira kedatangan`,
          targetPage: 'dispensi',
          recordsOnDate,
        };
      }
    }

    if (isPrescriptionExpired(patient.activePrescription.expiryDate, dateIso)) {
      return {
        patientId: patient.id,
        dateIso,
        countsAsDailyAttendance: true,
        isDbbTakeHomeDay: false,
        attendedOnDate: false,
        category: 'LAIN_LAIN',
        source: 'Dijadualkan',
        detailLabel: 'Perlu Semakan Preskripsi Tamat (Pegawai Perubatan)',
        targetPage: 'patients',
        recordsOnDate,
      };
    }

    const dbbRevoked = Boolean(
      patient.dbbAssessment?.revokedAt && !patient.dbbAssessment?.eligible,
    );

    if (
      patient.defaultRegimen === 'DOT & DBB (1-6 Botol)' &&
      !dbbRevoked
    ) {
      const cycleBottles = resolvePatientDbbCycleBottles(patient);
      const cycleLength = 1 + cycleBottles; // 1 hari DOT di kaunter + N hari DBB di rumah

      const sortedRecs = [...patientRecords].sort((a, b) => {
        const endCmp = (b.coverageEndDate || b.dispensedDate).localeCompare(
          a.coverageEndDate || a.dispensedDate,
        );
        if (endCmp !== 0) return endCmp;
        return b.dispensedAt.localeCompare(a.dispensedAt);
      });

      let anchorDate = todayIso;
      if (sortedRecs.length > 0) {
        const latestRec = sortedRecs[0];
        const lastCovered =
          latestRec.coverageEndDate || latestRec.dispensedDate;
        if (lastCovered >= todayIso) {
          anchorDate = addDaysToIsoDate(lastCovered, 1);
        } else {
          // Bekalan lepas telah tamat sebelum hari ini -> perlu hadir DOT hari ini
          anchorDate = todayIso;
        }
      } else {
        const rawAnchor =
          patient.dbbPickupAnchorDate || patient.startDate || todayIso;
        anchorDate = rawAnchor < todayIso ? todayIso : rawAnchor;
      }

      const daysFromAnchor = diffCalendarDays(dateIso, anchorDate);
      if (daysFromAnchor >= 0 && daysFromAnchor % cycleLength === 0) {
        return {
          patientId: patient.id,
          dateIso,
          countsAsDailyAttendance: true,
          isDbbTakeHomeDay: false,
          attendedOnDate: false,
          category: 'DOT_DBB',
          source: 'Dijadualkan',
          detailLabel: `Jadual Hadir DOT (+Bekal DBB ${cycleBottles} btl)`,
          targetPage: 'dispensi',
          recordsOnDate,
        };
      }

      if (daysFromAnchor > 0) {
        return {
          patientId: patient.id,
          dateIso,
          countsAsDailyAttendance: false,
          isDbbTakeHomeDay: true,
          attendedOnDate: false,
          category: 'DBB_AKTIF',
          source: 'Dijadualkan',
          detailLabel: `Jadual Liputan DBB (${cycleBottles} btl) — Tidak dikira kedatangan`,
          targetPage: 'dispensi',
          recordsOnDate,
        };
      }

      return {
        patientId: patient.id,
        dateIso,
        countsAsDailyAttendance: true,
        isDbbTakeHomeDay: false,
        attendedOnDate: false,
        category: 'DOT_DBB',
        source: 'Dijadualkan',
        detailLabel: `Jadual Hadir DOT (+Bekal DBB ${cycleBottles} btl)`,
        targetPage: 'dispensi',
        recordsOnDate,
      };
    }
  }

  if (patient.defaultRegimen === 'Request Due to TCA other agency') {
    return {
      patientId: patient.id,
      dateIso,
      countsAsDailyAttendance: true,
      isDbbTakeHomeDay: false,
      attendedOnDate: false,
      category: 'LAIN_LAIN',
      source: 'Dijadualkan',
      detailLabel: 'Jadual Permohonan TCA Agensi Lain',
      targetPage: 'dispensi',
      recordsOnDate,
    };
  }

  if (
    patient.defaultRegimen === 'Split Dose' ||
    Boolean(patient.splitMorningMg)
  ) {
    const morning = patient.splitMorningMg;
    const evening =
      morning !== undefined
        ? Math.max(0, patient.activePrescription.doseMg - morning)
        : undefined;
    return {
      patientId: patient.id,
      dateIso,
      countsAsDailyAttendance: true,
      isDbbTakeHomeDay: false,
      attendedOnDate: false,
      category: 'SPLIT_DOSE',
      source: 'Dijadualkan',
      detailLabel:
        morning !== undefined && evening !== undefined
          ? `Jadual Split Dose Harian (${morning} mg + ${evening} mg)`
          : `Jadual Split Dose Harian (${patient.activePrescription.doseMg} mg)`,
      targetPage: 'dispensi',
      recordsOnDate,
    };
  }

  return {
    patientId: patient.id,
    dateIso,
    countsAsDailyAttendance: true,
    isDbbTakeHomeDay: false,
    attendedOnDate: false,
    category: 'DOT',
    source: 'Dijadualkan',
    detailLabel: `Jadual DOT Harian (${patient.activePrescription.doseMg} mg)`,
    targetPage: 'dispensi',
    recordsOnDate,
  };
}

/**
 * Mengira ringkasan kedatangan harian yang seragam untuk Dashboard, Kaunter DOT dan Laporan Harian.
 */
export function getDailyAttendanceOverview(
  db: MtmsDatabase,
  dateIso: string,
  todayIso: string,
): DailyAttendanceOverview {
  const recordsByPatient = new Map<string, DispensingRecord[]>();
  for (const rec of db.dispensingRecords) {
    if (rec.voided) continue;
    const list = recordsByPatient.get(rec.patientId) || [];
    list.push(rec);
    recordsByPatient.set(rec.patientId, list);
  }

  const activePatientsOnDate = db.patients.filter(
    (p) => p.status === 'Aktif' && p.startDate <= dateIso,
  );

  const attendedPatientIds = new Set<string>();
  const expectedPatientIds = new Set<string>();
  const dbbTakeHomePatientIds = new Set<string>();
  const byPatientId = new Map<string, PatientDateScheduleEvaluation>();

  for (const patient of activePatientsOnDate) {
    const evalRes = evaluatePatientScheduleOnDate(
      patient,
      recordsByPatient.get(patient.id) || [],
      dateIso,
      todayIso,
    );
    byPatientId.set(patient.id, evalRes);

    if (evalRes.attendedOnDate) {
      attendedPatientIds.add(patient.id);
      expectedPatientIds.add(patient.id);
    } else if (evalRes.isDbbTakeHomeDay) {
      dbbTakeHomePatientIds.add(patient.id);
    } else if (evalRes.countsAsDailyAttendance) {
      expectedPatientIds.add(patient.id);
    }
  }

  // Pastikan rekod sebenar pesakit bukan aktif (cth. baru tamat selepas hari ini) turut diambil kira jika direkod pada tarikh tersebut
  for (const [pid, recs] of recordsByPatient.entries()) {
    if (byPatientId.has(pid)) continue;
    const hasRecOnDate = recs.some((r) => r.dispensedDate === dateIso);
    if (!hasRecOnDate) continue;
    const patient = db.patients.find((p) => p.id === pid);
    if (!patient) continue;
    const evalRes = evaluatePatientScheduleOnDate(
      patient,
      recs,
      dateIso,
      todayIso,
    );
    byPatientId.set(pid, evalRes);
    if (evalRes.attendedOnDate) {
      attendedPatientIds.add(pid);
      expectedPatientIds.add(pid);
    }
  }

  const pendingCount = Math.max(
    0,
    expectedPatientIds.size - attendedPatientIds.size,
  );

  return {
    dateIso,
    expectedCount: expectedPatientIds.size,
    attendedCount: attendedPatientIds.size,
    pendingCount,
    dbbTakeHomeCount: dbbTakeHomePatientIds.size,
    attendedPatientIds,
    expectedPatientIds,
    dbbTakeHomePatientIds,
    byPatientId,
  };
}

export function compileMonthlyTreatmentCalendar(
  db: MtmsDatabase,
  year: number,
  month: number,
  todayIso: string,
): MonthlyTreatmentCalendarData {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leadingEmptyCells = getMondayBasedWeekday(year, month, 1);
  const monthStr = String(month).padStart(2, '0');
  const monthLabel = `${MALAY_MONTHS[month - 1] || monthStr} ${year}`;

  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const activePatients = db.patients.filter((p) => p.status === 'Aktif');

  const recordsByPatient = new Map<string, DispensingRecord[]>();
  for (const rec of db.dispensingRecords) {
    if (rec.voided) continue;
    const list = recordsByPatient.get(rec.patientId) || [];
    list.push(rec);
    recordsByPatient.set(rec.patientId, list);
  }

  const days: CalendarDaySummary[] = [];
  const monthlyTotals = {
    totalPatientDays: 0,
    DOT: 0,
    DOT_DBB: 0,
    SPLIT_DOSE: 0,
    LAIN_LAIN: 0,
    dbbTakeHomeDays: 0,
    activeDatesCount: 0,
  };

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayStr = String(day).padStart(2, '0');
    const dateIso = `${year}-${monthStr}-${dayStr}`;
    const weekdayIndex = getMondayBasedWeekday(year, month, day);
    const isToday = dateIso === todayIso;
    const isPast = dateIso < todayIso;
    const isWeekend = weekdayIndex >= 5;

    const entries: CalendarPatientEntry[] = [];
    const dbbTakeHomeEntries: CalendarDbbTakeHomeEntry[] = [];
    const seenPatients = new Set<string>();

    // 1. Semak pesakit yang mempunyai rekod sebenar pada atau meliputi tarikh ini
    for (const [patientId, recs] of recordsByPatient.entries()) {
      const hasRelevantRecord = recs.some(
        (r) =>
          r.dispensedDate === dateIso ||
          (Boolean(r.coverageStartDate) &&
            Boolean(r.coverageEndDate) &&
            r.coverageStartDate <= dateIso &&
            r.coverageEndDate >= dateIso),
      );
      if (!hasRelevantRecord) continue;

      const patient = patientMap.get(patientId);
      if (!patient) continue;

      const evalRes = evaluatePatientScheduleOnDate(
        patient,
        recs,
        dateIso,
        todayIso,
      );
      seenPatients.add(patientId);

      if (evalRes.isDbbTakeHomeDay) {
        dbbTakeHomeEntries.push({
          patientId: patient.id,
          methadoneId: patient.methadoneId,
          fullName: patient.fullName,
          doseMg: patient.activePrescription.doseMg,
          phase: patient.phase,
          source: evalRes.source,
          detailLabel: evalRes.detailLabel,
          targetPage: evalRes.targetPage,
        });
      } else if (
        evalRes.countsAsDailyAttendance &&
        evalRes.category !== 'DBB_AKTIF'
      ) {
        entries.push({
          patientId: patient.id,
          methadoneId: patient.methadoneId,
          fullName: patient.fullName,
          doseMg: patient.activePrescription.doseMg,
          phase: patient.phase,
          category: evalRes.category,
          source: evalRes.source,
          detailLabel: evalRes.detailLabel,
          targetPage: evalRes.targetPage,
        });
      }
    }

    // 2. Untuk hari ini & tarikh akan datang, unjurkan pesakit aktif mengikut kategori pendaftaran
    if (dateIso >= todayIso) {
      for (const patient of activePatients) {
        if (seenPatients.has(patient.id)) continue;
        if (patient.startDate > dateIso) continue;

        const evalRes = evaluatePatientScheduleOnDate(
          patient,
          recordsByPatient.get(patient.id) || [],
          dateIso,
          todayIso,
        );
        seenPatients.add(patient.id);

        if (evalRes.isDbbTakeHomeDay) {
          dbbTakeHomeEntries.push({
            patientId: patient.id,
            methadoneId: patient.methadoneId,
            fullName: patient.fullName,
            doseMg: patient.activePrescription.doseMg,
            phase: patient.phase,
            source: evalRes.source,
            detailLabel: evalRes.detailLabel,
            targetPage: evalRes.targetPage,
          });
        } else if (
          evalRes.countsAsDailyAttendance &&
          evalRes.category !== 'DBB_AKTIF'
        ) {
          entries.push({
            patientId: patient.id,
            methadoneId: patient.methadoneId,
            fullName: patient.fullName,
            doseMg: patient.activePrescription.doseMg,
            phase: patient.phase,
            category: evalRes.category,
            source: evalRes.source,
            detailLabel: evalRes.detailLabel,
            targetPage: evalRes.targetPage,
          });
        }
      }
    }

    const counts = {
      DOT: 0,
      DOT_DBB: 0,
      SPLIT_DOSE: 0,
      LAIN_LAIN: 0,
    };

    for (const item of entries) {
      counts[item.category] += 1;
    }

    const totalCount =
      counts.DOT + counts.DOT_DBB + counts.SPLIT_DOSE + counts.LAIN_LAIN;

    const order: Record<CalendarTreatmentCategory, number> = {
      DOT: 1,
      DOT_DBB: 2,
      SPLIT_DOSE: 3,
      LAIN_LAIN: 4,
    };
    entries.sort((a, b) => {
      if (order[a.category] !== order[b.category]) {
        return order[a.category] - order[b.category];
      }
      return a.methadoneId.localeCompare(b.methadoneId);
    });
    dbbTakeHomeEntries.sort((a, b) =>
      a.methadoneId.localeCompare(b.methadoneId),
    );

    monthlyTotals.totalPatientDays += totalCount;
    monthlyTotals.DOT += counts.DOT;
    monthlyTotals.DOT_DBB += counts.DOT_DBB;
    monthlyTotals.SPLIT_DOSE += counts.SPLIT_DOSE;
    monthlyTotals.LAIN_LAIN += counts.LAIN_LAIN;
    monthlyTotals.dbbTakeHomeDays += dbbTakeHomeEntries.length;
    if (totalCount > 0) {
      monthlyTotals.activeDatesCount += 1;
    }

    days.push({
      dateIso,
      dayNumber: day,
      weekdayIndex,
      isToday,
      isPast,
      isWeekend,
      totalCount,
      dbbTakeHomeCount: dbbTakeHomeEntries.length,
      counts,
      entries,
      dbbTakeHomeEntries,
    });
  }

  return {
    year,
    month,
    monthLabel,
    leadingEmptyCells,
    days,
    monthlyTotals,
  };
}
