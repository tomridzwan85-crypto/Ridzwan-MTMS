export type LedgerEntryType = 'MASUK' | 'KELUAR' | 'PELARASAN_BATAL';

export interface LedgerAmendment {
  note: string;
  amendedBy: string;
  amendedAt: string;
}

export interface PsychotropicLedgerEntry {
  id: string;
  entryType: LedgerEntryType;
  entryDate: string; // YYYY-MM-DD
  entryTime: string; // HH:mm
  volumeMl: number;
  strengthMg: number; // volumeMl * 5
  balanceAfterMl: number;
  referenceNo: string;
  batchNo?: string;
  expiryDate?: string;
  patientId?: string;
  patientName?: string;
  methadoneId?: string;
  dispensingRecordId?: string;
  voidedDispensingId?: string;
  reversedEntryId?: string;
  isVoidReversal?: boolean;
  recordedBy: string;
  notes?: string;
  isStockAdjustment?: boolean;
  adjustmentReason?: string;
  amendmentNote?: LedgerAmendment;
  createdAt: string;
}

export interface PsychotropicBatchLot {
  batchNo: string;
  expiryDate: string;
  totalInMl: number;
  totalOutMl: number;
  remainingMl: number;
  firstEntryDate: string;
  isExpired: boolean;
  isNearExpiry30: boolean;
  isNearExpiry60: boolean;
  isActiveFefoLot: boolean;
}

export interface DailyReconciliation {
  id: string;
  date: string; // YYYY-MM-DD
  systemBalanceMl: number;
  physicalBalanceMl: number;
  varianceMl: number;
  varianceReason?: string;
  verifiedBy: string;
  verifiedAt: string;
}

export type IndentStatus = 'Menunggu Penerimaan' | 'Diterima' | 'Dibatalkan';

export interface PsychotropicIndentRecord {
  id: string;
  indentNo: string;
  indentDate: string; // YYYY-MM-DD
  supplierName: string;
  requestedBottles1L: number;
  requestedVolumeMl: number;
  requestedStrengthMg: number;
  stockBalanceAtIndentMl: number;
  reasonNotes: string;
  status: IndentStatus;
  requestedBy: string;
  approvedBy?: string;
  receivedDate?: string;
  receivedVolumeMl?: number;
  receivedReferenceNo?: string;
  receivedBatchNo?: string;
  ledgerEntryId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyLedgerUsageSummary {
  dateIso: string;
  openingBalanceMl: number;
  stockInMl: number;
  dotCount: number;
  dotVolumeMl: number;
  dbbCount: number;
  dbbBottles: number;
  dbbVolumeMl: number;
  splitCount: number;
  splitVolumeMl: number;
  tcaCount: number;
  tcaBottles: number;
  tcaVolumeMl: number;
  dispensingOutMl: number;
  dispensingOutMg: number;
  adjustmentOutMl: number;
  voidReversalInMl?: number;
  totalOutMl: number;
  closingBalanceMl: number;
  liveBalanceMl: number;
  liveBalanceMg: number;
}

