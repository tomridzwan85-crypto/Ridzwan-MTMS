import type {
  AdminReferralCategory,
  AdminReferralTicket,
  AuthSession,
  MtmsDatabase,
} from '../types';
import { appendAuditLog } from './auditService';
import { generateId } from './storageService';

export function submitAdminReferral(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    category: AdminReferralCategory;
    module: string;
    description: string;
  },
): { db: MtmsDatabase; ticket: AdminReferralTicket } {
  const cleanDescription = payload.description.trim();
  if (cleanDescription.length < 5) {
    throw new Error('Sila nyatakan huraian masalah atau penyesuaian yang diperlukan.');
  }

  const ticket: AdminReferralTicket = {
    id: generateId('ref'),
    createdAt: new Date().toISOString(),
    reportedByName: session?.fullName || 'Petugas Klinik',
    reportedByRole: session?.role || 'Staf',
    category: payload.category,
    module: payload.module,
    description: cleanDescription,
    status: 'Menunggu Admin',
  };

  let nextDb: MtmsDatabase = {
    ...db,
    adminReferrals: [ticket, ...(db.adminReferrals || [])],
  };

  nextDb = appendAuditLog(
    nextDb,
    session,
    'Rujukan',
    'RUJUKAN_ADMIN_DIHANTAR',
    `Rujukan penyesuaian Admin (${ticket.category} · ${ticket.module}): ${ticket.description}`,
  );

  return { db: nextDb, ticket };
}

export function resolveAdminReferral(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    ticketId: string;
    adminAdjustmentNote: string;
  },
): MtmsDatabase {
  if (!session || session.role !== 'Admin') {
    throw new Error('Hanya Pentadbir Sistem (Admin) boleh mengesahkan penyesuaian ini.');
  }

  const cleanNote = payload.adminAdjustmentNote.trim();
  if (cleanNote.length < 3) {
    throw new Error('Sila masukkan catatan tindakan penyesuaian Admin.');
  }

  const nowIso = new Date().toISOString();
  const target = (db.adminReferrals || []).find((t) => t.id === payload.ticketId);
  if (!target) {
    throw new Error('Rekod rujukan tidak ditemui.');
  }

  const nextReferrals = (db.adminReferrals || []).map((t) =>
    t.id === payload.ticketId
      ? {
          ...t,
          status: 'Selesai' as const,
          adminAdjustmentNote: cleanNote,
          resolvedBy: session.fullName,
          resolvedAt: nowIso,
        }
      : t,
  );

  return appendAuditLog(
    {
      ...db,
      adminReferrals: nextReferrals,
    },
    session,
    'Rujukan',
    'PENYESUAIAN_ADMIN_SELESAI',
    `Penyesuaian Admin selesai bagi rujukan ${target.category} (${target.module}): ${cleanNote}`,
  );
}
