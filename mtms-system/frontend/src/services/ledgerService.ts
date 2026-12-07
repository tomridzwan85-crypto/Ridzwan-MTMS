import type {
  AuthSession,
  DailyLedgerUsageSummary,
  DailyReconciliation,
  MtmsDatabase,
  PsychotropicIndentRecord,
  PsychotropicLedgerEntry,
} from '../types';
import { getNowTimeHHMM, getTodayIsoDate } from '../utils/dateFormatters';
import { appendAuditLog } from './auditService';
import { generateId } from './storageService';

export function getSortedLedgerEntries(
  ledger: PsychotropicLedgerEntry[],
): PsychotropicLedgerEntry[] {
  return [...ledger].sort((a, b) => {
    const d = a.entryDate.localeCompare(b.entryDate);
    if (d !== 0) return d;
    const t = (a.entryTime || '').localeCompare(b.entryTime || '');
    if (t !== 0) return t;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/**
 * Pengiraan baki kuantiti secara langsung (live cumulative running balance)
 * merentasi semua transaksi MASUK (merah), KELUAR (DOT/DBB/Split/TCA), dan PELARASAN.
 */
export function recalculateLedgerBalances(
  ledger: PsychotropicLedgerEntry[],
  strengthPerMl = 5,
): PsychotropicLedgerEntry[] {
  const sorted = getSortedLedgerEntries(ledger);
  let running = 0;
  return sorted.map((entry) => {
    const vol = Number(Number(entry.volumeMl || 0).toFixed(2));
    running =
      entry.entryType === 'MASUK'
        ? Number((running + vol).toFixed(2))
        : Number((running - vol).toFixed(2));
    return {
      ...entry,
      volumeMl: vol,
      strengthMg: Number((vol * strengthPerMl).toFixed(2)),
      balanceAfterMl: running,
    };
  });
}

export function getCurrentLedgerBalanceMl(
  ledger: PsychotropicLedgerEntry[],
): number {
  const recalculated = recalculateLedgerBalances(ledger);
  if (recalculated.length === 0) return 0;
  return Number(recalculated[recalculated.length - 1].balanceAfterMl.toFixed(2));
}

export function getDailyLedgerUsageSummary(
  db: MtmsDatabase,
  dateIso: string,
): DailyLedgerUsageSummary {
  const strengthPerMl = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const sorted = recalculateLedgerBalances(db.psychotropicLedger, strengthPerMl);

  const beforeEntries = sorted.filter((e) => e.entryDate < dateIso);
  const openingBalanceMl =
    beforeEntries.length > 0
      ? beforeEntries[beforeEntries.length - 1].balanceAfterMl
      : 0;

  const dayEntries = sorted.filter((e) => e.entryDate === dateIso);
  const stockInMl = Number(
    dayEntries
      .filter((e) => e.entryType === 'MASUK')
      .reduce((acc, e) => acc + e.volumeMl, 0)
      .toFixed(2),
  );

  const adjustmentOutMl = Number(
    dayEntries
      .filter(
        (e) =>
          e.entryType === 'KELUAR' &&
          (Boolean(e.isStockAdjustment) ||
            e.referenceNo.toUpperCase().startsWith('ADJ-')),
      )
      .reduce((acc, e) => acc + e.volumeMl, 0)
      .toFixed(2),
  );

  const dispensingOutMl = Number(
    dayEntries
      .filter(
        (e) =>
          e.entryType === 'KELUAR' &&
          !e.isStockAdjustment &&
          !e.referenceNo.toUpperCase().startsWith('ADJ-'),
      )
      .reduce((acc, e) => acc + e.volumeMl, 0)
      .toFixed(2),
  );

  const dispensingOnDate = db.dispensingRecords.filter(
    (d) => d.dispensedDate === dateIso,
  );
  const dotRecs = dispensingOnDate.filter(
    (d) =>
      d.dispensingType === 'DOT' &&
      d.regimenCategory !== 'Split Dose' &&
      d.mode !== 'Split-Dose' &&
      d.regimenCategory !== 'Request Due to TCA other agency',
  );
  const dbbRecs = dispensingOnDate.filter(
    (d) =>
      d.dispensingType === 'DBB' &&
      d.regimenCategory !== 'Request Due to TCA other agency',
  );
  const splitRecs = dispensingOnDate.filter(
    (d) => d.regimenCategory === 'Split Dose' || d.mode === 'Split-Dose',
  );
  const tcaRecs = dispensingOnDate.filter(
    (d) => d.regimenCategory === 'Request Due to TCA other agency',
  );

  const dotVolumeMl = Number(
    dotRecs.reduce((acc, d) => acc + (d.volumeMl || 0), 0).toFixed(2),
  );
  const dbbVolumeMl = Number(
    dbbRecs.reduce((acc, d) => acc + (d.volumeMl || 0), 0).toFixed(2),
  );
  const dbbBottles = dbbRecs.reduce((acc, d) => acc + (d.bottleCount || 0), 0);
  const splitVolumeMl = Number(
    splitRecs.reduce((acc, d) => acc + (d.volumeMl || 0), 0).toFixed(2),
  );
  const tcaVolumeMl = Number(
    tcaRecs.reduce((acc, d) => acc + (d.volumeMl || 0), 0).toFixed(2),
  );
  const tcaBottles = tcaRecs.reduce((acc, d) => acc + (d.bottleCount || 0), 0);

  const totalOutMl = Number((dispensingOutMl + adjustmentOutMl).toFixed(2));
  const closingBalanceMl =
    dayEntries.length > 0
      ? dayEntries[dayEntries.length - 1].balanceAfterMl
      : openingBalanceMl;
  const liveBalanceMl =
    sorted.length > 0 ? sorted[sorted.length - 1].balanceAfterMl : 0;

  return {
    dateIso,
    openingBalanceMl,
    stockInMl,
    dotCount: dotRecs.length,
    dotVolumeMl,
    dbbCount: dbbRecs.length,
    dbbBottles,
    dbbVolumeMl,
    splitCount: splitRecs.length,
    splitVolumeMl,
    tcaCount: tcaRecs.length,
    tcaBottles,
    tcaVolumeMl,
    dispensingOutMl,
    dispensingOutMg: Number((dispensingOutMl * strengthPerMl).toFixed(2)),
    adjustmentOutMl,
    totalOutMl,
    closingBalanceMl,
    liveBalanceMl,
    liveBalanceMg: Number((liveBalanceMl * strengthPerMl).toFixed(2)),
  };
}

export function createPsychotropicIndent(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    indentNo?: string;
    indentDate?: string;
    supplierName: string;
    requestedBottles1L: number;
    reasonNotes: string;
  },
): { db: MtmsDatabase; indent: PsychotropicIndentRecord } {
  const bottles = Math.floor(Number(payload.requestedBottles1L || 0));
  if (bottles < 1 || bottles > 50) {
    throw new Error('Bilangan botol inden (1L) mestilah antara 1 hingga 50 botol.');
  }
  const supplier = payload.supplierName.trim();
  const reason = payload.reasonNotes.trim();
  if (!supplier || reason.length < 3) {
    throw new Error('Nama stor pembekal dan justifikasi inden wajib diisi.');
  }

  const strengthPerMl = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const indentDate = payload.indentDate || getTodayIsoDate();
  const nowIso = new Date().toISOString();
  const seq = String((db.psychotropicIndents?.length || 0) + 1).padStart(3, '0');
  const indentNo =
    payload.indentNo?.trim() ||
    `IND-${indentDate.slice(0, 7).replace('-', '')}-${seq}`;

  const requestedVolumeMl = bottles * 1000;
  const requestedStrengthMg = Number((requestedVolumeMl * strengthPerMl).toFixed(2));
  const stockBalanceAtIndentMl = getCurrentLedgerBalanceMl(db.psychotropicLedger);

  const indent: PsychotropicIndentRecord = {
    id: generateId('ind'),
    indentNo,
    indentDate,
    supplierName: supplier,
    requestedBottles1L: bottles,
    requestedVolumeMl,
    requestedStrengthMg,
    stockBalanceAtIndentMl,
    reasonNotes: reason,
    status: 'Menunggu Penerimaan',
    requestedBy: session?.fullName || 'Pegawai Farmasi',
    approvedBy:
      session?.role === 'Pegawai Farmasi' || session?.role === 'Admin'
        ? session.fullName
        : undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextDb = appendAuditLog(
    {
      ...db,
      psychotropicIndents: [indent, ...(db.psychotropicIndents || [])],
    },
    session,
    'Lejar',
    'CIPTA_BORANG_INDEN',
    `Borang Inden ${indent.indentNo} dicipta: ${bottles} botol 1L (${requestedVolumeMl} ml) daripada ${supplier}. Baki stok semasa inden: ${stockBalanceAtIndentMl} ml.`,
  );

  return { db: nextDb, indent };
}

export function cancelPsychotropicIndent(
  db: MtmsDatabase,
  session: AuthSession | null,
  indentId: string,
): MtmsDatabase {
  const target = (db.psychotropicIndents || []).find((i) => i.id === indentId);
  if (!target) throw new Error('Rekod inden tidak ditemui.');
  if (target.status !== 'Menunggu Penerimaan') {
    throw new Error('Hanya inden berstatus Menunggu Penerimaan boleh dibatalkan.');
  }

  const nowIso = new Date().toISOString();
  const updated = (db.psychotropicIndents || []).map((i) =>
    i.id === indentId
      ? { ...i, status: 'Dibatalkan' as const, updatedAt: nowIso }
      : i,
  );

  return appendAuditLog(
    { ...db, psychotropicIndents: updated },
    session,
    'Lejar',
    'BATAL_BORANG_INDEN',
    `Borang Inden ${target.indentNo} (${target.requestedVolumeMl} ml) dibatalkan.`,
  );
}

export function recordLedgerStockIn(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    volumeMl: number;
    referenceNo: string;
    batchNo: string;
    expiryDate: string;
    entryDate?: string;
    notes?: string;
    indentId?: string;
  },
): MtmsDatabase {
  const volumeMl = Number(payload.volumeMl);
  if (!volumeMl || volumeMl <= 0) {
    throw new Error('Isipadu stok masuk mestilah lebih daripada 0 ml.');
  }
  if (!payload.referenceNo.trim() || !payload.batchNo.trim()) {
    throw new Error('No. Rujukan Invois/Inden dan No. Kelompok (Batch) wajib diisi.');
  }

  const strengthPerMl = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const nowIso = new Date().toISOString();
  const entryDate = payload.entryDate || getTodayIsoDate();

  const newEntry: PsychotropicLedgerEntry = {
    id: generateId('ldg'),
    entryType: 'MASUK',
    entryDate,
    entryTime: getNowTimeHHMM(),
    volumeMl,
    strengthMg: Number((volumeMl * strengthPerMl).toFixed(2)),
    balanceAfterMl: 0,
    referenceNo: payload.referenceNo.trim(),
    batchNo: payload.batchNo.trim(),
    expiryDate: payload.expiryDate,
    recordedBy: session?.fullName || 'Pegawai Farmasi',
    notes: payload.notes?.trim(),
    createdAt: nowIso,
  };

  const recalculated = recalculateLedgerBalances(
    [...db.psychotropicLedger, newEntry],
    strengthPerMl,
  );
  const recordedEntry =
    recalculated.find((e) => e.id === newEntry.id) || newEntry;
  const latestBalance = getCurrentLedgerBalanceMl(recalculated);

  const nextIndents = payload.indentId
    ? (db.psychotropicIndents || []).map((ind) =>
        ind.id === payload.indentId
          ? {
              ...ind,
              status: 'Diterima' as const,
              receivedDate: entryDate,
              receivedVolumeMl: volumeMl,
              receivedReferenceNo: newEntry.referenceNo,
              receivedBatchNo: newEntry.batchNo,
              ledgerEntryId: newEntry.id,
              updatedAt: nowIso,
            }
          : ind,
      )
    : db.psychotropicIndents || [];

  return appendAuditLog(
    {
      ...db,
      psychotropicLedger: recalculated,
      psychotropicIndents: nextIndents,
    },
    session,
    'Lejar',
    'STOK_MASUK_PSIKOTROPIK',
    `Stok masuk direkodkan: +${volumeMl} ml (${recordedEntry.strengthMg} mg) · No. Ruj ${recordedEntry.referenceNo} · Kelompok ${recordedEntry.batchNo} · Baki live semasa ${latestBalance} ml.`,
  );
}

export function appendLedgerStockOut(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    volumeMl: number;
    referenceNo: string;
    patientId: string;
    patientName: string;
    methadoneId: string;
    dispensingRecordId: string;
    entryDate?: string;
    notes?: string;
  },
): MtmsDatabase {
  const volumeMl = Number(payload.volumeMl);
  const strengthPerMl = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const currentBalance = getCurrentLedgerBalanceMl(db.psychotropicLedger);

  if (currentBalance - volumeMl < 0) {
    throw new Error(
      `Baki stok Methadone (${currentBalance} ml) tidak mencukupi untuk pengeluaran ${volumeMl} ml. Sila rekod Stok Masuk terlebih dahulu.`,
    );
  }

  const entry: PsychotropicLedgerEntry = {
    id: generateId('ldg'),
    entryType: 'KELUAR',
    entryDate: payload.entryDate || getTodayIsoDate(),
    entryTime: getNowTimeHHMM(),
    volumeMl,
    strengthMg: Number((volumeMl * strengthPerMl).toFixed(2)),
    balanceAfterMl: 0,
    referenceNo: payload.referenceNo,
    patientId: payload.patientId,
    patientName: payload.patientName,
    methadoneId: payload.methadoneId,
    dispensingRecordId: payload.dispensingRecordId,
    recordedBy: session?.fullName || 'Staf Bertugas',
    notes: payload.notes,
    createdAt: new Date().toISOString(),
  };

  const recalculated = recalculateLedgerBalances(
    [...db.psychotropicLedger, entry],
    strengthPerMl,
  );
  if (recalculated.some((r) => r.balanceAfterMl < -0.001)) {
    throw new Error(
      `Baki stok Methadone (${currentBalance} ml) tidak mencukupi untuk pengeluaran ${volumeMl} ml.`,
    );
  }

  return {
    ...db,
    psychotropicLedger: recalculated,
  };
}

export function addLedgerAmendmentNote(
  db: MtmsDatabase,
  session: AuthSession | null,
  entryId: string,
  note: string,
): MtmsDatabase {
  const cleanNote = note.trim();
  if (!cleanNote) {
    throw new Error('Catatan pindaan bertarikh wajib diisi.');
  }

  const target = db.psychotropicLedger.find((e) => e.id === entryId);
  if (!target) {
    throw new Error('Entri lejar tidak ditemui.');
  }

  const nowIso = new Date().toISOString();
  const updated = db.psychotropicLedger.map((e) =>
    e.id === entryId
      ? {
          ...e,
          amendmentNote: {
            note: cleanNote,
            amendedBy: session?.fullName || 'Pegawai Farmasi',
            amendedAt: nowIso,
          },
        }
      : e,
  );

  return appendAuditLog(
    { ...db, psychotropicLedger: updated },
    session,
    'Lejar',
    'CATATAN_PINDAAN_LEJAR',
    `Catatan pindaan ditambah pada entri lejar ${target.referenceNo} (${target.entryDate}): "${cleanNote}".`,
  );
}

export function recordDailyCheckAndFound(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    physicalBalanceMl: number;
    varianceReason?: string;
    date?: string;
  },
): MtmsDatabase {
  const date = payload.date || getTodayIsoDate();
  const systemBalanceMl = getCurrentLedgerBalanceMl(db.psychotropicLedger);
  const physicalBalanceMl = Number(payload.physicalBalanceMl);
  const varianceMl = Number((physicalBalanceMl - systemBalanceMl).toFixed(2));

  if (Math.abs(varianceMl) > 0.01 && !payload.varianceReason?.trim()) {
    throw new Error(
      'Terdapat selisih antara baki sistem dan baki fizikal. Catatan sebab selisih wajib diisi.',
    );
  }

  const rec: DailyReconciliation = {
    id: generateId('rec'),
    date,
    systemBalanceMl,
    physicalBalanceMl,
    varianceMl,
    varianceReason: payload.varianceReason?.trim() || undefined,
    verifiedBy: session?.fullName || 'Pegawai Bertugas',
    verifiedAt: new Date().toISOString(),
  };

  const filtered = db.dailyReconciliations.filter((r) => r.date !== date);
  return appendAuditLog(
    { ...db, dailyReconciliations: [rec, ...filtered] },
    session,
    'Lejar',
    'TUTUP_KAUNTER_CHECK_AND_FOUND',
    `Semakan tutup kaunter (${date}): Baki Sistem ${systemBalanceMl} ml · Baki Fizikal ${physicalBalanceMl} ml · Selisih ${varianceMl} ml${rec.varianceReason ? ` (${rec.varianceReason})` : ''}.`,
  );
}

export function recordStockShortfallAdjustment(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    shortfallMl: number;
    reason: string;
    date?: string;
    referenceNo?: string;
  },
): MtmsDatabase {
  const shortfallMl = Number(payload.shortfallMl);
  const cleanReason = payload.reason.trim();
  if (!shortfallMl || shortfallMl <= 0) {
    throw new Error(
      'Kuantiti pelarasan stok kurang mestilah lebih daripada 0 ml.',
    );
  }
  if (cleanReason.length < 3) {
    throw new Error(
      'Alasan kuantiti stok kurang (tumpahan/residu/pecah) wajib diisi sekurang-kurangnya 3 aksara.',
    );
  }

  const date = payload.date || getTodayIsoDate();
  const strengthPerMl = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const currentBalance = getCurrentLedgerBalanceMl(db.psychotropicLedger);
  const expectedAfter = Number((currentBalance - shortfallMl).toFixed(2));
  if (expectedAfter < 0) {
    throw new Error(
      `Baki stok semasa (${currentBalance} ml) tidak mencukupi untuk pelarasan kurang ${shortfallMl} ml.`,
    );
  }

  const nowIso = new Date().toISOString();
  const ref =
    payload.referenceNo?.trim() || `ADJ-KURANG-${date.replace(/-/g, '')}`;

  const entry: PsychotropicLedgerEntry = {
    id: generateId('adj'),
    entryType: 'KELUAR',
    entryDate: date,
    entryTime: getNowTimeHHMM(),
    volumeMl: Number(shortfallMl.toFixed(2)),
    strengthMg: Number((shortfallMl * strengthPerMl).toFixed(2)),
    balanceAfterMl: 0,
    referenceNo: ref,
    recordedBy: session?.fullName || 'Pegawai Farmasi',
    notes: `Pelarasan Stok Kurang (${shortfallMl.toFixed(2)} ml): ${cleanReason}`,
    isStockAdjustment: true,
    adjustmentReason: cleanReason,
    createdAt: nowIso,
  };

  const recalculated = recalculateLedgerBalances(
    [...db.psychotropicLedger, entry],
    strengthPerMl,
  );
  const latestBal = getCurrentLedgerBalanceMl(recalculated);

  const rec: DailyReconciliation = {
    id: generateId('rec'),
    date,
    systemBalanceMl: currentBalance,
    physicalBalanceMl: latestBal,
    varianceMl: Number((-shortfallMl).toFixed(2)),
    varianceReason: cleanReason,
    verifiedBy: session?.fullName || 'Pegawai Farmasi',
    verifiedAt: nowIso,
  };

  const filteredRecs = db.dailyReconciliations.filter((r) => r.date !== date);

  return appendAuditLog(
    {
      ...db,
      psychotropicLedger: recalculated,
      dailyReconciliations: [rec, ...filteredRecs],
    },
    session,
    'Lejar',
    'PELARASAN_STOK_KURANG',
    `Pelarasan stok kurang direkodkan pada ${date}: -${shortfallMl.toFixed(2)} ml (Baki ${currentBalance} → ${latestBal} ml). Alasan: ${cleanReason}`,
  );
}


