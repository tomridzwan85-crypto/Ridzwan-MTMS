import { runSystemIntegrityCheck } from '../src/services/backupService';
import { createInitialDatabase } from '../src/services/storageService';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

const db = createInitialDatabase();
const checks = runSystemIntegrityCheck(db);
assert(checks.length >= 5, 'Mesti ada sekurang-kurangnya 5 semakan integriti');
assert(checks.every((c) => c.passed), 'Pangkalan data awal mesti lulus semua semakan integriti');
