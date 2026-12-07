import type { AuditLogEntry, AuthSession, MtmsDatabase } from '../types/index.ts';
import { generateId } from './storageService.ts';

export function appendAuditLog(
  db: MtmsDatabase,
  session: AuthSession | null,
  module: AuditLogEntry['module'],
  action: string,
  details: string,
): MtmsDatabase {
  const entry: AuditLogEntry = {
    id: generateId('aud'),
    timestamp: new Date().toISOString(),
    userId: session?.userId ?? 'system',
    userName: session?.fullName ?? 'Sistem MTMS',
    role: session?.role ?? 'Sistem',
    action,
    module,
    details,
  };

  return {
    ...db,
    auditLogs: [entry, ...db.auditLogs],
  };
}
