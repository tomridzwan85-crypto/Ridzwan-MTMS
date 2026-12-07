import type {
  CompiledMonthlyReport,
  DailyClinicReport,
  FacilitySettings,
  IndividualPatientMonthlyReport,
  IndividualPatientMonthlySummaryRow,
} from '../types';

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvRows(rows: (string | number | boolean | undefined)[][], filename: string): void {
  const csvContent = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportMonthlyReportCsv(
  report: CompiledMonthlyReport,
  facility: FacilitySettings,
): void {
  const rows: (string | number)[][] = [
    ['RETEN BULANAN PROGRAM RAWATAN METHADONE (KKM)', ''],
    ['Fasiliti', `${facility.facilityName} (${facility.facilityCode})`],
    ['Tempoh Laporan', report.monthLabel],
    ['', ''],
    ['LAMPIRAN 24A — PENDAFTARAN & KEHADIRAN KLINIKAL', 'Nilai'],
    ['Jumlah Pendaftaran Kumulatif', report.lampiran24A.cumulativeRegistered],
    ['Pesakit Aktif Semasa', report.lampiran24A.activePatients],
    ['Pendaftaran Baru Bulan Ini', report.lampiran24A.newRegistrations],
    ['Tamat / Digantung / Berpindah / Meninggal', report.lampiran24A.exitedOrSuspendedOrTransferred],
    ['Fasa Induksi (Aktif)', report.lampiran24A.phaseCounts.Induksi],
    ['Fasa Pentitratan (Aktif)', report.lampiran24A.phaseCounts.Pentitratan],
    ['Fasa Pengekalan (Aktif)', report.lampiran24A.phaseCounts.Pengekalan],
    ['Pesakit Dos > 100 mg (Wajib EKG)', report.lampiran24A.highDoseOver100MgCount],
    ['Jumlah Sesi Pendispensan DOT', report.lampiran24A.dotSessionsCount],
    ['Jumlah Sesi Pendispensan DBB', report.lampiran24A.dbbSessionsCount],
    ['', ''],
    ['LAMPIRAN 24B — SARINGAN, MAKMAL & STOK FARMASI', 'Nilai'],
    ['Jumlah Ujian Urin 5-Strip Bulan Ini', report.lampiran24B.urineTotalTests],
    ['Positif Heroin', report.lampiran24B.urinePositiveByStrip.heroin],
    ['Positif THC', report.lampiran24B.urinePositiveByStrip.thc],
    ['Positif Benzo', report.lampiran24B.urinePositiveByStrip.benzo],
    ['Positif Methamphetamine', report.lampiran24B.urinePositiveByStrip.meth],
    ['Positif Amphetamine', report.lampiran24B.urinePositiveByStrip.amp],
    ['HIV Disaring / Positif', `${report.lampiran24B.infectiousCounts.hivScreened} / ${report.lampiran24B.infectiousCounts.hivPositive}`],
    ['Hepatitis B Disaring / Positif', `${report.lampiran24B.infectiousCounts.hepBScreened} / ${report.lampiran24B.infectiousCounts.hepBPositive}`],
    ['Hepatitis C Disaring / Positif', `${report.lampiran24B.infectiousCounts.hepCScreened} / ${report.lampiran24B.infectiousCounts.hepCPositive}`],
    ['TB Disaring / Abnormal', `${report.lampiran24B.infectiousCounts.tbScreened} / ${report.lampiran24B.infectiousCounts.tbAbnormal}`],
    ['Baki Awal Sirap Methadone (ml)', report.lampiran24B.ledgerSummary.openingBalanceMl],
    ['Jumlah Stok Masuk (ml)', report.lampiran24B.ledgerSummary.totalInMl],
    ['Jumlah Stok Keluar DOT+DBB (ml)', report.lampiran24B.ledgerSummary.totalOutMl],
    ['Baki Akhir Sirap Methadone (ml)', report.lampiran24B.ledgerSummary.closingBalanceMl],
  ];

  downloadCsvRows(
    rows,
    `Reten_Methadone_${report.year}_${String(report.month).padStart(2, '0')}.csv`,
  );
}

export function exportAllPatientsMonthlySummaryCsv(
  rowsData: IndividualPatientMonthlySummaryRow[],
  monthLabel: string,
  year: number,
  month: number,
  facility: FacilitySettings,
): void {
  const rows: (string | number)[][] = [
    ['RINGKASAN LAPORAN BULANAN SEMUA PESAKIT BERDAFTAR (MTMS KKM)'],
    ['Fasiliti', `${facility.facilityName} (${facility.facilityCode})`],
    ['Tempoh Laporan', monthLabel],
    [''],
    [
      'ID Methadone',
      'Nama Penuh',
      'No. Kad Pengenalan',
      'Fasa',
      'Status',
      'Dos Semasa (mg)',
      'Sesi DOT',
      'Sesi DBB',
      'Jumlah Botol DBB',
      'Split Dose',
      'TCA Agensi Lain',
      'Jumlah Sirap (ml)',
      'Susulan Klinikal',
      'Ujian Urin',
      'Urin Positif',
      'Saringan Makmal',
      'EKG',
      'Insiden',
      'Dokumen Rasmi',
    ],
    ...rowsData.map((r) => [
      r.methadoneId,
      r.fullName,
      r.icNumber,
      r.phase,
      r.status,
      r.currentDoseMg,
      r.dotSessions,
      r.dbbSessions,
      r.dbbBottlesTotal,
      r.splitDoseSessions,
      r.tcaAgencySessions,
      r.totalSyrupMl,
      r.followUpCount,
      r.urineCount,
      r.urinePositiveCount,
      r.labCount,
      r.ekgCount,
      r.incidentCount,
      r.documentCount,
    ]),
  ];

  downloadCsvRows(
    rows,
    `Ringkasan_Bulanan_Pesakit_${year}_${String(month).padStart(2, '0')}.csv`,
  );
}

export function exportIndividualPatientMonthlyCsv(
  report: IndividualPatientMonthlyReport,
  facility: FacilitySettings,
): void {
  const { patient, summary } = report;
  const rows: (string | number | undefined)[][] = [
    ['LAPORAN KESELURUHAN INDIVIDU PESAKIT (BULANAN) — MTMS KKM'],
    ['Fasiliti', `${facility.facilityName} (${facility.facilityCode})`],
    ['Tempoh Laporan', report.monthLabel],
    [''],
    ['MAKLUMAT PESAKIT'],
    ['ID Methadone', patient.methadoneId, 'Nama Penuh', patient.fullName],
    ['No. Kad Pengenalan', patient.icNumber, 'Tarikh Mula Rawatan', patient.startDate],
    ['Fasa Rawatan', patient.phase, 'Status', patient.status],
    ['Dos Semasa (mg)', patient.activePrescription.doseMg, 'Tamat Preskripsi', patient.activePrescription.expiryDate],
    [''],
    ['RINGKASAN BULANAN'],
    ['Sesi DOT', summary.dotSessions, 'Sesi DBB', summary.dbbSessions],
    ['Jumlah Botol DBB', summary.dbbBottlesTotal, 'Jumlah Sirap Didispens (ml)', summary.totalSyrupMl],
    ['Split Dose', summary.splitDoseSessions, 'TCA Agensi Lain', summary.tcaAgencySessions],
    ['Susulan Klinikal', summary.followUpCount, 'Ujian Urin (Positif)', `${summary.urineCount} (${summary.urinePositiveCount})`],
    ['Saringan Makmal Bulan Ini', summary.labCount, 'Rekod EKG Bulan Ini', summary.ekgCount],
    ['Insiden', summary.incidentCount, 'Dokumen Rasmi Dikeluarkan', summary.documentCount],
    [''],
    ['A. REKOD KEDATANGAN & PENDISPENSAN'],
    ['Tarikh', 'Jenis', 'Regimen', 'Dos (mg)', 'Isipadu (ml)', 'Botol', 'Tempoh Bekalan', 'Hari Terlepas', 'Catatan / TCA / Override', 'Staf'],
    ...report.dispensingRecords.map((d) => [
      d.dispensedDate,
      d.dispensingType,
      d.regimenCategory || d.mode || 'DOT',
      d.doseMg,
      d.volumeMl,
      d.bottleCount,
      `${d.coverageStartDate} - ${d.coverageEndDate} (${d.daysSupply}h)`,
      d.missedDaysAtDispense,
      [
        d.tcaAgencyName ? `TCA: ${d.tcaAgencyName}` : '',
        d.overrideUsed ? `Override (${d.overrideBy || 'MO'}): ${d.overrideReason || ''}` : '',
        d.notes || '',
      ]
        .filter(Boolean)
        .join(' | ') || '—',
      d.dispensedBy,
    ]),
    [''],
    ['B. REKOD SUSULAN KLINIKAL'],
    ['Tarikh Lawatan', 'Minggu', 'Fasa Semasa', 'Fasa Cadangan', 'Skor OTI', 'Skor WHOQOL', 'Catatan Klinikal', 'Susulan Seterusnya', 'Doktor / Pakar'],
    ...report.clinicalAssessments.map((c) => [
      c.visitDate,
      c.treatmentWeek,
      c.currentPhase,
      c.suggestedPhase,
      c.otiScore ?? '—',
      c.whoqolScore ?? '—',
      c.clinicalNotes,
      c.nextDoctorFollowUpDate,
      c.clinicianName,
    ]),
    [''],
    ['C. REKOD UJIAN URIN 5-STRIP (LAMPIRAN 11)'],
    ['Tarikh Ujian', 'Jadual', 'Heroin', 'THC', 'Benzo', 'Meth', 'Amp', 'Ringkasan', 'Catatan', 'Staf'],
    ...report.urineTests.map((u) => [
      u.testDate,
      u.scheduleType,
      u.strips.heroin,
      u.strips.thc,
      u.strips.benzo,
      u.strips.meth,
      u.strips.amp,
      u.summary,
      u.notes || '—',
      u.staffName,
    ]),
    [''],
    ['D. REKOD SARINGAN MAKMAL & EKG'],
    ['Tarikh', 'Status LFT', 'ALT / AST / ALP / Bilirubin', 'HIV', 'Hep B', 'Hep C', 'TB X-Ray / Gejala', 'Direkod Oleh'],
    ...report.labScreeningsInMonth.map((l) => [
      l.testDate,
      l.lftStatus,
      `${l.lft.alt ?? '—'} / ${l.lft.ast ?? '—'} / ${l.lft.alp ?? '—'} / ${l.lft.totalBilirubin ?? '—'}`,
      l.hivStatus,
      l.hepBStatus,
      l.hepCStatus,
      `${l.tbXrayStatus}${l.tbSymptoms.length ? ` (${l.tbSymptoms.join('; ')})` : ''}`,
      l.recordedBy,
    ]),
    ['Tarikh EKG', 'QTc (ms)', 'Interpretasi', 'Catatan', 'Direkod Oleh'],
    ...report.ekgRecordsInMonth.map((e) => [
      e.testDate,
      e.qtcMs,
      e.interpretation,
      e.notes || '—',
      e.recordedBy,
    ]),
    [''],
    ['E. REKOD INSIDEN & DOKUMEN RASMI'],
    ['Jenis Rekod', 'Tarikh', 'Kategori / Jenis Dokumen', 'Butiran', 'Status / Staf'],
    ...report.incidentReports.map((i) => [
      'Insiden (Lamp. 26)',
      `${i.incidentDate} ${i.incidentTime}`,
      i.category,
      i.description,
      `${i.status} (${i.reportedBy})`,
    ]),
    ...report.officialDocumentLogs.map((doc) => [
      'Dokumen Rasmi',
      doc.issuedAt.slice(0, 10),
      doc.docType,
      doc.details,
      doc.issuedBy,
    ]),
  ];

  downloadCsvRows(
    rows,
    `Laporan_Individu_${patient.methadoneId}_${report.year}_${String(report.month).padStart(2, '0')}.csv`,
  );
}

export function exportDailyClinicReportCsv(
  report: DailyClinicReport,
  facility: FacilitySettings,
  operationNotes?: string,
  stockBalanceNote?: string,
): void {
  const recon = report.ledgerAndStock.reconciliation;
  const resolvedStockNote =
    stockBalanceNote?.trim() || report.ledgerAndStock.defaultStockStatusNote;
  const rows: (string | number | undefined)[][] = [
    ['LAPORAN HARIAN OPERASI KLINIK METHADONE (KKM)'],
    ['Fasiliti', `${facility.facilityName} (${facility.facilityCode})`],
    ['Tarikh Operasi', `${report.dateLabel} (${report.dateIso})`],
    ['Cap Masa Jana', report.generatedAt],
    [''],
    ['SEKSYEN A: RINGKASAN KEDATANGAN PESAKIT'],
    ['Pesakit Aktif Keseluruhan', report.attendance.totalActivePatients],
    ['Sepatutnya Hadir di Kaunter Hari Ini', report.attendance.expectedCount],
    ['Jumlah Hadir & Didispens', report.attendance.attendedCount],
    ['Jumlah Tidak Hadir', report.attendance.absentCount],
    ['Kadar Kehadiran (%)', `${report.attendance.attendanceRatePct}%`],
    ['Dalam Liputan DBB Aktif (Bekalan Terdahulu)', report.attendance.coveredByPriorDbbCount],
    [''],
    ['SENARAI PESAKIT HADIR'],
    ['ID Methadone', 'Nama Penuh', 'Fasa', 'Dos (mg)', 'Butiran Pendispensan', 'Isipadu (ml)', 'Botol'],
    ...report.attendance.attendedList.map((a) => [
      a.methadoneId,
      a.fullName,
      a.phase,
      a.doseMg,
      a.dispensingSummary,
      a.volumeMl,
      a.bottleCount,
    ]),
    [''],
    ['SENARAI PESAKIT TIDAK HADIR'],
    ['ID Methadone', 'Nama Penuh', 'Fasa', 'Dos (mg)', 'No. Telefon', 'Hari Tertinggal', 'Status'],
    ...report.attendance.absentList.map((a) => [
      a.methadoneId,
      a.fullName,
      a.phase,
      a.doseMg,
      a.phone,
      a.missedDays,
      a.dispensingSummary,
    ]),
    [''],
    ['SEKSYEN B: LEJAR PSIKOTROPIK, DISPENSING HARIAN & PELARASAN STOK'],
    ['Baki Pembukaan Hari (ml)', report.ledgerAndStock.openingBalanceMl],
    ['Stok Masuk Hari Ini (ml)', report.ledgerAndStock.stockInMl],
    ['Pengeluaran Pendispensan Harian (ml)', report.ledgerAndStock.dispensingOutMl],
    ['- Pengeluaran DOT (ml)', report.ledgerAndStock.dotVolumeMl],
    ['- Pengeluaran DBB (ml / Botol)', `${report.ledgerAndStock.dbbVolumeMl} ml (${report.ledgerAndStock.dbbBottlesIssued} btl)`],
    ['- Pengeluaran Split Dose (ml)', report.ledgerAndStock.splitDoseVolumeMl],
    ['- Pengeluaran TCA Agensi Lain (ml)', report.ledgerAndStock.tcaVolumeMl],
    ['Pelarasan Stok Kurang (ml)', report.ledgerAndStock.stockAdjustmentOutMl],
    ['Jumlah Stok Keluar Keseluruhan (ml)', report.ledgerAndStock.totalOutMl],
    ['Baki Akhir Sistem Tarikh Laporan (ml)', report.ledgerAndStock.closingSystemBalanceMl],
    ['Baki Stok Semasa Live Sistem (ml)', `${report.ledgerAndStock.liveCurrentBalanceMl} ml (${report.ledgerAndStock.liveCurrentBalanceStrengthMg} mg)`],
    ['Catatan Baki Stok Semasa', resolvedStockNote],
    ['Semakan Fizikal (Baki Sistem / Fizikal / Selisih)', recon ? `${recon.systemBalanceMl} ml / ${recon.physicalBalanceMl} ml / ${recon.varianceMl} ml` : 'Belum Direkodkan'],
    ['Alasan Kurang / Pelarasan Stok', recon?.varianceReason || '—'],
    ['Disahkan Oleh', recon?.verifiedBy || '—'],
    [''],
    ['TRANSAKSI LEJAR PSIKOTROPIK HARI INI'],
    ['Masa', 'Jenis', 'No. Rujukan', 'Butiran / Pesakit / Alasan Pelarasan', 'Isipadu (ml)', 'Baki Selepas (ml)', 'Pegawai'],
    ...report.ledgerAndStock.ledgerEntries.map((e) => [
      e.entryTime,
      e.entryType,
      e.referenceNo,
      e.adjustmentReason || e.notes || e.patientName || '—',
      e.entryType === 'MASUK' ? `+${e.volumeMl}` : `-${e.volumeMl}`,
      e.balanceAfterMl,
      e.recordedBy,
    ]),
    [''],
    ['SEKSYEN C: PROSEDUR, SARINGAN & DOKUMEN HARIAN'],
    ['Pendaftaran Baru', report.proceduresAndScreening.newRegistrations.length],
    ['Ujian Urin 5-Strip', report.proceduresAndScreening.urineTests.length],
    ['Saringan Makmal / Serologi / TB', report.proceduresAndScreening.labScreenings.length],
    ['Rekod EKG', report.proceduresAndScreening.ekgRecords.length],
    ['Susulan Klinikal Pegawai Perubatan', report.proceduresAndScreening.clinicalAssessments.length],
    ['Override Doktor (Dos Tertinggal)', report.proceduresAndScreening.doctorOverrides.length],
    ['Kelulusan Bypass DBB Farmasi', report.proceduresAndScreening.dbbBypassApprovals.length],
    ['Dokumen Rasmi Dikeluarkan', report.proceduresAndScreening.officialDocuments.length],
    [''],
    ['SEKSYEN D: REKOD INSIDEN (LAMPIRAN 26) & CATATAN OPERASI'],
    ['Masa', 'Kategori', 'Pesakit', 'Lokasi', 'Huraian & Tindakan Segera', 'Status', 'Dilaporkan Oleh'],
    ...report.incidentsAndAudit.incidentReports.map((i) => [
      i.incidentTime,
      i.category,
      i.patientName || '—',
      i.location,
      `${i.description} | Tindakan: ${i.immediateAction}`,
      i.status,
      i.reportedBy,
    ]),
    ['Catatan Tambahan Operasi Klinik', operationNotes?.trim() || '—'],
  ];

  downloadCsvRows(rows, `Laporan_Harian_Klinik_${report.dateIso}.csv`);
}

