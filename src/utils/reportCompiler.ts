import { MALAY_MONTHS } from '../constants/sopDefaults';
import {
  getDailyLedgerUsageSummary,
  recalculateLedgerBalances,
} from '../services/ledgerService';
import {
  resolvePatientFileNo,
  resolvePrescriptionSerialNo,
} from '../services/patientService';
import type {
  BatchMonthlyRetenItem,
  BatchRetenIncludeOptions,
  CompiledMonthlyReport,
  DailyAttendancePatientItem,
  DailyClinicReport,
  DailyPsychotropicAuditReport,
  IndividualPatientMonthlyReport,
  IndividualPatientMonthlySummaryRow,
  MoWorkloadLineItem,
  MoWorkloadReport,
  MtmsDatabase,
  Patient,
  PharmacistDispensingLineItem,
  PharmacistWorkloadLineItem,
  PharmacistWorkloadReport,
  PppWorkloadLineItem,
  PppWorkloadReport,
} from '../types';
import {
  formatMalayDate,
  formatShortDate,
  formatTimestampWithSecondsMY,
  getTodayIsoDate,
} from './dateFormatters';
import { calculateMissedDays } from './sopGuardrails';
import {
  evaluatePatientScheduleOnDate,
  resolvePatientDbbCycleBottles,
} from './treatmentCalendar';

export function compileMonthlyReport(
  db: MtmsDatabase,
  year: number,
  month: number, // 1..12
): CompiledMonthlyReport {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthLabel = `${MALAY_MONTHS[month - 1] ?? month} ${year}`;
  const monthEndDate = `${monthPrefix}-31`;

  const patientsUpToMonth = db.patients.filter(
    (p) => p.startDate.slice(0, 7) <= monthPrefix,
  );
  const activePatients = patientsUpToMonth.filter((p) => p.status === 'Aktif');
  const newRegistrations = db.patients.filter(
    (p) => p.startDate.slice(0, 7) === monthPrefix,
  );
  const exitedOrSuspended = patientsUpToMonth.filter(
    (p) => p.status !== 'Aktif',
  );

  const phaseCounts = {
    Induksi: activePatients.filter((p) => p.phase === 'Induksi').length,
    Pentitratan: activePatients.filter((p) => p.phase === 'Pentitratan').length,
    Pengekalan: activePatients.filter((p) => p.phase === 'Pengekalan').length,
  };

  const highDoseOver100MgCount = activePatients.filter(
    (p) => p.activePrescription.doseMg > db.sopConfig.ekgThresholdMg,
  ).length;

  const monthDispensing = db.dispensingRecords.filter(
    (d) => !d.voided && d.dispensedDate.slice(0, 7) === monthPrefix,
  );
  const dotSessionsCount = monthDispensing.filter(
    (d) => d.dispensingType === 'DOT',
  ).length;
  const dbbSessionsCount = monthDispensing.filter(
    (d) => d.dispensingType === 'DBB',
  ).length;

  const monthUrine = db.urineTests.filter(
    (u) => u.testDate.slice(0, 7) === monthPrefix,
  );

  const urinePositiveByStrip = {
    heroin: monthUrine.filter((u) => u.strips.heroin === 'Positif').length,
    thc: monthUrine.filter((u) => u.strips.thc === 'Positif').length,
    benzo: monthUrine.filter((u) => u.strips.benzo === 'Positif').length,
    meth: monthUrine.filter((u) => u.strips.meth === 'Positif').length,
    amp: monthUrine.filter((u) => u.strips.amp === 'Positif').length,
  };

  const labsUpToMonth = db.labScreenings.filter(
    (l) => l.testDate <= monthEndDate,
  );
  const latestLabByPatient = new Map<string, (typeof labsUpToMonth)[number]>();
  for (const lab of [...labsUpToMonth].sort((a, b) =>
    a.testDate.localeCompare(b.testDate),
  )) {
    latestLabByPatient.set(lab.patientId, lab);
  }
  const latestLabs = Array.from(latestLabByPatient.values());

  const infectiousCounts = {
    hivScreened: latestLabs.filter((l) => l.hivStatus !== 'Pending').length,
    hivPositive: latestLabs.filter((l) => l.hivStatus === 'Positif').length,
    hepBScreened: latestLabs.filter((l) => l.hepBStatus !== 'Pending').length,
    hepBPositive: latestLabs.filter((l) => l.hepBStatus === 'Positif').length,
    hepCScreened: latestLabs.filter((l) => l.hepCStatus !== 'Pending').length,
    hepCPositive: latestLabs.filter((l) => l.hepCStatus === 'Positif').length,
    tbScreened: latestLabs.filter((l) => l.tbXrayStatus !== 'Pending').length,
    tbAbnormal: latestLabs.filter(
      (l) =>
        l.tbXrayStatus === 'Abnormal / Suspicious TB' ||
        l.tbSymptoms.length > 0,
    ).length,
  };

  const sortedLedger = recalculateLedgerBalances(
    db.psychotropicLedger,
    db.sopConfig.methadoneStrengthMgPerMl || 5,
  );

  const beforeMonthEntries = sortedLedger.filter(
    (e) => e.entryDate.slice(0, 7) < monthPrefix,
  );
  const monthEntries = sortedLedger.filter(
    (e) => e.entryDate.slice(0, 7) === monthPrefix,
  );

  const openingBalanceMl =
    beforeMonthEntries.length > 0
      ? beforeMonthEntries[beforeMonthEntries.length - 1].balanceAfterMl
      : 0;
  const totalInMl = monthEntries
    .filter((e) => e.entryType === 'MASUK')
    .reduce((acc, e) => acc + e.volumeMl, 0);
  const rawOutMl = monthEntries
    .filter((e) => e.entryType === 'KELUAR')
    .reduce((acc, e) => acc + e.volumeMl, 0);
  const voidReversalMl = monthEntries
    .filter((e) => e.entryType === 'PELARASAN_BATAL')
    .reduce((acc, e) => acc + e.volumeMl, 0);
  const totalOutMl = Math.max(0, Number((rawOutMl - voidReversalMl).toFixed(2)));
  const closingBalanceMl =
    monthEntries.length > 0
      ? Number(monthEntries[monthEntries.length - 1].balanceAfterMl.toFixed(2))
      : Number((openingBalanceMl + totalInMl - totalOutMl).toFixed(2));

  return {
    year,
    month,
    monthLabel,
    lampiran24A: {
      cumulativeRegistered: patientsUpToMonth.length,
      activePatients: activePatients.length,
      newRegistrations: newRegistrations.length,
      exitedOrSuspendedOrTransferred: exitedOrSuspended.length,
      phaseCounts,
      highDoseOver100MgCount,
      dotSessionsCount,
      dbbSessionsCount,
    },
    lampiran24B: {
      urineTotalTests: monthUrine.length,
      urinePositiveByStrip,
      infectiousCounts,
      ledgerSummary: {
        openingBalanceMl: Number(openingBalanceMl.toFixed(2)),
        totalInMl: Number(totalInMl.toFixed(2)),
        totalOutMl: Number(totalOutMl.toFixed(2)),
        closingBalanceMl,
      },
    },
  };
}

function buildSummaryRowForPatient(
  db: MtmsDatabase,
  patient: Patient,
  monthPrefix: string,
): IndividualPatientMonthlySummaryRow {
  const dispensing = db.dispensingRecords.filter(
    (d) =>
      !d.voided &&
      d.patientId === patient.id &&
      d.dispensedDate.slice(0, 7) === monthPrefix,
  );
  const dotSessions = dispensing.filter(
    (d) => d.dispensingType === 'DOT',
  ).length;
  const dbbRecords = dispensing.filter((d) => d.dispensingType === 'DBB');
  const dbbSessions = dbbRecords.length;
  const dbbBottlesTotal = dbbRecords.reduce(
    (acc, d) => acc + (d.bottleCount || 0),
    0,
  );
  const splitDoseSessions = dispensing.filter(
    (d) => d.regimenCategory === 'Split Dose' || d.mode === 'Split-Dose',
  ).length;
  const tcaAgencySessions = dispensing.filter(
    (d) => d.regimenCategory === 'Request Due to TCA other agency',
  ).length;
  const totalSyrupMl = Number(
    dispensing.reduce((acc, d) => acc + (d.volumeMl || 0), 0).toFixed(2),
  );

  const followUpCount = db.clinicalAssessments.filter(
    (c) =>
      c.patientId === patient.id && c.visitDate.slice(0, 7) === monthPrefix,
  ).length;

  const urineInMonth = db.urineTests.filter(
    (u) =>
      u.patientId === patient.id && u.testDate.slice(0, 7) === monthPrefix,
  );
  const urinePositiveCount = urineInMonth.filter((u) =>
    Object.values(u.strips).some((v) => v === 'Positif'),
  ).length;

  const labCount = db.labScreenings.filter(
    (l) =>
      l.patientId === patient.id && l.testDate.slice(0, 7) === monthPrefix,
  ).length;
  const ekgCount = db.ekgRecords.filter(
    (e) =>
      e.patientId === patient.id && e.testDate.slice(0, 7) === monthPrefix,
  ).length;
  const incidentCount = db.incidentReports.filter(
    (i) =>
      i.patientId === patient.id &&
      i.incidentDate.slice(0, 7) === monthPrefix,
  ).length;
  const documentCount = db.officialDocumentLogs.filter(
    (doc) =>
      doc.patientId === patient.id && doc.issuedAt.slice(0, 7) === monthPrefix,
  ).length;

  return {
    patientId: patient.id,
    methadoneId: patient.methadoneId,
    fullName: patient.fullName,
    icNumber: patient.icNumber,
    phase: patient.phase,
    status: patient.status,
    currentDoseMg: patient.activePrescription.doseMg,
    dotSessions,
    dbbSessions,
    dbbBottlesTotal,
    splitDoseSessions,
    tcaAgencySessions,
    totalDispensingSessions: dispensing.length,
    totalSyrupMl,
    followUpCount,
    urineCount: urineInMonth.length,
    urinePositiveCount,
    labCount,
    ekgCount,
    incidentCount,
    documentCount,
  };
}

export function compileAllPatientsMonthlyOverview(
  db: MtmsDatabase,
  year: number,
  month: number,
): IndividualPatientMonthlySummaryRow[] {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  return [...db.patients]
    .sort((a, b) => a.methadoneId.localeCompare(b.methadoneId))
    .map((patient) => buildSummaryRowForPatient(db, patient, monthPrefix));
}

export function compileIndividualPatientMonthlyReport(
  db: MtmsDatabase,
  patientId: string,
  year: number,
  month: number,
): IndividualPatientMonthlyReport | null {
  const patient = db.patients.find((p) => p.id === patientId);
  if (!patient) return null;

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthLabel = `${MALAY_MONTHS[month - 1] ?? month} ${year}`;
  const monthEndDate = `${monthPrefix}-31`;

  const dispensingRecords = db.dispensingRecords
    .filter(
      (d) =>
        !d.voided &&
        d.patientId === patient.id &&
        d.dispensedDate.slice(0, 7) === monthPrefix,
    )
    .sort((a, b) => {
      const dateCmp = a.dispensedDate.localeCompare(b.dispensedDate);
      return dateCmp !== 0 ? dateCmp : a.dispensedAt.localeCompare(b.dispensedAt);
    });

  const clinicalAssessments = db.clinicalAssessments
    .filter(
      (c) =>
        c.patientId === patient.id && c.visitDate.slice(0, 7) === monthPrefix,
    )
    .sort((a, b) => a.visitDate.localeCompare(b.visitDate));

  const urineTests = db.urineTests
    .filter(
      (u) =>
        u.patientId === patient.id && u.testDate.slice(0, 7) === monthPrefix,
    )
    .sort((a, b) => a.testDate.localeCompare(b.testDate));

  const labsUpToMonth = db.labScreenings
    .filter((l) => l.patientId === patient.id && l.testDate <= monthEndDate)
    .sort((a, b) => a.testDate.localeCompare(b.testDate));
  const labScreeningsInMonth = labsUpToMonth.filter(
    (l) => l.testDate.slice(0, 7) === monthPrefix,
  );
  const latestLabReference =
    labsUpToMonth.length > 0 ? labsUpToMonth[labsUpToMonth.length - 1] : null;

  const ekgsUpToMonth = db.ekgRecords
    .filter((e) => e.patientId === patient.id && e.testDate <= monthEndDate)
    .sort((a, b) => a.testDate.localeCompare(b.testDate));
  const ekgRecordsInMonth = ekgsUpToMonth.filter(
    (e) => e.testDate.slice(0, 7) === monthPrefix,
  );
  const latestEkgReference =
    ekgsUpToMonth.length > 0 ? ekgsUpToMonth[ekgsUpToMonth.length - 1] : null;

  const incidentReports = db.incidentReports
    .filter(
      (i) =>
        i.patientId === patient.id &&
        i.incidentDate.slice(0, 7) === monthPrefix,
    )
    .sort((a, b) => a.incidentDate.localeCompare(b.incidentDate));

  const officialDocumentLogs = db.officialDocumentLogs
    .filter(
      (doc) =>
        doc.patientId === patient.id &&
        doc.issuedAt.slice(0, 7) === monthPrefix,
    )
    .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));

  return {
    year,
    month,
    monthPrefix,
    monthLabel,
    patient,
    summary: buildSummaryRowForPatient(db, patient, monthPrefix),
    dispensingRecords,
    clinicalAssessments,
    urineTests,
    labScreeningsInMonth,
    latestLabReference,
    ekgRecordsInMonth,
    latestEkgReference,
    incidentReports,
    officialDocumentLogs,
  };
}

export function compilePppWorkloadReport(
  db: MtmsDatabase,
  year: number,
  month: number,
): PppWorkloadReport {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthLabel = `${MALAY_MONTHS[month - 1] ?? month} ${year}`;
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const items: PppWorkloadLineItem[] = [];

  const urineRecords = db.urineTests
    .filter((u) => u.testDate.slice(0, 7) === monthPrefix)
    .sort((a, b) => {
      const d = a.testDate.localeCompare(b.testDate);
      return d !== 0 ? d : a.createdAt.localeCompare(b.createdAt);
    });

  for (const u of urineRecords) {
    const p = patientMap.get(u.patientId);
    items.push({
      id: `${u.id}_urine`,
      recordDate: u.testDate,
      recordedAtTimestamp: u.createdAt,
      patientId: u.patientId,
      methadoneId: p?.methadoneId || '—',
      patientName: p?.fullName || 'Pesakit Tidak Dikenali',
      icNumber: p?.icNumber || '—',
      testCategory: 'Ujian Urin 5-Strip',
      scheduleOrContext: u.scheduleType,
      result: u.summary,
      details: `Heroin: ${u.strips.heroin} | THC: ${u.strips.thc} | Benzo: ${u.strips.benzo} | Meth: ${u.strips.meth} | Amp: ${u.strips.amp}${u.notes ? ` (${u.notes})` : ''}`,
      performedBy: u.staffName,
    });
  }

  const labRecords = db.labScreenings
    .filter((l) => l.testDate.slice(0, 7) === monthPrefix)
    .sort((a, b) => {
      const d = a.testDate.localeCompare(b.testDate);
      return d !== 0 ? d : a.createdAt.localeCompare(b.createdAt);
    });

  for (const l of labRecords) {
    const p = patientMap.get(l.patientId);
    const context = l.isYearlyScreening ? 'Saringan Tahunan' : 'Saringan Klinikal';

    const serologyEntries: Array<{
      key: 'hiv' | 'hepB' | 'hepC' | 'rpr';
      category: PppWorkloadLineItem['testCategory'];
      status: string | undefined;
    }> = [
      { key: 'hiv', category: 'RTK HIV', status: l.hivStatus },
      { key: 'hepB', category: 'RTK Hepatitis B', status: l.hepBStatus },
      { key: 'hepC', category: 'RTK Hepatitis C', status: l.hepCStatus },
      { key: 'rpr', category: 'RPR (Sifilis)', status: l.rprStatus },
    ];

    for (const s of serologyEntries) {
      if (!s.status || s.status === 'Pending') continue;
      items.push({
        id: `${l.id}_${s.key}`,
        recordDate: l.testDate,
        recordedAtTimestamp: l.createdAt,
        patientId: l.patientId,
        methadoneId: p?.methadoneId || '—',
        patientName: p?.fullName || 'Pesakit Tidak Dikenali',
        icNumber: p?.icNumber || '—',
        testCategory: s.category,
        scheduleOrContext: context,
        result: s.status,
        details: l.infectiousMonitoringNote || `Status direkodkan: ${s.status}`,
        performedBy: l.recordedBy,
      });
    }
  }

  items.sort((a, b) => {
    const d = a.recordDate.localeCompare(b.recordDate);
    if (d !== 0) return d;
    return a.recordedAtTimestamp.localeCompare(b.recordedAtTimestamp);
  });

  const urineTests = items.filter(
    (i) => i.testCategory === 'Ujian Urin 5-Strip',
  ).length;
  const rtkHiv = items.filter((i) => i.testCategory === 'RTK HIV').length;
  const rtkHepB = items.filter(
    (i) => i.testCategory === 'RTK Hepatitis B',
  ).length;
  const rtkHepC = items.filter(
    (i) => i.testCategory === 'RTK Hepatitis C',
  ).length;
  const rprTests = items.filter(
    (i) => i.testCategory === 'RPR (Sifilis)',
  ).length;
  const positiveFindings = items.filter((i) =>
    i.result.includes('Positif'),
  ).length;

  return {
    year,
    month,
    monthPrefix,
    monthLabel,
    generatedAt: new Date().toISOString(),
    counts: {
      totalExecuted: items.length,
      urineTests,
      rtkHiv,
      rtkHepB,
      rtkHepC,
      rprTests,
      positiveFindings,
    },
    items,
    urineRecords,
  };
}

export function compileMoWorkloadReport(
  db: MtmsDatabase,
  year: number,
  month: number,
): MoWorkloadReport {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthLabel = `${MALAY_MONTHS[month - 1] ?? month} ${year}`;
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));

  const assessments = db.clinicalAssessments
    .filter((c) => c.visitDate.slice(0, 7) === monthPrefix)
    .sort((a, b) => {
      const d = a.visitDate.localeCompare(b.visitDate);
      return d !== 0 ? d : a.createdAt.localeCompare(b.createdAt);
    });

  const items: MoWorkloadLineItem[] = assessments.map((c) => {
    const p = patientMap.get(c.patientId);
    return {
      id: c.id,
      visitDate: c.visitDate,
      recordedAtTimestamp: c.createdAt,
      patientId: c.patientId,
      methadoneId: p?.methadoneId || '—',
      patientName: p?.fullName || 'Pesakit Tidak Dikenali',
      icNumber: p?.icNumber || '—',
      treatmentWeek: c.treatmentWeek,
      currentPhase: c.currentPhase,
      suggestedPhase: c.suggestedPhase,
      currentDoseMg: p?.activePrescription.doseMg ?? 0,
      otiScore: c.otiScore,
      whoqolScore: c.whoqolScore,
      clinicalNotes: c.clinicalNotes,
      nextDoctorFollowUpDate: c.nextDoctorFollowUpDate,
      nextUrineDueDate: c.nextUrineDueDate,
      clinicianName: c.clinicianName,
    };
  });

  const uniquePatients = new Set(items.map((i) => i.patientId)).size;
  const phaseBreakdown = {
    Induksi: items.filter((i) => i.currentPhase === 'Induksi').length,
    Pentitratan: items.filter((i) => i.currentPhase === 'Pentitratan').length,
    Pengekalan: items.filter((i) => i.currentPhase === 'Pengekalan').length,
  };

  const otiValues = items
    .map((i) => i.otiScore)
    .filter((v): v is number => typeof v === 'number');
  const whoqolValues = items
    .map((i) => i.whoqolScore)
    .filter((v): v is number => typeof v === 'number');

  const avgOtiScore =
    otiValues.length > 0
      ? Number(
          (
            otiValues.reduce((acc, v) => acc + v, 0) / otiValues.length
          ).toFixed(1),
        )
      : null;
  const avgWhoqolScore =
    whoqolValues.length > 0
      ? Number(
          (
            whoqolValues.reduce((acc, v) => acc + v, 0) / whoqolValues.length
          ).toFixed(1),
        )
      : null;

  return {
    year,
    month,
    monthPrefix,
    monthLabel,
    generatedAt: new Date().toISOString(),
    counts: {
      totalFollowUps: items.length,
      uniquePatients,
      phaseBreakdown,
      avgOtiScore,
      avgWhoqolScore,
    },
    items,
  };
}

export function compileDailyClinicReport(
  db: MtmsDatabase,
  dateIso: string,
): DailyClinicReport {
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const strengthPerMl = db.sopConfig.methadoneStrengthMgPerMl || 5;

  // 1. Dispensing records on target date (exclude voided)
  const dispensingToday = db.dispensingRecords
    .filter((d) => !d.voided && d.dispensedDate === dateIso)
    .sort((a, b) => a.dispensedAt.localeCompare(b.dispensedAt));

  const dispensingByPatientToday = new Map<
    string,
    typeof dispensingToday
  >();
  for (const rec of dispensingToday) {
    const arr = dispensingByPatientToday.get(rec.patientId) || [];
    arr.push(rec);
    dispensingByPatientToday.set(rec.patientId, arr);
  }

  const todayIso = getTodayIsoDate();
  const recordsByPatient = new Map<string, typeof db.dispensingRecords>();
  for (const rec of db.dispensingRecords) {
    if (rec.voided) continue;
    const arr = recordsByPatient.get(rec.patientId) || [];
    arr.push(rec);
    recordsByPatient.set(rec.patientId, arr);
  }

  const activePatientsOnDate = db.patients.filter(
    (p) => p.status === 'Aktif' && p.startDate <= dateIso,
  );
  const candidateIds = new Set<string>([
    ...activePatientsOnDate.map((p) => p.id),
    ...Array.from(dispensingByPatientToday.keys()),
  ]);

  const attendedList: DailyAttendancePatientItem[] = [];
  const absentList: DailyAttendancePatientItem[] = [];
  const coveredByPriorDbbList: DailyAttendancePatientItem[] = [];

  let catDot = 0;
  let catDotDbb = 0;
  let catSplit = 0;
  let catTcaOrBypass = 0;

  for (const pid of candidateIds) {
    const patient = patientMap.get(pid);
    const recsToday = dispensingByPatientToday.get(pid) || [];
    const hasCounterVisitToday =
      recsToday.some((r) => r.dispensingType === 'DOT') ||
      recsToday.some(
        (r) => r.dispensingType === 'DBB' && dateIso < r.coverageStartDate,
      );

    if (recsToday.length > 0 && hasCounterVisitToday) {
      const totalVol = Number(
        recsToday.reduce((acc, r) => acc + (r.volumeMl || 0), 0).toFixed(2),
      );
      const totalBottles = recsToday.reduce(
        (acc, r) => acc + (r.bottleCount || 0),
        0,
      );
      const hasTcaOrBypass = recsToday.some(
        (r) =>
          r.regimenCategory === 'Request Due to TCA other agency' ||
          Boolean(r.tcaAgencyName) ||
          Boolean(r.isBypassDbb),
      );
      const hasSplit = recsToday.some(
        (r) => r.regimenCategory === 'Split Dose' || r.mode === 'Split-Dose',
      );
      const hasDbb = recsToday.some(
        (r) =>
          r.dispensingType === 'DBB' ||
          r.regimenCategory === 'DOT & DBB (1-6 Botol)',
      );

      if (hasTcaOrBypass) {
        catTcaOrBypass += 1;
      } else if (hasSplit) {
        catSplit += 1;
      } else if (hasDbb) {
        catDotDbb += 1;
      } else {
        catDot += 1;
      }

      const summaryParts = recsToday.map((r) => {
        if (r.dispensingType === 'DBB') {
          return `DBB ${r.bottleCount} btl (${formatShortDate(r.coverageStartDate)}–${formatShortDate(r.coverageEndDate)})`;
        }
        if (r.regimenCategory === 'Split Dose' || r.mode === 'Split-Dose') {
          return `Split Dose (${r.doseMg} mg)`;
        }
        return `DOT ${r.doseMg} mg`;
      });

      attendedList.push({
        patientId: pid,
        methadoneId: patient?.methadoneId || recsToday[0].methadoneId,
        fullName: patient?.fullName || recsToday[0].patientName,
        icNumber: patient?.icNumber || '—',
        phase: patient?.phase || 'Pengekalan',
        doseMg: patient?.activePrescription.doseMg ?? recsToday[0].doseMg,
        phone: patient?.phone || '—',
        expectedCategory:
          patient?.defaultRegimen === 'DOT & DBB (1-6 Botol)'
            ? `DOT & DBB (${resolvePatientDbbCycleBottles(patient)} btl)`
            : patient?.defaultRegimen || 'DOT',
        attendanceStatus: 'Hadir',
        dispensingSummary: summaryParts.join(' + '),
        volumeMl: totalVol,
        bottleCount: totalBottles,
        missedDays: recsToday[0].missedDaysAtDispense || 0,
      });
      continue;
    }

    if (!patient) continue;

    const scheduleEval = evaluatePatientScheduleOnDate(
      patient,
      recordsByPatient.get(pid) || [],
      dateIso,
      todayIso,
    );

    if (scheduleEval.isDbbTakeHomeDay) {
      coveredByPriorDbbList.push({
        patientId: pid,
        methadoneId: patient.methadoneId,
        fullName: patient.fullName,
        icNumber: patient.icNumber,
        phase: patient.phase,
        doseMg: patient.activePrescription.doseMg,
        phone: patient.phone,
        expectedCategory: 'Liputan DBB Aktif',
        attendanceStatus: 'Liputan DBB Aktif',
        dispensingSummary: scheduleEval.detailLabel,
        volumeMl: 0,
        bottleCount: 0,
        missedDays: 0,
      });
      continue;
    }

    const missedDays = calculateMissedDays(pid, db.dispensingRecords, dateIso);
    absentList.push({
      patientId: pid,
      methadoneId: patient.methadoneId,
      fullName: patient.fullName,
      icNumber: patient.icNumber,
      phase: patient.phase,
      doseMg: patient.activePrescription.doseMg,
      phone: patient.phone,
      expectedCategory:
        patient.defaultRegimen === 'DOT & DBB (1-6 Botol)'
          ? `DOT & DBB (${resolvePatientDbbCycleBottles(patient)} btl · Hari DOT)`
          : patient.defaultRegimen || 'DOT',
      attendanceStatus: 'Tidak Hadir',
      dispensingSummary:
        dateIso > todayIso
          ? scheduleEval.detailLabel
          : missedDays >= 3
            ? `Tidak hadir (${missedDays} hari tertinggal · Perlu semakan SOP)`
            : `Belum hadir pada ${formatShortDate(dateIso)}`,
      volumeMl: 0,
      bottleCount: 0,
      missedDays,
    });
  }

  attendedList.sort((a, b) => a.methadoneId.localeCompare(b.methadoneId));
  absentList.sort((a, b) => a.methadoneId.localeCompare(b.methadoneId));
  coveredByPriorDbbList.sort((a, b) =>
    a.methadoneId.localeCompare(b.methadoneId),
  );

  const expectedCount = attendedList.length + absentList.length;
  const attendanceRatePct =
    expectedCount > 0
      ? Number(((attendedList.length / expectedCount) * 100).toFixed(1))
      : 0;

  // 2. Psychotropic Ledger & Stock on dateIso (Live Cumulative Recalculation)
  const sortedLedger = recalculateLedgerBalances(
    db.psychotropicLedger,
    strengthPerMl,
  );

  const beforeEntries = sortedLedger.filter((e) => e.entryDate < dateIso);
  const openingBalanceMl =
    beforeEntries.length > 0
      ? Number(beforeEntries[beforeEntries.length - 1].balanceAfterMl.toFixed(2))
      : 0;

  const ledgerEntriesToday = sortedLedger.filter(
    (e) => e.entryDate === dateIso,
  );
  const stockInMl = Number(
    ledgerEntriesToday
      .filter((e) => e.entryType === 'MASUK')
      .reduce((acc, e) => acc + e.volumeMl, 0)
      .toFixed(2),
  );

  const stockAdjustments = ledgerEntriesToday.filter(
    (e) =>
      Boolean(e.isStockAdjustment) ||
      e.referenceNo.toUpperCase().startsWith('ADJ-'),
  );
  const stockAdjustmentOutMl = Number(
    stockAdjustments
      .filter((e) => e.entryType === 'KELUAR')
      .reduce((acc, e) => acc + e.volumeMl, 0)
      .toFixed(2),
  );
  const dispensingOutMl = Number(
    ledgerEntriesToday
      .filter(
        (e) =>
          e.entryType === 'KELUAR' &&
          !e.isStockAdjustment &&
          !e.referenceNo.toUpperCase().startsWith('ADJ-'),
      )
      .reduce((acc, e) => acc + e.volumeMl, 0)
      .toFixed(2),
  );
  const totalOutMl = Number((dispensingOutMl + stockAdjustmentOutMl).toFixed(2));
  const closingSystemBalanceMl =
    ledgerEntriesToday.length > 0
      ? Number(
          ledgerEntriesToday[ledgerEntriesToday.length - 1].balanceAfterMl.toFixed(
            2,
          ),
        )
      : openingBalanceMl;
  const liveCurrentBalanceMl =
    sortedLedger.length > 0
      ? Number(sortedLedger[sortedLedger.length - 1].balanceAfterMl.toFixed(2))
      : 0;
  const liveCurrentBalanceStrengthMg = Number(
    (liveCurrentBalanceMl * strengthPerMl).toFixed(2),
  );

  const dotVolumeMl = Number(
    dispensingToday
      .filter(
        (d) =>
          d.dispensingType === 'DOT' &&
          d.regimenCategory !== 'Split Dose' &&
          d.mode !== 'Split-Dose' &&
          d.regimenCategory !== 'Request Due to TCA other agency',
      )
      .reduce((acc, d) => acc + (d.volumeMl || 0), 0)
      .toFixed(2),
  );
  const dbbRecordsToday = dispensingToday.filter(
    (d) =>
      d.dispensingType === 'DBB' &&
      d.regimenCategory !== 'Request Due to TCA other agency',
  );
  const dbbVolumeMl = Number(
    dbbRecordsToday.reduce((acc, d) => acc + (d.volumeMl || 0), 0).toFixed(2),
  );
  const dbbBottlesIssued = dbbRecordsToday.reduce(
    (acc, d) => acc + (d.bottleCount || 0),
    0,
  );
  const splitDoseVolumeMl = Number(
    dispensingToday
      .filter(
        (d) => d.regimenCategory === 'Split Dose' || d.mode === 'Split-Dose',
      )
      .reduce((acc, d) => acc + (d.volumeMl || 0), 0)
      .toFixed(2),
  );
  const tcaVolumeMl = Number(
    dispensingToday
      .filter((d) => d.regimenCategory === 'Request Due to TCA other agency')
      .reduce((acc, d) => acc + (d.volumeMl || 0), 0)
      .toFixed(2),
  );

  const rawRecon = db.dailyReconciliations.find((r) => r.date === dateIso);
  const reconciliation = rawRecon
    ? {
        recorded: true,
        systemBalanceMl: rawRecon.systemBalanceMl,
        physicalBalanceMl: rawRecon.physicalBalanceMl,
        varianceMl: rawRecon.varianceMl,
        hasShortfall: rawRecon.varianceMl < -0.001,
        varianceReason: rawRecon.varianceReason || 'Tiada selisih (Seimbang)',
        verifiedBy: rawRecon.verifiedBy,
        verifiedAt: rawRecon.verifiedAt,
      }
    : null;

  // 3. Procedures, Screening & Clinical Events on dateIso
  const newRegistrations = db.patients.filter(
    (p) => p.startDate === dateIso || p.createdAt.slice(0, 10) === dateIso,
  );
  const urineTests = db.urineTests
    .filter((u) => u.testDate === dateIso)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const labScreenings = db.labScreenings
    .filter((l) => l.testDate === dateIso)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const ekgRecords = db.ekgRecords
    .filter((e) => e.testDate === dateIso)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const clinicalAssessments = db.clinicalAssessments
    .filter((c) => c.visitDate === dateIso)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const doctorOverrides = dispensingToday.filter((d) => d.overrideUsed);
  const dbbBypassApprovals = db.patients
    .filter(
      (p) =>
        p.dbbAssessment?.bypassApproval &&
        p.dbbAssessment.bypassApproval.approvedAt.slice(0, 10) === dateIso,
    )
    .map((p) => ({
      patientId: p.id,
      methadoneId: p.methadoneId,
      patientName: p.fullName,
      reasonType: p.dbbAssessment!.bypassApproval!.reasonType,
      amalanReason: p.dbbAssessment!.bypassApproval!.amalanReason,
      requestedBottles: p.dbbAssessment!.bypassApproval!.requestedBottles,
      pharmacistName:
        p.dbbAssessment!.bypassApproval!.approvedByPharmacistName,
      approvedAt: p.dbbAssessment!.bypassApproval!.approvedAt,
    }));
  const officialDocuments = db.officialDocumentLogs
    .filter((doc) => doc.issuedAt.slice(0, 10) === dateIso)
    .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));

  const totalProcedures =
    newRegistrations.length +
    urineTests.length +
    labScreenings.length +
    ekgRecords.length +
    clinicalAssessments.length +
    doctorOverrides.length +
    dbbBypassApprovals.length +
    officialDocuments.length;

  // 4. Incidents & Audit Logs on dateIso
  const incidentReports = db.incidentReports
    .filter((i) => i.incidentDate === dateIso)
    .sort((a, b) => a.incidentTime.localeCompare(b.incidentTime));
  const auditLogsOnDate = db.auditLogs
    .filter((a) => a.timestamp.slice(0, 10) === dateIso)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const stockStatusWarning =
    liveCurrentBalanceMl < 500
      ? 'AMARAN STOK RENDAH (< 500 ml): Sila jana Borang Inden tambahan dengan segera.'
      : 'Status baki stok semasa berada pada paras mencukupi.';

  const defaultStockStatusNote = `Penggunaan pada ${formatShortDate(dateIso)}: ${dispensingOutMl.toFixed(2)} ml (DOT: ${dotVolumeMl.toFixed(2)} ml · DBB: ${dbbVolumeMl.toFixed(2)} ml / ${dbbBottlesIssued} botol · Split: ${splitDoseVolumeMl.toFixed(2)} ml · TCA: ${tcaVolumeMl.toFixed(2)} ml). Baki tutup tarikh laporan: ${closingSystemBalanceMl.toFixed(2)} ml. Baki stok semasa live sistem: ${liveCurrentBalanceMl.toFixed(2)} ml (${liveCurrentBalanceStrengthMg.toLocaleString()} mg Methadone HCl). ${stockStatusWarning}`;

  return {
    dateIso,
    dateLabel: formatMalayDate(dateIso),
    generatedAt: new Date().toISOString(),
    attendance: {
      totalActivePatients: activePatientsOnDate.length,
      expectedCount,
      attendedCount: attendedList.length,
      absentCount: absentList.length,
      coveredByPriorDbbCount: coveredByPriorDbbList.length,
      attendanceRatePct,
      byCategory: {
        dot: catDot,
        dotDbb: catDotDbb,
        splitDose: catSplit,
        tcaOrBypass: catTcaOrBypass,
      },
      attendedList,
      absentList,
      coveredByPriorDbbList,
    },
    ledgerAndStock: {
      openingBalanceMl,
      stockInMl,
      dispensingOutMl,
      dispensingOutStrengthMg: Number(
        (dispensingOutMl * strengthPerMl).toFixed(2),
      ),
      stockAdjustmentOutMl,
      totalOutMl,
      closingSystemBalanceMl,
      liveCurrentBalanceMl,
      liveCurrentBalanceStrengthMg,
      defaultStockStatusNote,
      dotVolumeMl,
      dbbVolumeMl,
      dbbBottlesIssued,
      splitDoseVolumeMl,
      tcaVolumeMl,
      reconciliation,
      ledgerEntries: ledgerEntriesToday,
      dispensingRecords: dispensingToday,
      stockAdjustments,
    },
    proceduresAndScreening: {
      totalProcedures,
      newRegistrations,
      urineTests,
      labScreenings,
      ekgRecords,
      clinicalAssessments,
      doctorOverrides,
      dbbBypassApprovals,
      officialDocuments,
    },
    incidentsAndAudit: {
      incidentReports,
      auditLogsCount: auditLogsOnDate.length,
      keyAuditLogs: auditLogsOnDate.slice(0, 25),
    },
  };
}

export function compilePharmacistWorkloadReport(
  db: MtmsDatabase,
  year: number,
  month: number,
  targetDateIso: string,
): PharmacistWorkloadReport {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthLabel = `${MALAY_MONTHS[month - 1] ?? month} ${year}`;
  const strengthPerMl = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const sortedLedger = recalculateLedgerBalances(
    db.psychotropicLedger,
    strengthPerMl,
  );
  const ledgerByDispensingId = new Map(
    sortedLedger
      .filter((e) => Boolean(e.dispensingRecordId))
      .map((e) => [e.dispensingRecordId!, e]),
  );

  const items: PharmacistWorkloadLineItem[] = [];
  const dispensingLineListing: PharmacistDispensingLineItem[] = [];
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));

  // 1. Dispensing (DOT, DBB, Split Dose, TCA) in month (exclude voided)
  const monthDispensing = db.dispensingRecords.filter(
    (d) => !d.voided && d.dispensedDate.slice(0, 7) === monthPrefix,
  );
  const uniquePatientIds = new Set<string>();
  let dotCount = 0;
  let dbbCount = 0;
  let dbbBottlesIssued = 0;
  let totalDispensedMl = 0;
  let totalDispensedMg = 0;

  for (const d of monthDispensing) {
    uniquePatientIds.add(d.patientId);
    const patient = patientMap.get(d.patientId);
    const ledgerMatch = ledgerByDispensingId.get(d.id);
    const isSplitOrTca =
      d.regimenCategory === 'Split Dose' ||
      d.mode === 'Split-Dose' ||
      d.regimenCategory === 'Request Due to TCA other agency';
    const category =
      d.dispensingType === 'DBB' &&
      d.regimenCategory !== 'Request Due to TCA other agency'
        ? ('Pendispensan DBB' as const)
        : isSplitOrTca
          ? ('Split Dose / TCA' as const)
          : ('Pendispensan DOT' as const);

    if (category === 'Pendispensan DOT') dotCount += 1;
    if (category === 'Pendispensan DBB') {
      dbbCount += 1;
      dbbBottlesIssued += d.bottleCount || 0;
    } else if (
      d.dispensingType === 'DBB' &&
      d.regimenCategory === 'Request Due to TCA other agency'
    ) {
      dbbBottlesIssued += d.bottleCount || 0;
    }

    const totalMgForRec =
      d.dispensingType === 'DBB'
        ? Number((d.volumeMl * strengthPerMl).toFixed(2))
        : d.doseMg;
    totalDispensedMl += d.volumeMl || 0;
    totalDispensedMg += totalMgForRec;

    const resolvedFileNo =
      d.fileNo?.trim() ||
      (patient ? resolvePatientFileNo(patient) : d.methadoneId);
    const resolvedAddress =
      d.patientAddress?.trim() || patient?.address?.trim() || '—';
    const resolvedRxSerial =
      d.prescriptionSerialNo?.trim() ||
      (patient
        ? resolvePrescriptionSerialNo(patient)
        : `RX-${d.dispensedDate.slice(0, 4)}-${(d.methadoneId.split('-').pop() || '0001').padStart(4, '0')}`);
    const resolvedVerifiedBy =
      d.verifiedBy?.trim() ||
      (d.overrideUsed && d.overrideBy
        ? `${d.overrideBy} (Override Klinikal)`
        : d.isBypassDbb && d.bypassApprovedByPharmacist
          ? `${d.bypassApprovedByPharmacist} (Bypass PF)`
          : patient?.activePrescription.prescribedBy) ||
      'Pegawai Perubatan';

    const regimenLabel =
      d.regimenCategory === 'Request Due to TCA other agency'
        ? d.dispensingType === 'DBB'
          ? `TCA Agensi Lain (${d.bottleCount} btl)`
          : 'DOT (TCA Agensi Lain)'
        : d.regimenCategory === 'Split Dose' || d.mode === 'Split-Dose'
          ? 'Split Dose (2 bhg)'
          : d.dispensingType === 'DBB'
            ? `DBB (${d.bottleCount} btl)`
            : 'DOT';

    const doseMgMlLabel =
      d.dispensingType === 'DBB' && (d.bottleCount || 1) > 1
        ? `${d.doseMg} mg × ${d.bottleCount} btl (${totalMgForRec} mg) / ${d.volumeMl.toFixed(2)} ml (${strengthPerMl}mg/ml)`
        : `${d.doseMg} mg / ${d.volumeMl.toFixed(2)} ml (${strengthPerMl}mg/ml)`;

    dispensingLineListing.push({
      id: `pw_rx_${d.id}`,
      dispensingRecordId: d.id,
      fileNo: resolvedFileNo,
      dispensedDate: d.dispensedDate,
      dispensedAt: d.dispensedAt,
      dispensedTimestampLabel: formatTimestampWithSecondsMY(d.dispensedAt),
      patientName: d.patientName,
      methadoneId: d.methadoneId,
      address: resolvedAddress,
      prescriptionSerialNo: resolvedRxSerial,
      regimenLabel,
      doseMg: d.doseMg,
      totalDoseMg: totalMgForRec,
      volumeMl: d.volumeMl,
      strengthMgPerMl: strengthPerMl,
      doseMgMlLabel,
      bottleCount: d.bottleCount || 1,
      verifiedBy: resolvedVerifiedBy,
      dispensedBy: d.dispensedBy,
      notes: d.notes,
    });

    items.push({
      id: `pw_dsp_${d.id}`,
      recordDate: d.dispensedDate,
      recordTime: ledgerMatch?.entryTime || d.dispensedAt.slice(11, 16) || '09:00',
      recordedAtTimestamp: d.dispensedAt,
      category,
      referenceNo: ledgerMatch?.referenceNo || `${d.dispensingType}-${d.methadoneId}`,
      patientOrTarget: `${d.patientName} (${resolvedFileNo} · ${resolvedRxSerial})`,
      doseMg: d.doseMg,
      bottlesCount: d.bottleCount,
      volumeMl: d.volumeMl,
      balanceAfterMl: ledgerMatch?.balanceAfterMl,
      details:
        d.dispensingType === 'DBB'
          ? `Bekalan DBB ${d.bottleCount} botol (${formatShortDate(d.coverageStartDate)}–${formatShortDate(d.coverageEndDate)})${d.isBypassDbb ? ' · Bypass Farmasi' : ''}`
          : d.notes || `${d.regimenCategory || 'DOT'} · Pencairan ${d.dilutionMl} ml`,
      performedBy: d.dispensedBy,
    });
  }

  dispensingLineListing.sort((a, b) =>
    b.dispensedAt.localeCompare(a.dispensedAt),
  );

  // 2. Stock In (MASUK) in month
  const monthStockIn = sortedLedger.filter(
    (e) =>
      e.entryType === 'MASUK' && e.entryDate.slice(0, 7) === monthPrefix,
  );
  let stockInMl = 0;
  for (const e of monthStockIn) {
    stockInMl += e.volumeMl;
    items.push({
      id: `pw_in_${e.id}`,
      recordDate: e.entryDate,
      recordTime: e.entryTime || '08:00',
      recordedAtTimestamp: e.createdAt,
      category: 'Penerimaan Stok (Masuk)',
      referenceNo: e.referenceNo,
      patientOrTarget: `Kelompok: ${e.batchNo || '—'} (Luput ${formatShortDate(e.expiryDate)})`,
      volumeMl: e.volumeMl,
      balanceAfterMl: e.balanceAfterMl,
      details: e.notes || `Penerimaan stok +${e.volumeMl} ml (${e.strengthMg} mg)`,
      performedBy: e.recordedBy,
    });
  }

  // 3. Borang Inden in month
  const monthIndents = (db.psychotropicIndents || []).filter(
    (ind) => ind.indentDate.slice(0, 7) === monthPrefix,
  );
  for (const ind of monthIndents) {
    items.push({
      id: `pw_ind_${ind.id}`,
      recordDate: ind.indentDate,
      recordTime: ind.createdAt.slice(11, 16) || '09:00',
      recordedAtTimestamp: ind.createdAt,
      category: 'Borang Inden Stok',
      referenceNo: ind.indentNo,
      patientOrTarget: ind.supplierName,
      bottlesCount: ind.requestedBottles1L,
      volumeMl: ind.requestedVolumeMl,
      balanceAfterMl: ind.stockBalanceAtIndentMl,
      details: `${ind.requestedBottles1L} botol 1L (${ind.status}) · ${ind.reasonNotes}`,
      performedBy: ind.requestedBy,
    });
  }

  // 4. DBB Bypass approvals in month
  let bypassApprovals = 0;
  for (const p of db.patients) {
    const bypass = p.dbbAssessment?.bypassApproval;
    if (bypass && bypass.approvedAt.slice(0, 7) === monthPrefix) {
      bypassApprovals += 1;
      items.push({
        id: `pw_byp_${p.id}_${bypass.approvedAt}`,
        recordDate: bypass.approvedAt.slice(0, 10),
        recordTime: bypass.approvedAt.slice(11, 16) || '10:00',
        recordedAtTimestamp: bypass.approvedAt,
        category: 'Kelulusan Bypass DBB',
        referenceNo: bypass.evidenceReferenceNo || 'BYPASS-PF',
        patientOrTarget: `${p.fullName} (${p.methadoneId})`,
        bottlesCount: bypass.requestedBottles,
        volumeMl: 0,
        details: `${bypass.reasonType} (${bypass.requestedBottles} btl) · Amalan: ${bypass.amalanReason}`,
        performedBy: bypass.approvedByPharmacistName,
      });
    }
  }

  // 5. Daily Check & Found and Stock Shortfall Adjustments in month
  let checkFoundAndAdjustments = 0;
  const monthAdjustments = sortedLedger.filter(
    (e) =>
      e.entryDate.slice(0, 7) === monthPrefix &&
      (Boolean(e.isStockAdjustment) ||
        e.referenceNo.toUpperCase().startsWith('ADJ-')),
  );
  for (const adj of monthAdjustments) {
    checkFoundAndAdjustments += 1;
    items.push({
      id: `pw_adj_${adj.id}`,
      recordDate: adj.entryDate,
      recordTime: adj.entryTime || '16:30',
      recordedAtTimestamp: adj.createdAt,
      category: 'Check & Found / Pelarasan',
      referenceNo: adj.referenceNo,
      patientOrTarget: 'Pelarasan Stok Kurang',
      volumeMl: adj.volumeMl,
      balanceAfterMl: adj.balanceAfterMl,
      details: adj.adjustmentReason || adj.notes || 'Pelarasan stok lejar',
      performedBy: adj.recordedBy,
    });
  }

  const monthRecons = db.dailyReconciliations.filter(
    (r) => r.date.slice(0, 7) === monthPrefix,
  );
  for (const r of monthRecons) {
    checkFoundAndAdjustments += 1;
    items.push({
      id: `pw_rec_${r.id}`,
      recordDate: r.date,
      recordTime: r.verifiedAt.slice(11, 16) || '17:00',
      recordedAtTimestamp: r.verifiedAt,
      category: 'Check & Found / Pelarasan',
      referenceNo: `CHK-${r.date.replace(/-/g, '')}`,
      patientOrTarget: 'Semakan Tutup Kaunter Fizikal',
      volumeMl: r.physicalBalanceMl,
      balanceAfterMl: r.systemBalanceMl,
      details: `Sistem ${r.systemBalanceMl.toFixed(2)} ml · Fizikal ${r.physicalBalanceMl.toFixed(2)} ml · Selisih ${r.varianceMl.toFixed(2)} ml${r.varianceReason ? ` (${r.varianceReason})` : ''}`,
      performedBy: r.verifiedBy,
    });
  }

  items.sort((a, b) => {
    const d = b.recordDate.localeCompare(a.recordDate);
    if (d !== 0) return d;
    return b.recordedAtTimestamp.localeCompare(a.recordedAtTimestamp);
  });

  return {
    year,
    month,
    monthPrefix,
    monthLabel,
    targetDateIso,
    generatedAt: new Date().toISOString(),
    dailyUsage: getDailyLedgerUsageSummary(db, targetDateIso),
    counts: {
      totalTransactions: items.length,
      dispensingEvents: monthDispensing.length,
      uniquePatientsDispensed: uniquePatientIds.size,
      dotCount,
      dbbCount,
      dbbBottlesIssued,
      totalDispensedMl: Number(totalDispensedMl.toFixed(2)),
      totalDispensedMg: Number(totalDispensedMg.toFixed(2)),
      bypassApprovals,
      stockInCount: monthStockIn.length,
      stockInMl: Number(stockInMl.toFixed(2)),
      indentCount: monthIndents.length,
      checkFoundAndAdjustments,
    },
    items,
    dispensingLineListing,
  };
}

export function compileDailyPsychotropicAuditReport(
  db: MtmsDatabase,
  dateIso: string,
): DailyPsychotropicAuditReport {
  const strengthPerMl = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const summary = getDailyLedgerUsageSummary(db, dateIso);
  const sortedLedger = recalculateLedgerBalances(
    db.psychotropicLedger,
    strengthPerMl,
  );
  const ledgerEntries = sortedLedger.filter((e) => e.entryDate === dateIso);
  const reconciliation =
    db.dailyReconciliations.find((r) => r.date === dateIso) || null;
  const indentsOnDate = (db.psychotropicIndents || []).filter(
    (ind) => ind.indentDate === dateIso || ind.receivedDate === dateIso,
  );

  const auditTrailEntries = db.auditLogs
    .filter(
      (a) =>
        a.timestamp.slice(0, 10) === dateIso &&
        (a.module === 'Lejar' || a.module === 'DOT' || a.module === 'DBB'),
    )
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const lowStockNotice =
    summary.liveBalanceMl < 500
      ? 'AMARAN STOK RENDAH (< 500 ml): Sila sediakan Borang Inden tambahan dengan segera.'
      : 'Status baki stok semasa mencukupi untuk operasi klinik.';

  const stockStatusNote = `Penggunaan pada ${formatShortDate(dateIso)}: ${summary.dispensingOutMl.toFixed(2)} ml (DOT: ${summary.dotVolumeMl.toFixed(2)} ml / ${summary.dotCount} sesi · DBB: ${summary.dbbVolumeMl.toFixed(2)} ml / ${summary.dbbBottles} botol · Split Dose: ${summary.splitVolumeMl.toFixed(2)} ml · TCA: ${summary.tcaVolumeMl.toFixed(2)} ml). Baki tutup tarikh laporan: ${summary.closingBalanceMl.toFixed(2)} ml. Baki stok semasa live sistem: ${summary.liveBalanceMl.toFixed(2)} ml (${summary.liveBalanceMg.toLocaleString()} mg Methadone HCl). ${lowStockNotice}`;

  return {
    dateIso,
    dateLabel: formatMalayDate(dateIso),
    generatedAt: new Date().toISOString(),
    summary,
    reconciliation,
    ledgerEntries,
    indentsOnDate,
    auditTrailEntries,
    stockStatusNote,
  };
}

export interface MonthlyRetenActivityPreview {
  key: string;
  year: number;
  month: number;
  monthLabel: string;
  dispensingCount: number;
  urineCount: number;
  clinicalCount: number;
  ledgerCount: number;
  hasActivity: boolean;
}

export function getMonthlyRetenActivityPreview(
  db: MtmsDatabase,
  year: number,
  month: number,
): MonthlyRetenActivityPreview {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthLabel = `${MALAY_MONTHS[month - 1] ?? month} ${year}`;
  const dispensingCount = db.dispensingRecords.filter(
    (d) => !d.voided && d.dispensedDate.slice(0, 7) === monthPrefix,
  ).length;
  const urineCount = db.urineTests.filter(
    (u) => u.testDate.slice(0, 7) === monthPrefix,
  ).length;
  const clinicalCount = db.clinicalAssessments.filter(
    (c) => c.visitDate.slice(0, 7) === monthPrefix,
  ).length;
  const ledgerCount = db.psychotropicLedger.filter(
    (l) => l.entryDate.slice(0, 7) === monthPrefix,
  ).length;

  return {
    key: monthPrefix,
    year,
    month,
    monthLabel,
    dispensingCount,
    urineCount,
    clinicalCount,
    ledgerCount,
    hasActivity:
      dispensingCount + urineCount + clinicalCount + ledgerCount > 0,
  };
}

export function compileBatchMonthlyRetenReports(
  db: MtmsDatabase,
  monthSelections: Array<{ year: number; month: number }>,
  options: BatchRetenIncludeOptions,
): BatchMonthlyRetenItem[] {
  const uniqueMap = new Map<string, { year: number; month: number }>();
  for (const sel of monthSelections) {
    if (sel.month < 1 || sel.month > 12) continue;
    const key = `${sel.year}-${String(sel.month).padStart(2, '0')}`;
    uniqueMap.set(key, sel);
  }

  const sortedSelections = Array.from(uniqueMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, val]) => val);

  return sortedSelections.map(({ year, month }) => {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    return {
      year,
      month,
      key,
      monthlyReport: compileMonthlyReport(db, year, month),
      pppWorkload: options.includePppWorkloadSummary
        ? compilePppWorkloadReport(db, year, month)
        : undefined,
      moWorkload: options.includeMoWorkloadSummary
        ? compileMoWorkloadReport(db, year, month)
        : undefined,
    };
  });
}




