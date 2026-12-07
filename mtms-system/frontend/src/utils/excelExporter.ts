import * as XLSX from 'xlsx';
import type {
  DailyClinicReport,
  FacilitySettings,
  MoWorkloadReport,
  PharmacistWorkloadReport,
  PppWorkloadReport,
} from '../types';
import { formatTimestampMY } from './dateFormatters';

export function exportPppWorkloadExcel(
  report: PppWorkloadReport,
  facility: FacilitySettings,
): void {
  const wb = XLSX.utils.book_new();
  const generatedTimestamp = formatTimestampMY(report.generatedAt);

  // Sheet 1: Ringkasan Beban Kerja PPP
  const summaryRows = [
    ['KEMENTERIAN KESIHATAN MALAYSIA'],
    ['RETEN BEBAN KERJA PENOLONG PEGAWAI PERUBATAN (PPP) — SARINGAN KLINIKAL'],
    ['Fasiliti', `${facility.facilityName} (${facility.facilityCode})`],
    ['PKD / JKN', `${facility.pkdName || '—'} / ${facility.jknName || '—'}`],
    ['Tempoh Reten', report.monthLabel],
    ['Cap Masa Jana Fail', generatedTimestamp],
    [''],
    ['KATEGORI UJIAN / SARINGAN DILAKSANAKAN', 'JUMLAH DILAKSANAKAN'],
    ['Ujian Urin 5-Strip (Lampiran 11)', report.counts.urineTests],
    ['RTK HIV', report.counts.rtkHiv],
    ['RTK Hepatitis B', report.counts.rtkHepB],
    ['RTK Hepatitis C', report.counts.rtkHepC],
    ['RPR (Sifilis)', report.counts.rprTests],
    ['JUMLAH KESELURUHAN BEBAN KERJA PPP', report.counts.totalExecuted],
    ['Bilangan Dapatan Positif', report.counts.positiveFindings],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 46 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Beban PPP');

  // Sheet 2: Line Listing Keseluruhan Saringan PPP (dengan Cap Masa)
  const lineHeader = [
    'Bil',
    'Cap Masa Rekod (ISO)',
    'Cap Masa Rekod (MY)',
    'Tarikh Ujian',
    'ID Methadone',
    'Nama Pesakit',
    'No. Kad Pengenalan',
    'Jenis Ujian / Saringan',
    'Jadual / Konteks',
    'Keputusan',
    'Butiran Terperinci',
    'Dilaksanakan Oleh (PPP / Staf)',
  ];
  const lineRows = report.items.map((item, idx) => [
    idx + 1,
    item.recordedAtTimestamp,
    formatTimestampMY(item.recordedAtTimestamp),
    item.recordDate,
    item.methadoneId,
    item.patientName,
    item.icNumber,
    item.testCategory,
    item.scheduleOrContext,
    item.result,
    item.details,
    item.performedBy,
  ]);
  const wsLines = XLSX.utils.aoa_to_sheet([
    ['LINE LISTING BEBAN KERJA PPP — URIN, RTK HIV, HEP B, HEP C & RPR'],
    [`Fasiliti: ${facility.facilityName} (${facility.facilityCode})`, `Tempoh: ${report.monthLabel}`, `Dijana pada: ${generatedTimestamp}`],
    [],
    lineHeader,
    ...lineRows,
  ]);
  wsLines['!cols'] = [
    { wch: 6 },
    { wch: 25 },
    { wch: 18 },
    { wch: 13 },
    { wch: 16 },
    { wch: 28 },
    { wch: 16 },
    { wch: 20 },
    { wch: 18 },
    { wch: 24 },
    { wch: 46 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsLines, 'Line Listing PPP');

  // Sheet 3: Perincian 5-Strip Urin
  const urineHeader = [
    'Bil',
    'Cap Masa Rekod (MY)',
    'Tarikh Ujian',
    'ID Methadone',
    'Jadual',
    'Heroin',
    'THC',
    'Benzo',
    'Meth',
    'Amp',
    'Ringkasan',
    'Staf Bertugas',
    'Catatan',
  ];
  const urineRows = report.urineRecords.map((u, idx) => {
    const matched = report.items.find((i) => i.id === `${u.id}_urine`);
    return [
      idx + 1,
      formatTimestampMY(u.createdAt),
      u.testDate,
      matched?.methadoneId || u.patientId,
      u.scheduleType,
      u.strips.heroin,
      u.strips.thc,
      u.strips.benzo,
      u.strips.meth,
      u.strips.amp,
      u.summary,
      u.staffName,
      u.notes || '—',
    ];
  });
  const wsUrine = XLSX.utils.aoa_to_sheet([
    ['PERINCIAN UJIAN SARINGAN URIN 5-STRIP'],
    [`Tempoh: ${report.monthLabel}`, `Dijana pada: ${generatedTimestamp}`],
    [],
    urineHeader,
    ...urineRows,
  ]);
  wsUrine['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 13 },
    { wch: 16 },
    { wch: 15 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 24 },
    { wch: 24 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsUrine, 'Perincian Urin 5-Strip');

  XLSX.writeFile(
    wb,
    `Reten_Beban_Kerja_PPP_${report.year}_${String(report.month).padStart(2, '0')}.xlsx`,
  );
}

export function exportMoWorkloadExcel(
  report: MoWorkloadReport,
  facility: FacilitySettings,
): void {
  const wb = XLSX.utils.book_new();
  const generatedTimestamp = formatTimestampMY(report.generatedAt);

  // Sheet 1: Ringkasan Beban Kerja Pegawai Perubatan
  const summaryRows = [
    ['KEMENTERIAN KESIHATAN MALAYSIA'],
    ['RETEN BEBAN KERJA PEGAWAI PERUBATAN (MO) — RAWATAN SUSULAN BULANAN'],
    ['Fasiliti', `${facility.facilityName} (${facility.facilityCode})`],
    ['PKD / JKN', `${facility.pkdName || '—'} / ${facility.jknName || '—'}`],
    ['Tempoh Reten', report.monthLabel],
    ['Cap Masa Jana Fail', generatedTimestamp],
    [''],
    ['INDIKATOR BEBAN KERJA PEGAWAI PERUBATAN', 'NILAI'],
    ['Jumlah Sesi Rawatan Susulan Bulan Ini', report.counts.totalFollowUps],
    ['Bilangan Pesakit Unik Disusul', report.counts.uniquePatients],
    ['Susulan Fasa Induksi', report.counts.phaseBreakdown.Induksi],
    ['Susulan Fasa Pentitratan', report.counts.phaseBreakdown.Pentitratan],
    ['Susulan Fasa Pengekalan', report.counts.phaseBreakdown.Pengekalan],
    ['Purata Skor OTI', report.counts.avgOtiScore ?? '—'],
    ['Purata Skor WHOQOL', report.counts.avgWhoqolScore ?? '—'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 46 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Beban MO');

  // Sheet 2: Line Listing Pesakit Menerima Rawatan Susulan Bulanan
  const header = [
    'Bil',
    'Cap Masa Rekod (ISO)',
    'Cap Masa Rekod (MY)',
    'Tarikh Lawatan Susulan',
    'ID Methadone',
    'Nama Pesakit',
    'No. Kad Pengenalan',
    'Minggu Rawatan',
    'Fasa Semasa',
    'Fasa Cadangan',
    'Dos Semasa (mg)',
    'Skor OTI',
    'Skor WHOQOL',
    'Catatan Klinikal',
    'Susulan Klinik Seterusnya',
    'Ujian Urin Seterusnya',
    'Pegawai Perubatan Bertugas',
  ];
  const rows = report.items.map((item, idx) => [
    idx + 1,
    item.recordedAtTimestamp,
    formatTimestampMY(item.recordedAtTimestamp),
    item.visitDate,
    item.methadoneId,
    item.patientName,
    item.icNumber,
    item.treatmentWeek,
    item.currentPhase,
    item.suggestedPhase,
    item.currentDoseMg,
    item.otiScore ?? '—',
    item.whoqolScore ?? '—',
    item.clinicalNotes || '—',
    item.nextDoctorFollowUpDate,
    item.nextUrineDueDate,
    item.clinicianName,
  ]);

  const wsLine = XLSX.utils.aoa_to_sheet([
    ['LINE LISTING BEBAN KERJA PEGAWAI PERUBATAN — RAWATAN SUSULAN BULANAN'],
    [`Fasiliti: ${facility.facilityName} (${facility.facilityCode})`, `Tempoh: ${report.monthLabel}`, `Dijana pada: ${generatedTimestamp}`],
    [],
    header,
    ...rows,
  ]);
  wsLine['!cols'] = [
    { wch: 6 },
    { wch: 25 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 28 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
    { wch: 12 },
    { wch: 44 },
    { wch: 18 },
    { wch: 18 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsLine, 'Line Listing Susulan MO');

  XLSX.writeFile(
    wb,
    `Reten_Beban_Kerja_MO_${report.year}_${String(report.month).padStart(2, '0')}.xlsx`,
  );
}

export function exportDailyClinicReportExcel(
  report: DailyClinicReport,
  facility: FacilitySettings,
  operationNotes?: string,
  stockBalanceNote?: string,
): void {
  const wb = XLSX.utils.book_new();
  const generatedTs = formatTimestampMY(report.generatedAt);
  const recon = report.ledgerAndStock.reconciliation;
  const resolvedStockNote =
    stockBalanceNote?.trim() || report.ledgerAndStock.defaultStockStatusNote;

  // Sheet 1: Ringkasan Operasi & Kedatangan Harian
  const summaryRows = [
    ['KEMENTERIAN KESIHATAN MALAYSIA'],
    ['LAPORAN HARIAN OPERASI KLINIK METHADONE'],
    ['Fasiliti', `${facility.facilityName} (${facility.facilityCode})`],
    ['Tarikh Operasi', `${report.dateLabel} (${report.dateIso})`],
    ['Cap Masa Jana', generatedTs],
    [''],
    ['SEKSYEN A — RINGKASAN KEDATANGAN PESAKIT', 'NILAI'],
    ['Pesakit Aktif Keseluruhan', report.attendance.totalActivePatients],
    ['Jumlah Sepatutnya Hadir di Kaunter', report.attendance.expectedCount],
    ['Jumlah Hadir & Didispens', report.attendance.attendedCount],
    ['Jumlah Tidak Hadir', report.attendance.absentCount],
    ['Kadar Kehadiran Kaunter (%)', `${report.attendance.attendanceRatePct}%`],
    ['Dalam Liputan DBB Aktif (Bekalan Terdahulu)', report.attendance.coveredByPriorDbbCount],
    ['Pecahan Hadir — DOT Sahaja', report.attendance.byCategory.dot],
    ['Pecahan Hadir — DOT + DBB', report.attendance.byCategory.dotDbb],
    ['Pecahan Hadir — Split Dose', report.attendance.byCategory.splitDose],
    ['Pecahan Hadir — TCA / Bypass', report.attendance.byCategory.tcaOrBypass],
    [''],
    ['SEKSYEN B — LEJAR PSIKOTROPIK & STOK BEKALAN (ml)', 'NILAI'],
    ['Baki Pembukaan Hari (ml)', report.ledgerAndStock.openingBalanceMl],
    ['Stok Masuk (ml)', report.ledgerAndStock.stockInMl],
    ['Pengeluaran Pendispensan Harian (ml)', report.ledgerAndStock.dispensingOutMl],
    ['- DOT (ml)', report.ledgerAndStock.dotVolumeMl],
    ['- DBB (ml / Botol)', `${report.ledgerAndStock.dbbVolumeMl} ml (${report.ledgerAndStock.dbbBottlesIssued} btl)`],
    ['- Split Dose (ml)', report.ledgerAndStock.splitDoseVolumeMl],
    ['- TCA Agensi Lain (ml)', report.ledgerAndStock.tcaVolumeMl],
    ['Pelarasan Stok Kurang (ml)', report.ledgerAndStock.stockAdjustmentOutMl],
    ['Baki Akhir Sistem Tarikh Laporan (ml)', report.ledgerAndStock.closingSystemBalanceMl],
    ['Baki Stok Semasa Live Sistem (ml / mg)', `${report.ledgerAndStock.liveCurrentBalanceMl} ml (${report.ledgerAndStock.liveCurrentBalanceStrengthMg} mg)`],
    ['Catatan Baki Stok Semasa', resolvedStockNote],
    ['Semakan Fizikal (Check & Found)', recon ? `${recon.physicalBalanceMl} ml` : 'Belum Direkodkan'],
    ['Selisih / Kuantiti Kurang (ml)', recon ? recon.varianceMl : '—'],
    ['Alasan Kurang / Pelarasan Stok', recon?.varianceReason || '—'],
    ['Disahkan Oleh', recon?.verifiedBy || '—'],
    [''],
    ['SEKSYEN C & D — PROSEDUR, SARINGAN & INSIDEN', 'JUMLAH'],
    ['Pendaftaran Pesakit Baru', report.proceduresAndScreening.newRegistrations.length],
    ['Ujian Urin 5-Strip (Lamp. 11)', report.proceduresAndScreening.urineTests.length],
    ['Saringan Makmal / Serologi / TB', report.proceduresAndScreening.labScreenings.length],
    ['Rekod EKG', report.proceduresAndScreening.ekgRecords.length],
    ['Susulan Klinikal Pegawai Perubatan', report.proceduresAndScreening.clinicalAssessments.length],
    ['Override Doktor', report.proceduresAndScreening.doctorOverrides.length],
    ['Kelulusan Bypass DBB Farmasi', report.proceduresAndScreening.dbbBypassApprovals.length],
    ['Dokumen Rasmi Dikeluarkan', report.proceduresAndScreening.officialDocuments.length],
    ['Notifikasi Insiden (Lamp. 26)', report.incidentsAndAudit.incidentReports.length],
    ['Aktiviti Audit Sistem Direkod', report.incidentsAndAudit.auditLogsCount],
    ['Catatan Operasi Klinik', operationNotes?.trim() || '—'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 46 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Harian');

  // Sheet 2: Kedatangan (Hadir, Tidak Hadir & DBB Aktif)
  const attendanceHeader = [
    'Status Kehadiran',
    'ID Methadone',
    'Nama Pesakit',
    'No. K/P',
    'Fasa',
    'Dos (mg)',
    'No. Telefon',
    'Hari Tertinggal',
    'Butiran / Regimen',
    'Sirap (ml)',
    'Botol',
  ];
  const allAttendanceRows = [
    ...report.attendance.attendedList,
    ...report.attendance.absentList,
    ...report.attendance.coveredByPriorDbbList,
  ].map((item) => [
    item.attendanceStatus,
    item.methadoneId,
    item.fullName,
    item.icNumber,
    item.phase,
    item.doseMg,
    item.phone,
    item.missedDays,
    item.dispensingSummary,
    item.volumeMl,
    item.bottleCount,
  ]);
  const wsAtt = XLSX.utils.aoa_to_sheet([
    [`REKOD KEDATANGAN HARIAN — ${report.dateLabel}`],
    [],
    attendanceHeader,
    ...allAttendanceRows,
  ]);
  wsAtt['!cols'] = [
    { wch: 18 },
    { wch: 16 },
    { wch: 28 },
    { wch: 16 },
    { wch: 14 },
    { wch: 10 },
    { wch: 15 },
    { wch: 14 },
    { wch: 38 },
    { wch: 12 },
    { wch: 8 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAtt, 'Kedatangan Pesakit');

  // Sheet 3: Lejar & Pelarasan Stok Harian
  const ledgerHeader = [
    'Masa',
    'Jenis',
    'No. Rujukan',
    'Pesakit / Kelompok / Pelarasan',
    'Masuk (ml)',
    'Keluar (ml)',
    'Baki Selepas (ml)',
    'Alasan Pelarasan / Catatan',
    'Direkod Oleh',
  ];
  const ledgerRows = report.ledgerAndStock.ledgerEntries.map((e) => [
    e.entryTime,
    e.entryType,
    e.referenceNo,
    e.patientName || e.batchNo || (e.isStockAdjustment ? 'Pelarasan Stok' : '—'),
    e.entryType === 'MASUK' ? e.volumeMl : 0,
    e.entryType === 'KELUAR' ? e.volumeMl : 0,
    e.balanceAfterMl,
    e.adjustmentReason || e.notes || '—',
    e.recordedBy,
  ]);
  const wsLedger = XLSX.utils.aoa_to_sheet([
    [`LEJAR PSIKOTROPIK & PELARASAN STOK — ${report.dateLabel}`],
    [],
    ledgerHeader,
    ...ledgerRows,
  ]);
  wsLedger['!cols'] = [
    { wch: 10 },
    { wch: 10 },
    { wch: 24 },
    { wch: 28 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 44 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsLedger, 'Lejar & Stok Harian');

  XLSX.writeFile(wb, `Laporan_Harian_Operasi_${report.dateIso}.xlsx`);
}

export function exportPharmacistWorkloadExcel(
  report: PharmacistWorkloadReport,
  facility: FacilitySettings,
): void {
  const wb = XLSX.utils.book_new();
  const generatedTs = formatTimestampMY(report.generatedAt);
  const d = report.dailyUsage;

  // Sheet 1: Reten Line Listing Beban Tugas Pegawai Farmasi (Heading Lengkap + 8 Kolum Teras)
  const dispensingHeader = [
    'Bil',
    'No File',
    'TimeStamping Dispensing',
    'Nama',
    'Alamat',
    'No Siri Perscription',
    'Dose MG / ML (5mg/ml)',
    'Dos (mg)',
    'Isipadu (ml · 5mg/ml)',
    'Regimen / Jenis & Botol',
    'Disahkan Oleh',
    'Dispen Oleh',
    'Cap Masa ISO',
    'Catatan',
  ];

  const dispensingRows = report.dispensingLineListing.map((row, idx) => [
    idx + 1,
    row.fileNo,
    row.dispensedTimestampLabel,
    row.patientName,
    row.address,
    row.prescriptionSerialNo,
    row.doseMgMlLabel,
    row.totalDoseMg,
    Number(row.volumeMl.toFixed(2)),
    row.regimenLabel,
    row.verifiedBy,
    row.dispensedBy,
    row.dispensedAt,
    row.notes || '—',
  ]);

  const wsDispensingLine = XLSX.utils.aoa_to_sheet([
    ['KEMENTERIAN KESIHATAN MALAYSIA'],
    ['RETEN LINE LISTING BEBAN TUGAS PEGAWAI FARMASI — PENDISPENSAN METHADONE'],
    [`Nama & Kod Fasiliti: ${facility.facilityName} (${facility.facilityCode})`],
    [`PKD / JKN: ${facility.pkdName || '—'} / ${facility.jknName || '—'}`],
    [
      `Tempoh Reten: ${report.monthLabel}`,
      `Kekuatan Sediaan: ${report.dispensingLineListing[0]?.strengthMgPerMl ?? 5} mg/ml`,
      `Jumlah Pendispensan: ${report.counts.dispensingEvents} sesi (${report.counts.uniquePatientsDispensed} pesakit unik)`,
      `Dijana pada: ${generatedTs}`,
    ],
    [],
    dispensingHeader,
    ...dispensingRows,
  ]);
  wsDispensingLine['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 22 },
    { wch: 28 },
    { wch: 38 },
    { wch: 20 },
    { wch: 32 },
    { wch: 12 },
    { wch: 18 },
    { wch: 22 },
    { wch: 28 },
    { wch: 26 },
    { wch: 25 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDispensingLine, 'Line Listing Farmasi');

  // Sheet 2: Ringkasan Beban Kerja Pegawai Farmasi & Penggunaan Harian
  const summaryRows = [
    ['KEMENTERIAN KESIHATAN MALAYSIA'],
    ['LAPORAN PENGGUNAAN HARIAN & BEBAN KERJA PEGAWAI FARMASI'],
    ['Fasiliti', `${facility.facilityName} (${facility.facilityCode})`],
    ['PKD / JKN', `${facility.pkdName || '—'} / ${facility.jknName || '—'}`],
    ['Tempoh Bulanan', report.monthLabel],
    ['Tarikh Penggunaan Harian', report.targetDateIso],
    ['Cap Masa Jana', generatedTs],
    [''],
    ['RINGKASAN BEBAN KERJA PEGAWAI FARMASI (BULANAN)', 'NILAI'],
    ['Jumlah Sesi Pendispensan (DOT + DBB + Split + TCA)', report.counts.dispensingEvents],
    ['Bilangan Pesakit Unik Didispens', report.counts.uniquePatientsDispensed],
    ['- Sesi DOT Kaunter', report.counts.dotCount],
    ['- Sesi DBB (Bawa Balik)', `${report.counts.dbbCount} sesi (${report.counts.dbbBottlesIssued} botol)`],
    ['Jumlah Sirap Didispens Bulan Ini', `${report.counts.totalDispensedMl} ml (${report.counts.totalDispensedMg} mg)`],
    ['Kelulusan Bypass DBB Farmasi', report.counts.bypassApprovals],
    ['Borang Inden Stok Dihasilkan', report.counts.indentCount],
    ['Penerimaan Stok Masuk (Merah)', `${report.counts.stockInCount} rekod (+${report.counts.stockInMl} ml)`],
    ['Semakan Fizikal & Pelarasan Stok', report.counts.checkFoundAndAdjustments],
    ['Jumlah Keseluruhan Transaksi Farmasi & Lejar', report.counts.totalTransactions],
    [''],
    [`RINGKASAN PENGGUNAAN HARIAN (${d.dateIso})`, 'NILAI'],
    ['Baki Pembukaan Hari (ml)', d.openingBalanceMl],
    ['Stok Masuk Hari Ini (ml)', d.stockInMl],
    ['Pengeluaran DOT (ml)', `${d.dotVolumeMl} ml (${d.dotCount} sesi)`],
    ['Pengeluaran DBB (ml / Botol)', `${d.dbbVolumeMl} ml (${d.dbbBottles} botol)`],
    ['Pengeluaran Split Dose (ml)', `${d.splitVolumeMl} ml (${d.splitCount} sesi)`],
    ['Pengeluaran TCA Agensi Lain (ml)', `${d.tcaVolumeMl} ml (${d.tcaBottles} botol)`],
    ['Pelarasan Stok Kurang (ml)', d.adjustmentOutMl],
    ['Baki Akhir Tarikh Dipilih (ml)', d.closingBalanceMl],
    ['Baki Stok Semasa Live Sistem (ml / mg)', `${d.liveBalanceMl} ml (${d.liveBalanceMg} mg)`],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 48 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Beban Kerja PF');

  // Sheet 3: Transaksi Lejar Psikotropik & Inden
  const lineHeader = [
    'Bil',
    'Cap Masa Rekod (MY)',
    'Tarikh',
    'Masa',
    'Kategori Tugas Farmasi',
    'No. Rujukan',
    'Pesakit / Sasaran',
    'Dos (mg)',
    'Botol',
    'Isipadu (ml)',
    'Baki Selepas (ml)',
    'Butiran Transaksi',
    'Pegawai Farmasi / Staf',
  ];
  const lineRows = report.items.map((item, idx) => [
    idx + 1,
    formatTimestampMY(item.recordedAtTimestamp),
    item.recordDate,
    item.recordTime,
    item.category,
    item.referenceNo,
    item.patientOrTarget,
    item.doseMg ?? '—',
    item.bottlesCount ?? '—',
    item.volumeMl,
    item.balanceAfterMl ?? '—',
    item.details,
    item.performedBy,
  ]);

  const wsLines = XLSX.utils.aoa_to_sheet([
    ['LOG TRANSAKSI LEJAR PSIKOTROPIK, INDEN & SEMAKAN FIZIKAL'],
    [`Fasiliti: ${facility.facilityName}`, `Tempoh: ${report.monthLabel}`, `Dijana pada: ${generatedTs}`],
    [],
    lineHeader,
    ...lineRows,
  ]);
  wsLines['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 12 },
    { wch: 8 },
    { wch: 24 },
    { wch: 22 },
    { wch: 34 },
    { wch: 10 },
    { wch: 8 },
    { wch: 12 },
    { wch: 16 },
    { wch: 44 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsLines, 'Log Lejar & Inden PF');

  XLSX.writeFile(
    wb,
    `Reten_LineListing_Farmasi_${report.year}_${String(report.month).padStart(2, '0')}.xlsx`,
  );
}


