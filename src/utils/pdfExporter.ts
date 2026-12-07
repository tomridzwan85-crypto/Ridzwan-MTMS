import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AuthSession,
  BatchMonthlyRetenItem,
  BatchRetenIncludeOptions,
  DailyPsychotropicAuditReport,
  DailyReconciliation,
  FacilitySettings,
  PsychotropicBatchLot,
  PsychotropicLedgerEntry,
} from '../types';
import {
  formatMalayDate,
  formatShortDate,
  formatTimestampMY,
  getTodayIsoDate,
} from './dateFormatters';

interface JsPdfWithAutoTable extends jsPDF {
  lastAutoTable?: { finalY: number };
}

function getLastTableY(doc: JsPdfWithAutoTable, fallbackY: number): number {
  return doc.lastAutoTable?.finalY ?? fallbackY;
}

/**
 * Menjana dokumen PDF rasmi KKM (A4) untuk Log Penggunaan Harian,
 * Ringkasan Lejar Bahan Psikotropik (Lampiran 22 · Akta Racun 1952),
 * dan Jejak Audit Pegawai Farmasi.
 */
export function exportDailyPsychotropicAuditPdf(
  report: DailyPsychotropicAuditReport,
  facility: FacilitySettings,
  session: AuthSession | null,
  customStockNote?: string,
): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const docRef = `${facility.facilityCode || 'KKM'}/AUDIT-L22/${report.dateIso.replace(/-/g, '')}`;
  const generatedStamp = formatTimestampMY(report.generatedAt);
  const s = report.summary;
  const recon = report.reconciliation;

  // --- KEPALA SURAT RASMI KKM ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'KEMENTERIAN KESIHATAN MALAYSIA · PROGRAM RAWATAN TERAPI GANTIAN METHADONE',
    marginX,
    13,
  );

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${facility.facilityName.toUpperCase()} (${facility.facilityCode || 'KKM'})`,
    marginX,
    18.5,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const addressLine = doc.splitTextToSize(
    `${facility.address || '—'} · Tel: ${facility.phone || '—'}`,
    contentWidth - 56,
  );
  doc.text(addressLine, marginX, 23);
  doc.text(
    `PKD: ${facility.pkdName || '—'} · JKN: ${facility.jknName || '—'}`,
    marginX,
    27.5,
  );

  // Kotak Rujukan & Klasifikasi Kanan
  const boxX = pageWidth - marginX - 54;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(boxX, 10.5, 54, 19, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text('LAMPIRAN 22 · AKTA RACUN 1952', boxX + 2.5, 14.5);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(`Ruj: ${docRef}`, boxX + 2.5, 18.5);
  doc.text(`Tarikh: ${formatShortDate(report.dateIso)}`, boxX + 2.5, 22);
  doc.text(`Dijana: ${generatedStamp}`, boxX + 2.5, 25.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(185, 28, 28);
  doc.text('SULIT · JEJAK AUDIT FARMASI', boxX + 2.5, 28.5);

  // Garis pemisah header & jalur tajuk
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(marginX, 32, pageWidth - marginX, 32);

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, 34, contentWidth, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `LOG PENGGUNAAN HARIAN & RINGKASAN LEJAR PSIKOTROPIK — ${report.dateLabel.toUpperCase()}`,
    marginX + 3,
    39.8,
  );

  // --- SEKSYEN 1: RINGKASAN LEJAR & PENGGUNAAN HARIAN ---
  let cursorY = 48;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 118, 110);
  doc.text(
    'SEKSYEN 1 — RINGKASAN LEJAR PSIKOTROPIK (SIRAP METHADONE HCl 5mg/ml) & SEMAKAN FIZIKAL',
    marginX,
    cursorY,
  );

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 7.8,
      cellPadding: 2.2,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 74, fontStyle: 'bold' },
      1: { cellWidth: 42, halign: 'right' },
      2: { cellWidth: 'auto' },
    },
    head: [['Parameter Lejar & Stok Harian', 'Kuantiti / Nilai', 'Catatan Kawalan Farmasi']],
    body: [
      [
        'Baki Pembukaan Hari',
        `${s.openingBalanceMl.toFixed(2)} ml`,
        'Baki bawa ke hadapan sebelum tarikh laporan',
      ],
      [
        'Stok Masuk Hari Ini (Dakwat Merah)',
        `+${s.stockInMl.toFixed(2)} ml`,
        'Penerimaan stok daripada stor / pembekal',
      ],
      [
        'Pengeluaran DOT Kaunter',
        `-${s.dotVolumeMl.toFixed(2)} ml`,
        `${s.dotCount} sesi pendispensan kaunter harian`,
      ],
      [
        'Pengeluaran Dos Bawa Balik (DBB)',
        `-${s.dbbVolumeMl.toFixed(2)} ml`,
        `${s.dbbCount} sesi · ${s.dbbBottles} botol dibekalkan`,
      ],
      [
        'Pengeluaran Split Dose & TCA Agensi Lain',
        `-${(s.splitVolumeMl + s.tcaVolumeMl).toFixed(2)} ml`,
        `Split: ${s.splitCount} sesi · TCA: ${s.tcaCount} sesi (${s.tcaBottles} btl)`,
      ],
      [
        'Pelarasan Stok Kurang (Stock Adjustment)',
        `-${s.adjustmentOutMl.toFixed(2)} ml`,
        'Tumpahan / residu / selisih yang diluluskan',
      ],
      [
        'Jumlah Keluar Keseluruhan',
        `-${s.totalOutMl.toFixed(2)} ml`,
        `Kekuatan aktif didispens: ${s.dispensingOutMg.toLocaleString()} mg`,
      ],
      [
        'Baki Akhir Sistem Tarikh Laporan',
        `${s.closingBalanceMl.toFixed(2)} ml`,
        'Baki penutup lejar bagi tarikh berkenaan',
      ],
      [
        'Baki Stok Semasa Live Sistem',
        `${s.liveBalanceMl.toFixed(2)} ml`,
        `${s.liveBalanceMg.toLocaleString()} mg Methadone HCl (${s.liveBalanceMl < 500 ? 'AMARAN STOK RENDAH' : 'Stok Mencukupi'})`,
      ],
      [
        'Semakan Fizikal (Check & Found)',
        recon ? `${recon.physicalBalanceMl.toFixed(2)} ml` : 'Belum Direkod',
        recon
          ? `Selisih: ${recon.varianceMl > 0 ? `+${recon.varianceMl.toFixed(2)}` : recon.varianceMl.toFixed(2)} ml · ${recon.varianceReason || 'Seimbang'} (Oleh: ${recon.verifiedBy})`
          : 'Tutup kaunter harian belum disahkan bagi tarikh ini',
      ],
    ],
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 1) {
        data.cell.styles.textColor = [185, 28, 28];
      }
      if (data.section === 'body' && data.row.index === 8) {
        data.cell.styles.fillColor = [240, 253, 250];
        data.cell.styles.textColor = [15, 118, 110];
      }
    },
  });

  cursorY = getLastTableY(doc, cursorY + 60) + 4;

  // Catatan Baki Stok Semasa box
  const resolvedStockNote = customStockNote?.trim() || report.stockStatusNote;
  const noteLines = doc.splitTextToSize(resolvedStockNote, contentWidth - 6);
  const noteBoxHeight = Math.max(12, noteLines.length * 4 + 7);
  if (cursorY + noteBoxHeight > pageHeight - 25) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setDrawColor(15, 118, 110);
  doc.setFillColor(240, 253, 250);
  doc.roundedRect(marginX, cursorY, contentWidth, noteBoxHeight, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text('Catatan Baki Stok Semasa & Status Penggunaan:', marginX + 3, cursorY + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(noteLines, marginX + 3, cursorY + 8.5);
  cursorY += noteBoxHeight + 6;

  // --- SEKSYEN 2: LOG TRANSAKSI LEJAR PSIKOTROPIK HARIAN (LAMPIRAN 22) ---
  if (cursorY > pageHeight - 40) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 118, 110);
  doc.text(
    `SEKSYEN 2 — LOG TRANSAKSI LEJAR PSIKOTROPIK HARIAN (${report.ledgerEntries.length} REKOD)`,
    marginX,
    cursorY,
  );

  const ledgerBody =
    report.ledgerEntries.length === 0
      ? [['—', '—', 'Tiada transaksi lejar direkodkan pada tarikh ini.', '—', '—', '—', '—', '—']]
      : report.ledgerEntries.map((e, idx) => {
          const isMasuk = e.entryType === 'MASUK';
          const isReversal = e.entryType === 'PELARASAN_BATAL';
          const isInflow = isMasuk || isReversal;
          const detailParts = [
            `Ruj: ${e.referenceNo}`,
            isMasuk
              ? `Kelompok: ${e.batchNo || '—'} (Luput ${formatShortDate(e.expiryDate)})`
              : e.isStockAdjustment
                ? `Pelarasan Stok (${e.adjustmentReason || '—'})`
                : `${e.patientName || '—'} (${e.methadoneId || '—'})`,
            e.notes || '',
            e.amendmentNote
              ? `[PINDAAN ${formatTimestampMY(e.amendmentNote.amendedAt)} oleh ${e.amendmentNote.amendedBy}: ${e.amendmentNote.note}]`
              : '',
          ]
            .filter(Boolean)
            .join(' · ');

          return [
            String(idx + 1),
            e.entryTime || '—',
            isReversal
              ? 'BATAL'
              : e.isStockAdjustment
                ? 'PELARASAN'
                : e.entryType,
            detailParts,
            `${e.strengthMg.toFixed(0)}`,
            isInflow ? `+${e.volumeMl.toFixed(2)}` : '—',
            !isInflow ? `-${e.volumeMl.toFixed(2)}` : '—',
            e.balanceAfterMl.toFixed(2),
            e.recordedBy,
          ];
        });

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 7.2,
      cellPadding: 2,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 11, halign: 'center' },
      2: { cellWidth: 17, fontStyle: 'bold' },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 12, halign: 'right' },
      5: { cellWidth: 15, halign: 'right' },
      6: { cellWidth: 15, halign: 'right' },
      7: { cellWidth: 17, halign: 'right', fontStyle: 'bold' },
      8: { cellWidth: 26 },
    },
    head: [
      [
        'Bil',
        'Masa',
        'Jenis',
        'Rujukan, Butiran Pesakit / Kelompok & Pindaan',
        'Dos (mg)',
        'Masuk (ml)',
        'Keluar (ml)',
        'Baki (ml)',
        'Pegawai',
      ],
    ],
    body: ledgerBody,
    didParseCell: (data) => {
      if (data.section === 'body' && report.ledgerEntries[data.row.index]) {
        const entry = report.ledgerEntries[data.row.index];
        if (entry.entryType === 'MASUK') {
          data.cell.styles.textColor = [185, 28, 28]; // Dakwat Merah Akta Racun 1952
        } else if (entry.entryType === 'PELARASAN_BATAL') {
          data.cell.styles.fillColor = [240, 253, 250];
          data.cell.styles.textColor = [15, 118, 110];
        } else if (entry.isStockAdjustment) {
          data.cell.styles.fillColor = [255, 251, 235];
          data.cell.styles.textColor = [146, 64, 14];
        }
      }
    },
  });

  cursorY = getLastTableY(doc, cursorY + 35) + 6;

  // --- SEKSYEN 3: JEJAK AUDIT PEGAWAI FARMASI & KAWALAN PSIKOTROPIK ---
  if (cursorY > pageHeight - 40) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 118, 110);
  doc.text(
    `SEKSYEN 3 — JEJAK AUDIT PEGAWAI FARMASI & KAWALAN PSIKOTROPIK (${report.auditTrailEntries.length} REKOD)`,
    marginX,
    cursorY,
  );

  const auditBody =
    report.auditTrailEntries.length === 0
      ? [['—', '—', '—', '—', 'Tiada log audit modul Lejar/DOT/DBB pada tarikh ini.']]
      : report.auditTrailEntries.map((log, idx) => [
          String(idx + 1),
          formatTimestampMY(log.timestamp),
          `${log.userName} (${log.role})`,
          `${log.module} · ${log.action}`,
          log.details,
        ]);

  autoTable(doc, {
    startY: cursorY + 2,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 7,
      cellPadding: 1.9,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 27 },
      2: { cellWidth: 34 },
      3: { cellWidth: 36, fontStyle: 'bold' },
      4: { cellWidth: 'auto' },
    },
    head: [['Bil', 'Cap Masa', 'Pengguna & Peranan', 'Modul & Tindakan', 'Butiran Jejak Audit']],
    body: auditBody,
  });

  cursorY = getLastTableY(doc, cursorY + 35) + 10;

  // --- SEKSYEN 4: BLOK TANDATANGAN PENGESAHAN KKM ---
  if (cursorY + 30 > pageHeight - 16) {
    doc.addPage();
    cursorY = 22;
  }

  const colW = (contentWidth - 14) / 2;
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(marginX, cursorY, marginX + colW, cursorY);
  doc.line(marginX + colW + 14, cursorY, pageWidth - marginX, cursorY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('Disediakan & Disahkan Oleh (Pegawai Farmasi):', marginX, cursorY + 4.5);
  doc.text(
    'Disemak Oleh (Pegawai Farmasi Y/M / Ketua Klinik):',
    marginX + colW + 14,
    cursorY + 4.5,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Nama: ${session?.fullName || '..............................................'}`,
    marginX,
    cursorY + 9,
  );
  doc.text(
    `Jawatan: ${session?.role || 'Pegawai Farmasi'}`,
    marginX,
    cursorY + 13,
  );
  doc.text(`Tarikh: ${formatShortDate(report.dateIso)}`, marginX, cursorY + 17);

  doc.text(
    'Nama & No. Pendaftaran (LFM / MMC): ..................................',
    marginX + colW + 14,
    cursorY + 9,
  );
  doc.text('Cop Rasmi Klinik:', marginX + colW + 14, cursorY + 13);
  doc.text('Tarikh:', marginX + colW + 14, cursorY + 17);

  // Nombor halaman & nota kaki terkawal pada setiap muka surat
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `MTMS KKM · Dokumen Terkawal Audit Psikotropik (${docRef})`,
      marginX,
      pageHeight - 7,
    );
    doc.text(
      `Muka Surat ${p} / ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 7,
      { align: 'right' },
    );
  }

  const filename = `Laporan_Audit_Lejar_Psikotropik_${report.dateIso}.pdf`;
  doc.save(filename);
  return filename;
}

function drawKkmLetterhead(
  doc: JsPdfWithAutoTable,
  facility: FacilitySettings,
  options: {
    documentCode: string;
    referenceNo: string;
    title: string;
    generatedStamp: string;
  },
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'KEMENTERIAN KESIHATAN MALAYSIA · PROGRAM RAWATAN TERAPI GANTIAN METHADONE',
    marginX,
    13,
  );

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${facility.facilityName.toUpperCase()} (${facility.facilityCode || 'KKM'})`,
    marginX,
    18.5,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const addressLine = doc.splitTextToSize(
    `${facility.address || '—'} · Tel: ${facility.phone || '—'}`,
    contentWidth - 58,
  );
  doc.text(addressLine, marginX, 23);
  doc.text(
    `PKD: ${facility.pkdName || '—'} · JKN: ${facility.jknName || '—'}`,
    marginX,
    27.5,
  );

  const boxX = pageWidth - marginX - 56;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(boxX, 10.5, 56, 19, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text(options.documentCode, boxX + 2.5, 14.5);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(`Ruj: ${options.referenceNo}`, boxX + 2.5, 18.5);
  doc.text(`Tarikh: ${formatShortDate(getTodayIsoDate())}`, boxX + 2.5, 22);
  doc.text(`Dijana: ${options.generatedStamp}`, boxX + 2.5, 25.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(185, 28, 28);
  doc.text('SULIT · REKOD KLINIKAL KKM', boxX + 2.5, 28.5);

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(marginX, 32, pageWidth - marginX, 32);

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, 34, contentWidth, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(options.title, marginX + 3, 39.8);

  return 48;
}

/**
 * Menjana satu dokumen PDF bersepadu (A4) untuk cetakan kelompok (batch)
 * beberapa bulan Reten Bulanan Program Rawatan Methadone (Lampiran 24A & 24B),
 * berserta jadual perbandingan antara bulan dan lampiran beban kerja jika dipilih.
 */
export function exportBatchMonthlyRetenPdf(
  items: BatchMonthlyRetenItem[],
  facility: FacilitySettings,
  session: AuthSession | null,
  includeOptions: BatchRetenIncludeOptions,
): string {
  if (items.length === 0) {
    throw new Error('Sila pilih sekurang-kurangnya satu bulan untuk dijana.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const generatedStamp = formatTimestampMY(new Date().toISOString());

  const firstKey = items[0].key;
  const lastKey = items[items.length - 1].key;
  const rangeLabel =
    items.length === 1
      ? items[0].monthlyReport.monthLabel
      : `${items[0].monthlyReport.monthLabel} — ${items[items.length - 1].monthlyReport.monthLabel}`;
  const batchRef = `${facility.facilityCode || 'KKM'}/RETEN-KELOMPOK/${firstKey.replace('-', '')}-${lastKey.replace('-', '')}`;

  let hasWrittenFirstPage = false;

  // --- MUKA SURAT 1 (PILIHAN): RINGKASAN PERBANDINGAN KELOMPOK ---
  if (includeOptions.includeComparisonSummary) {
    let cursorY = drawKkmLetterhead(doc, facility, {
      documentCode: 'LAMPIRAN 24A & 24B (KELOMPOK)',
      referenceNo: batchRef,
      title: `RINGKASAN KELOMPOK RETEN BULANAN (${items.length} BULAN) — ${rangeLabel.toUpperCase()}`,
      generatedStamp,
    });
    hasWrittenFirstPage = true;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 118, 110);
    doc.text(
      'RINGKASAN EKSEKUTIF PERBANDINGAN ANTARA BULAN (PENJELASAN TREND KLINIKAL & STOK)',
      marginX,
      cursorY,
    );

    const summaryRows = items.map((item, idx) => {
      const a = item.monthlyReport.lampiran24A;
      const b = item.monthlyReport.lampiran24B;
      const totalUrinePos =
        b.urinePositiveByStrip.heroin +
        b.urinePositiveByStrip.thc +
        b.urinePositiveByStrip.benzo +
        b.urinePositiveByStrip.meth +
        b.urinePositiveByStrip.amp;

      return [
        String(idx + 1),
        item.monthlyReport.monthLabel,
        String(a.activePatients),
        String(a.newRegistrations),
        String(a.dotSessionsCount),
        String(a.dbbSessionsCount),
        `${b.urineTotalTests} (${totalUrinePos} +ve)`,
        `${b.ledgerSummary.totalOutMl.toFixed(1)}`,
        `${b.ledgerSummary.closingBalanceMl.toFixed(1)}`,
      ];
    });

    const totalNew = items.reduce(
      (sum, it) => sum + it.monthlyReport.lampiran24A.newRegistrations,
      0,
    );
    const totalDot = items.reduce(
      (sum, it) => sum + it.monthlyReport.lampiran24A.dotSessionsCount,
      0,
    );
    const totalDbb = items.reduce(
      (sum, it) => sum + it.monthlyReport.lampiran24A.dbbSessionsCount,
      0,
    );
    const totalUrine = items.reduce(
      (sum, it) => sum + it.monthlyReport.lampiran24B.urineTotalTests,
      0,
    );
    const totalOutMl = items.reduce(
      (sum, it) => sum + it.monthlyReport.lampiran24B.ledgerSummary.totalOutMl,
      0,
    );

    summaryRows.push([
      '',
      `JUMLAH (${items.length} BULAN)`,
      '—',
      String(totalNew),
      String(totalDot),
      String(totalDbb),
      `${totalUrine} ujian`,
      `${totalOutMl.toFixed(1)}`,
      `${items[items.length - 1].monthlyReport.lampiran24B.ledgerSummary.closingBalanceMl.toFixed(1)}`,
    ]);

    autoTable(doc, {
      startY: cursorY + 2.5,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 32, fontStyle: 'bold' },
        2: { cellWidth: 16, halign: 'right' },
        3: { cellWidth: 16, halign: 'right' },
        4: { cellWidth: 18, halign: 'right' },
        5: { cellWidth: 18, halign: 'right' },
        6: { cellWidth: 26, halign: 'right' },
        7: { cellWidth: 24, halign: 'right' },
        8: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' },
      },
      head: [
        [
          'Bil',
          'Bulan Laporan',
          'Aktif',
          'Baharu',
          'Sesi DOT',
          'Sesi DBB',
          'Ujian Urin',
          'Keluar (ml)',
          'Baki Akhir (ml)',
        ],
      ],
      body: summaryRows,
      didParseCell: (data) => {
        if (
          data.section === 'body' &&
          data.row.index === summaryRows.length - 1
        ) {
          data.cell.styles.fillColor = [240, 253, 250];
          data.cell.styles.textColor = [15, 118, 110];
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    cursorY = getLastTableY(doc, cursorY + 60) + 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Senarai bulan terkandung: ${items.map((it) => it.monthlyReport.monthLabel).join(', ')}.`,
      marginX,
      cursorY,
      { maxWidth: contentWidth },
    );
    cursorY += 12;

    if (cursorY + 26 > pageHeight - 18) {
      doc.addPage();
      cursorY = 22;
    }
    const colW = (contentWidth - 14) / 2;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.35);
    doc.line(marginX, cursorY, marginX + colW, cursorY);
    doc.line(marginX + colW + 14, cursorY, pageWidth - marginX, cursorY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Disediakan Oleh:', marginX, cursorY + 4.5);
    doc.text('Disahkan Oleh (Ketua Klinik / FMS):', marginX + colW + 14, cursorY + 4.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Nama & Jawatan: ${session?.fullName || '................................'}`,
      marginX,
      cursorY + 9,
    );
    doc.text(`Tarikh: ${formatMalayDate(getTodayIsoDate())}`, marginX, cursorY + 13);
    doc.text('Cop Rasmi & Tarikh:', marginX + colW + 14, cursorY + 9);
  }

  // --- HALAMAN BERASINGAN BAGI SETIAP BULAN RETEN ---
  for (const item of items) {
    if (hasWrittenFirstPage) {
      doc.addPage();
    }
    hasWrittenFirstPage = true;

    const r = item.monthlyReport;
    const monthRef = `${facility.facilityCode || 'KKM'}/RETEN/${item.year}${String(item.month).padStart(2, '0')}`;
    let cursorY = drawKkmLetterhead(doc, facility, {
      documentCode: 'LAMPIRAN 24A & 24B',
      referenceNo: monthRef,
      title: `RETEN BULANAN PROGRAM RAWATAN METHADONE — ${r.monthLabel.toUpperCase()}`,
      generatedStamp,
    });

    if (includeOptions.includeLampiran24AB) {
      // Lampiran 24A
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 118, 110);
      doc.text(
        'LAMPIRAN 24A — PENDAFTARAN, DEMOGRAFI & KEHADIRAN KLINIKAL',
        marginX,
        cursorY,
      );

      autoTable(doc, {
        startY: cursorY + 2,
        margin: { left: marginX, right: marginX },
        theme: 'grid',
        styles: {
          fontSize: 7.8,
          cellPadding: 2,
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          textColor: [15, 23, 42],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [51, 65, 85],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 120, fontStyle: 'bold' },
          1: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' },
        },
        head: [['Indikator Reten Lampiran 24A', 'Nilai / Bilangan']],
        body: [
          ['Pendaftaran Kumulatif', String(r.lampiran24A.cumulativeRegistered)],
          ['Pesakit Aktif Semasa', String(r.lampiran24A.activePatients)],
          ['Pendaftaran Baru Bulan Ini', String(r.lampiran24A.newRegistrations)],
          [
            'Tamat / Digantung / Berpindah / Meninggal',
            String(r.lampiran24A.exitedOrSuspendedOrTransferred),
          ],
          ['Fasa Induksi (Aktif)', String(r.lampiran24A.phaseCounts.Induksi)],
          [
            'Fasa Pentitratan (Aktif)',
            String(r.lampiran24A.phaseCounts.Pentitratan),
          ],
          [
            'Fasa Pengekalan (Aktif)',
            String(r.lampiran24A.phaseCounts.Pengekalan),
          ],
          [
            'Pesakit Dos > 100 mg (Wajib EKG)',
            String(r.lampiran24A.highDoseOver100MgCount),
          ],
          ['Jumlah Sesi DOT Bulan Ini', String(r.lampiran24A.dotSessionsCount)],
          ['Jumlah Sesi DBB Bulan Ini', String(r.lampiran24A.dbbSessionsCount)],
        ],
      });

      cursorY = getLastTableY(doc, cursorY + 55) + 6;
      if (cursorY > pageHeight - 60) {
        doc.addPage();
        cursorY = 18;
      }

      // Lampiran 24B
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 118, 110);
      doc.text(
        'LAMPIRAN 24B — SARINGAN URIN, PENYAKIT BERJANGKIT & STOK FARMASI',
        marginX,
        cursorY,
      );

      autoTable(doc, {
        startY: cursorY + 2,
        margin: { left: marginX, right: marginX },
        theme: 'grid',
        styles: {
          fontSize: 7.8,
          cellPadding: 2,
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          textColor: [15, 23, 42],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [51, 65, 85],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 120, fontStyle: 'bold' },
          1: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' },
        },
        head: [['Indikator Reten Lampiran 24B', 'Nilai / Bilangan']],
        body: [
          [
            'Jumlah Ujian Urin 5-Strip Bulan Ini',
            String(r.lampiran24B.urineTotalTests),
          ],
          [
            'Positif (Heroin / THC / Benzo / Meth / Amp)',
            `${r.lampiran24B.urinePositiveByStrip.heroin} / ${r.lampiran24B.urinePositiveByStrip.thc} / ${r.lampiran24B.urinePositiveByStrip.benzo} / ${r.lampiran24B.urinePositiveByStrip.meth} / ${r.lampiran24B.urinePositiveByStrip.amp}`,
          ],
          [
            'HIV (Disaring / Positif)',
            `${r.lampiran24B.infectiousCounts.hivScreened} / ${r.lampiran24B.infectiousCounts.hivPositive}`,
          ],
          [
            'Hepatitis B (Disaring / Positif)',
            `${r.lampiran24B.infectiousCounts.hepBScreened} / ${r.lampiran24B.infectiousCounts.hepBPositive}`,
          ],
          [
            'Hepatitis C (Disaring / Positif)',
            `${r.lampiran24B.infectiousCounts.hepCScreened} / ${r.lampiran24B.infectiousCounts.hepCPositive}`,
          ],
          [
            'TB (Disaring / Abnormal)',
            `${r.lampiran24B.infectiousCounts.tbScreened} / ${r.lampiran24B.infectiousCounts.tbAbnormal}`,
          ],
          [
            'Baki Awal Sirap Methadone (ml)',
            `${r.lampiran24B.ledgerSummary.openingBalanceMl} ml`,
          ],
          [
            'Jumlah Stok Masuk (ml)',
            `${r.lampiran24B.ledgerSummary.totalInMl} ml`,
          ],
          [
            'Jumlah Stok Keluar DOT+DBB (ml)',
            `${r.lampiran24B.ledgerSummary.totalOutMl} ml`,
          ],
          [
            'Baki Akhir Sirap Methadone (ml)',
            `${r.lampiran24B.ledgerSummary.closingBalanceMl} ml`,
          ],
        ],
      });

      cursorY = getLastTableY(doc, cursorY + 55) + 6;
    }

    // Lampiran Tambahan: Beban Kerja PPP (pilihan)
    if (includeOptions.includePppWorkloadSummary && item.pppWorkload) {
      if (cursorY > pageHeight - 45) {
        doc.addPage();
        cursorY = 18;
      }
      const ppp = item.pppWorkload;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 118, 110);
      doc.text(
        `LAMPIRAN TAMBAHAN — BEBAN KERJA PENOLONG PEGAWAI PERUBATAN (PPP) (${ppp.counts.totalExecuted} UJIAN)`,
        marginX,
        cursorY,
      );

      const pppRows =
        ppp.items.length === 0
          ? [['—', '—', 'Tiada rekod ujian urin/RTK/RPR bagi bulan ini.', '—', '—']]
          : ppp.items.map((row, idx) => [
              String(idx + 1),
              formatShortDate(row.recordDate),
              `${row.patientName} (${row.methadoneId})`,
              `${row.testCategory}: ${row.result}`,
              row.performedBy,
            ]);

      autoTable(doc, {
        startY: cursorY + 2,
        margin: { left: marginX, right: marginX },
        theme: 'grid',
        styles: {
          fontSize: 7.2,
          cellPadding: 1.8,
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          textColor: [15, 23, 42],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [51, 65, 85],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 22 },
          2: { cellWidth: 52 },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 32 },
        },
        head: [['Bil', 'Tarikh', 'Pesakit', 'Kategori & Keputusan', 'Dilaksana Oleh']],
        body: pppRows,
      });

      cursorY = getLastTableY(doc, cursorY + 30) + 6;
    }

    // Lampiran Tambahan: Beban Kerja Pegawai Perubatan (MO) (pilihan)
    if (includeOptions.includeMoWorkloadSummary && item.moWorkload) {
      if (cursorY > pageHeight - 45) {
        doc.addPage();
        cursorY = 18;
      }
      const mo = item.moWorkload;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 118, 110);
      doc.text(
        `LAMPIRAN TAMBAHAN — BEBAN KERJA PEGAWAI PERUBATAN (MO) (${mo.counts.totalFollowUps} SUSULAN)`,
        marginX,
        cursorY,
      );

      const moRows =
        mo.items.length === 0
          ? [['—', '—', 'Tiada rekod rawatan susulan MO bagi bulan ini.', '—', '—']]
          : mo.items.map((row, idx) => [
              String(idx + 1),
              formatShortDate(row.visitDate),
              `${row.patientName} (${row.methadoneId})`,
              `Fasa ${row.currentPhase} (${row.currentDoseMg} mg) · ${row.clinicalNotes || '—'}`,
              row.clinicianName,
            ]);

      autoTable(doc, {
        startY: cursorY + 2,
        margin: { left: marginX, right: marginX },
        theme: 'grid',
        styles: {
          fontSize: 7.2,
          cellPadding: 1.8,
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          textColor: [15, 23, 42],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [51, 65, 85],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 22 },
          2: { cellWidth: 50 },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 32 },
        },
        head: [['Bil', 'Tarikh', 'Pesakit', 'Fasa, Dos & Catatan Klinikal', 'Pegawai Perubatan']],
        body: moRows,
      });

      cursorY = getLastTableY(doc, cursorY + 30) + 6;
    }

    // Tandatangan Pengesahan Bulan Ini
    if (cursorY + 26 > pageHeight - 16) {
      doc.addPage();
      cursorY = 22;
    }
    const colW = (contentWidth - 14) / 2;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.35);
    doc.line(marginX, cursorY + 6, marginX + colW, cursorY + 6);
    doc.line(marginX + colW + 14, cursorY + 6, pageWidth - marginX, cursorY + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Disediakan Oleh:', marginX, cursorY + 10.5);
    doc.text(
      'Disahkan Oleh (Ketua Klinik / FMS):',
      marginX + colW + 14,
      cursorY + 10.5,
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Nama & Jawatan: ${session?.fullName || '................................'}`,
      marginX,
      cursorY + 14.5,
    );
    doc.text(
      `Tarikh: ${formatMalayDate(getTodayIsoDate())}`,
      marginX,
      cursorY + 18.5,
    );
    doc.text('Cop Rasmi & Tarikh:', marginX + colW + 14, cursorY + 14.5);
  }

  // Footer nombor muka surat terkawal
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `MTMS KKM · Reten Bulanan Kelompok (${batchRef})`,
      marginX,
      pageHeight - 7,
    );
    doc.text(
      `Muka Surat ${p} / ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 7,
      { align: 'right' },
    );
  }

  const filename =
    items.length === 1
      ? `Reten_Bulanan_MTMS_${firstKey}.pdf`
      : `Reten_Bulanan_MTMS_Kelompok_${firstKey}_ke_${lastKey}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Mengeksport Buku Daftar / Lejar Bahan Psikotropik rasmi KKM (Lampiran 22 · Akta Racun 1952)
 * dalam format PDF landskap A4 untuk tujuan simpanan rekod fizikal klinik.
 */
export function exportOfficialPsychotropicLedgerPdf(
  entries: PsychotropicLedgerEntry[],
  facility: FacilitySettings,
  session: AuthSession | null,
  options: {
    startDate?: string;
    endDate?: string;
    openingBalanceMl: number;
    closingBalanceMl: number;
    strengthPerMl?: number;
    batchLots?: PsychotropicBatchLot[];
    latestReconciliation?: DailyReconciliation | null;
  },
): string {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  const strength = options.strengthPerMl || 5;
  const todayIso = getTodayIsoDate();
  const periodLabel =
    options.startDate && options.endDate
      ? `${formatShortDate(options.startDate)} hingga ${formatShortDate(options.endDate)}`
      : options.startDate
        ? `Mulai ${formatShortDate(options.startDate)}`
        : options.endDate
          ? `Sehingga ${formatShortDate(options.endDate)}`
          : 'Keseluruhan Rekod Lejar';

  const docRef = `${facility.facilityCode || 'KKM'}/L22-LEJAR/${todayIso.replace(/-/g, '')}`;
  const generatedStamp = formatTimestampMY(new Date().toISOString());

  // Kepala Surat Rasmi KKM (Landskap)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'KEMENTERIAN KESIHATAN MALAYSIA · AKTA RACUN 1952 · PERATURAN-PERATURAN RACUN (BAHAN PSIKOTROPIK) 1989',
    marginX,
    11.5,
  );
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${facility.facilityName.toUpperCase()} (${facility.facilityCode || 'KKM'})`,
    marginX,
    16.8,
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `${facility.address || '—'} · Tel: ${facility.phone || '—'} · PKD: ${facility.pkdName || '—'} · JKN: ${facility.jknName || '—'}`,
    marginX,
    21.2,
  );

  // Kotak Rujukan Rasmi Kanan
  const boxX = pageWidth - marginX - 66;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(boxX, 8.5, 66, 15.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text('LAMPIRAN 22 · REKOD FIZIKAL LEJAR', boxX + 2.5, 12.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(15, 23, 42);
  doc.text(`Ruj: ${docRef}`, boxX + 2.5, 16);
  doc.text(`Dijana: ${generatedStamp}`, boxX + 2.5, 19.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(185, 28, 28);
  doc.text('DAKWAT MERAH: MASUK · HITAM: KELUAR', boxX + 2.5, 22.8);

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.55);
  doc.line(marginX, 26, pageWidth - marginX, 26);

  // Jalur Tajuk & Ringkasan Kuantiti
  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, 27.5, contentWidth, 9.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `BUKU DAFTAR / LEJAR BAHAN PSIKOTROPIK (SIRAP METHADONE HCl ${strength}mg/ml) — ${periodLabel.toUpperCase()}`,
    marginX + 3,
    33.5,
  );

  const totalMasuk = entries
    .filter((e) => e.entryType === 'MASUK')
    .reduce((acc, e) => acc + e.volumeMl, 0);
  const totalKeluar = entries
    .filter((e) => e.entryType === 'KELUAR')
    .reduce((acc, e) => acc + e.volumeMl, 0);
  const totalBatal = entries
    .filter((e) => e.entryType === 'PELARASAN_BATAL')
    .reduce((acc, e) => acc + e.volumeMl, 0);

  autoTable(doc, {
    startY: 39,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
    },
    head: [
      [
        'Baki Pembukaan (ml)',
        'Jumlah Masuk Merah (+ml)',
        'Jumlah Keluar (-ml)',
        'Pulangan Pelarasan Batal (+ml)',
        'Baki Penutup Semasa (ml)',
        'Kekuatan Setara (mg)',
        'Bil. Entri Rekod',
      ],
    ],
    body: [
      [
        options.openingBalanceMl.toFixed(2),
        `+${totalMasuk.toFixed(2)}`,
        `-${totalKeluar.toFixed(2)}`,
        `+${totalBatal.toFixed(2)}`,
        options.closingBalanceMl.toFixed(2),
        `${(options.closingBalanceMl * strength).toLocaleString()} mg`,
        `${entries.length} transaksi`,
      ],
    ],
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 1) {
        data.cell.styles.textColor = [185, 28, 28];
        data.cell.styles.fontStyle = 'bold';
      }
      if (data.section === 'body' && data.column.index === 4) {
        data.cell.styles.textColor = [15, 118, 110];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  let cursorY = getLastTableY(doc, 54) + 4;

  // Jadual Penuh Transaksi Lejar Lampiran 22
  const ledgerRows =
    entries.length === 0
      ? [['—', '—', '—', '—', 'Tiada entri lejar bagi julat tarikh dipilih.', '—', '—', '—', '—', '—']]
      : entries.map((e, idx) => {
          const isMasuk = e.entryType === 'MASUK';
          const isReversal = e.entryType === 'PELARASAN_BATAL';
          const isInflow = isMasuk || isReversal;
          const details = [
            isMasuk
              ? `Penerimaan Stok · Kelompok: ${e.batchNo || '—'} · Luput: ${formatShortDate(e.expiryDate)}`
              : e.isStockAdjustment
                ? `Pelarasan Stok Kurang: ${e.adjustmentReason || '—'}`
                : `${e.patientName || '—'} (${e.methadoneId || '—'})${e.batchNo ? ` · Lot: ${e.batchNo}` : ''}`,
            e.notes || '',
            e.amendmentNote
              ? `[PINDAAN ${formatTimestampMY(e.amendmentNote.amendedAt)} oleh ${e.amendmentNote.amendedBy}: ${e.amendmentNote.note}]`
              : '',
          ]
            .filter(Boolean)
            .join(' · ');

          return [
            String(idx + 1),
            formatShortDate(e.entryDate),
            e.entryTime || '—',
            isReversal
              ? 'BATAL'
              : e.isStockAdjustment
                ? 'PELARASAN'
                : e.entryType,
            e.referenceNo,
            details,
            `${e.strengthMg.toFixed(0)}`,
            isInflow ? `+${e.volumeMl.toFixed(2)}` : '—',
            !isInflow ? `-${e.volumeMl.toFixed(2)}` : '—',
            e.balanceAfterMl.toFixed(2),
            e.recordedBy,
          ];
        });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 7,
      cellPadding: 1.8,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [30, 41, 59],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 20, halign: 'center' },
      2: { cellWidth: 12, halign: 'center' },
      3: { cellWidth: 18, fontStyle: 'bold' },
      4: { cellWidth: 32 },
      5: { cellWidth: 'auto' },
      6: { cellWidth: 14, halign: 'right' },
      7: { cellWidth: 17, halign: 'right' },
      8: { cellWidth: 17, halign: 'right' },
      9: { cellWidth: 19, halign: 'right', fontStyle: 'bold' },
      10: { cellWidth: 30 },
    },
    head: [
      [
        'Bil',
        'Tarikh',
        'Masa',
        'Jenis',
        'No. Rujukan',
        'Butiran Pesakit / No. Kelompok & Luput / Catatan Pindaan',
        'Dos (mg)',
        'Masuk (ml)',
        'Keluar (ml)',
        'Baki (ml)',
        'Pegawai',
      ],
    ],
    body: ledgerRows,
    didParseCell: (data) => {
      if (data.section === 'body' && entries[data.row.index]) {
        const entry = entries[data.row.index];
        if (entry.entryType === 'MASUK') {
          data.cell.styles.textColor = [185, 28, 28]; // Dakwat Merah Akta Racun 1952
        } else if (entry.entryType === 'PELARASAN_BATAL') {
          data.cell.styles.fillColor = [240, 253, 250];
          data.cell.styles.textColor = [15, 118, 110];
        } else if (entry.isStockAdjustment) {
          data.cell.styles.fillColor = [255, 251, 235];
          data.cell.styles.textColor = [146, 64, 14];
        }
      }
    },
  });

  cursorY = getLastTableY(doc, cursorY + 30) + 6;

  // Ringkasan Lot Kelompok (FEFO) & Semakan Fizikal Terkini jika ada
  const activeLots = (options.batchLots || []).filter((l) => l.remainingMl > 0.01);
  if (activeLots.length > 0) {
    if (cursorY > pageHeight - 48) {
      doc.addPage();
      cursorY = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 118, 110);
    doc.text('RINGKASAN BAKI MENGIKUT LOT KELOMPOK (FEFO)', marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 2,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 1.8,
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
      },
      head: [['No. Kelompok (Batch)', 'Tarikh Luput', 'Jumlah Masuk (ml)', 'Jumlah Keluar (ml)', 'Baki Lot (ml)', 'Status FEFO / Luput']],
      body: activeLots.map((lot) => [
        lot.batchNo,
        lot.expiryDate ? formatShortDate(lot.expiryDate) : '—',
        lot.totalInMl.toFixed(2),
        lot.totalOutMl.toFixed(2),
        lot.remainingMl.toFixed(2),
        lot.isExpired
          ? 'TAMAT LUPUT'
          : lot.isNearExpiry30
            ? 'HAMPIR LUPUT (<=30 HARI)'
            : lot.isNearExpiry60
              ? 'PERHATIAN LUPUT (<=60 HARI)'
              : lot.isActiveFefoLot
                ? 'LOT AKTIF FEFO SEMASA'
                : 'STOK SIMPANAN',
      ]),
    });
    cursorY = getLastTableY(doc, cursorY + 20) + 6;
  }

  if (options.latestReconciliation) {
    if (cursorY > pageHeight - 40) {
      doc.addPage();
      cursorY = 16;
    }
    const r = options.latestReconciliation;
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(marginX, cursorY, contentWidth, 12, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `REKONSILIASI FIZIKAL TERKINI (${formatShortDate(r.date)}): Baki Sistem ${r.systemBalanceMl.toFixed(2)} ml · Kiraan Fizikal ${r.physicalBalanceMl.toFixed(2)} ml · Selisih ${r.varianceMl > 0 ? `+${r.varianceMl.toFixed(2)}` : r.varianceMl.toFixed(2)} ml`,
      marginX + 3,
      cursorY + 5,
    );
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Disahkan oleh: ${r.verifiedBy} (${formatTimestampMY(r.verifiedAt)})${r.varianceReason ? ` · Catatan Selisih: ${r.varianceReason}` : ' · Seimbang'}`,
      marginX + 3,
      cursorY + 9.5,
    );
    cursorY += 16;
  }

  // Blok Tandatangan Pengesahan Rasmi KKM
  if (cursorY + 26 > pageHeight - 14) {
    doc.addPage();
    cursorY = 20;
  }
  const colW = (contentWidth - 16) / 2;
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(marginX, cursorY + 6, marginX + colW, cursorY + 6);
  doc.line(marginX + colW + 16, cursorY + 6, pageWidth - marginX, cursorY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('Disediakan & Disahkan Oleh (Pegawai Farmasi):', marginX, cursorY + 10.5);
  doc.text(
    'Disemak & Disahkan Oleh (Pegawai Farmasi Y/M / Ketua Klinik):',
    marginX + colW + 16,
    cursorY + 10.5,
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Nama & Jawatan: ${session?.fullName || '........................................'} (${session?.role || 'Pegawai Farmasi'})`,
    marginX,
    cursorY + 14.8,
  );
  doc.text(`Tarikh: ${formatMalayDate(todayIso)}`, marginX, cursorY + 18.8);
  doc.text(
    'Nama, No. Pendaftaran (LFM / MMC), Cop Rasmi & Tarikh:',
    marginX + colW + 16,
    cursorY + 14.8,
  );

  // Nota Kaki Terkawal & Nombor Muka Surat
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 10, pageWidth - marginX, pageHeight - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `MTMS KKM · Buku Daftar Bahan Psikotropik Lampiran 22 (${docRef})`,
      marginX,
      pageHeight - 6,
    );
    doc.text(
      `Muka Surat ${p} / ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 6,
      { align: 'right' },
    );
  }

  const suffix =
    options.startDate && options.endDate
      ? `${options.startDate}_hingga_${options.endDate}`
      : todayIso;
  const filename = `Lejar_Psikotropik_Lampiran22_${suffix}.pdf`;
  doc.save(filename);
  return filename;
}


