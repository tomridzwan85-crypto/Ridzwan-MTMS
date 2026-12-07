import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  Search,
  UserPlus,
} from 'lucide-react';
import type { DispensiTabId } from '../../context/AppContext';
import type { AppPageId, DispensingRecord, MtmsDatabase, Patient } from '../../types';
import {
  formatMalayDate,
  isPrescriptionExpired,
} from '../../utils/dateFormatters';
import {
  calculateMissedDays,
  hasDispensedDotToday,
} from '../../utils/sopGuardrails';
import {
  getDailyAttendanceOverview,
  resolvePatientDbbCycleBottles,
} from '../../utils/treatmentCalendar';

export type ClinicShiftId = 'pagi' | 'petang' | 'lanjutan';

export interface ClinicShiftInfo {
  id: ClinicShiftId;
  label: string;
  windowLabel: string;
}

export function resolveCurrentClinicShift(now = new Date()): ClinicShiftInfo {
  const hour = now.getHours();
  if (hour < 13) {
    return {
      id: 'pagi',
      label: 'Syif Pagi',
      windowLabel: '08:00 – 13:00',
    };
  }
  if (hour < 17) {
    return {
      id: 'petang',
      label: 'Syif Petang',
      windowLabel: '13:00 – 17:00',
    };
  }
  return {
    id: 'lanjutan',
    label: 'Syif Harian',
    windowLabel: 'Selepas 17:00',
  };
}

function resolveRecordShift(isoTimestamp?: string): ClinicShiftId {
  if (!isoTimestamp) return 'pagi';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return 'pagi';
  const hour = dt.getHours();
  if (hour < 13) return 'pagi';
  if (hour < 17) return 'petang';
  return 'lanjutan';
}

function formatRecordTimeHHMM(isoTimestamp?: string): string {
  if (!isoTimestamp) return '—';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

function formatRegimenLabel(patient: Patient): string {
  if (patient.defaultRegimen === 'DOT & DBB (1-6 Botol)') {
    return `DOT & DBB (${resolvePatientDbbCycleBottles(patient)} btl)`;
  }
  return patient.defaultRegimen || 'DOT';
}

interface QueuePatientItem {
  patient: Patient;
  completed: boolean;
  completedRecord?: DispensingRecord;
  completedShift?: ClinicShiftId;
  completedTimeLabel: string;
  missedDays: number;
  prescriptionExpired: boolean;
  isUrgentPending: boolean;
}

interface TodaysDispensingQueueProps {
  db: MtmsDatabase;
  todayIso: string;
  onOpenDispensi: (tab?: DispensiTabId, patientId?: string) => void;
  onNavigate: (page: AppPageId) => void;
  canRegisterPatient?: boolean;
  canLoadDemo?: boolean;
  onLoadDemoData?: () => void;
}

export const TodaysDispensingQueue: React.FC<TodaysDispensingQueueProps> = ({
  db,
  todayIso,
  onOpenDispensi,
  onNavigate,
  canRegisterPatient = false,
  canLoadDemo = false,
  onLoadDemoData,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllRows, setShowAllRows] = useState(false);

  const strength = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const currentShift = useMemo(() => resolveCurrentClinicShift(), []);

  const dailyOverview = useMemo(
    () => getDailyAttendanceOverview(db, todayIso, todayIso),
    [db, todayIso],
  );

  const queueData = useMemo(() => {
    const todayCounterRecordsByPatient = new Map<string, DispensingRecord[]>();
    for (const rec of db.dispensingRecords) {
      if (rec.voided || rec.dispensedDate !== todayIso) continue;
      const isCounterVisit =
        rec.dispensingType === 'DOT' ||
        (rec.dispensingType === 'DBB' && todayIso < rec.coverageStartDate);
      if (!isCounterVisit) continue;
      const list = todayCounterRecordsByPatient.get(rec.patientId) || [];
      list.push(rec);
      todayCounterRecordsByPatient.set(rec.patientId, list);
    }

    const patientById = new Map(db.patients.map((p) => [p.id, p]));
    const items: QueuePatientItem[] = [];

    for (const patientId of dailyOverview.expectedPatientIds) {
      const patient = patientById.get(patientId);
      if (!patient) continue;

      const recordsToday = (
        todayCounterRecordsByPatient.get(patientId) || []
      ).sort((a, b) => b.dispensedAt.localeCompare(a.dispensedAt));
      const primaryRecord =
        recordsToday.find((r) => r.dispensingType === 'DOT') || recordsToday[0];

      const completed =
        dailyOverview.attendedPatientIds.has(patientId) ||
        hasDispensedDotToday(patientId, db.dispensingRecords, todayIso);

      const missedDays = completed
        ? 0
        : calculateMissedDays(patientId, db.dispensingRecords, todayIso);
      const prescriptionExpired = isPrescriptionExpired(
        patient.activePrescription.expiryDate,
        todayIso,
      );

      items.push({
        patient,
        completed,
        completedRecord: completed ? primaryRecord : undefined,
        completedShift: completed
          ? resolveRecordShift(primaryRecord?.dispensedAt)
          : undefined,
        completedTimeLabel: completed
          ? formatRecordTimeHHMM(primaryRecord?.dispensedAt)
          : '—',
        missedDays,
        prescriptionExpired,
        isUrgentPending: !completed && (missedDays >= 3 || prescriptionExpired),
      });
    }

    items.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (!a.completed && !b.completed) {
        if (a.isUrgentPending !== b.isUrgentPending) {
          return a.isUrgentPending ? -1 : 1;
        }
        if (b.missedDays !== a.missedDays) {
          return b.missedDays - a.missedDays;
        }
        return a.patient.methadoneId.localeCompare(b.patient.methadoneId);
      }
      const timeA = a.completedRecord?.dispensedAt || '';
      const timeB = b.completedRecord?.dispensedAt || '';
      return timeB.localeCompare(timeA);
    });

    const completedItems = items.filter((i) => i.completed);
    const pendingItems = items.filter((i) => !i.completed);
    const urgentPendingCount = pendingItems.filter((i) => i.isUrgentPending).length;

    const shiftCounts = {
      pagi: completedItems.filter((i) => i.completedShift === 'pagi').length,
      petang: completedItems.filter((i) => i.completedShift === 'petang').length,
      lanjutan: completedItems.filter((i) => i.completedShift === 'lanjutan').length,
    };

    const completedInCurrentShift =
      currentShift.id === 'lanjutan'
        ? completedItems.length
        : shiftCounts[currentShift.id];

    const totalQueue = items.length;
    const completionPct =
      totalQueue > 0 ? Math.round((completedItems.length / totalQueue) * 100) : 0;

    return {
      items,
      totalQueue,
      completedCount: completedItems.length,
      pendingCount: pendingItems.length,
      urgentPendingCount,
      completedInCurrentShift,
      shiftCounts,
      completionPct,
      dbbTakeHomeCount: dailyOverview.dbbTakeHomeCount,
    };
  }, [
    db.dispensingRecords,
    db.patients,
    dailyOverview,
    todayIso,
    currentShift.id,
  ]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return queueData.items.filter((item) => {
      if (statusFilter === 'pending' && item.completed) return false;
      if (statusFilter === 'completed' && !item.completed) return false;
      if (!q) return true;
      return (
        item.patient.fullName.toLowerCase().includes(q) ||
        item.patient.methadoneId.toLowerCase().includes(q) ||
        item.patient.icNumber.toLowerCase().includes(q)
      );
    });
  }, [queueData.items, statusFilter, searchQuery]);

  const visibleItems = showAllRows ? filteredItems : filteredItems.slice(0, 6);
  const hasMoreRows = filteredItems.length > 6;

  return (
    <section
      aria-labelledby="todays-dispensing-queue-heading"
      className="rounded-xl border border-[#E2E8F0] bg-white"
    >
      {/* Header Zone */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 shrink-0 text-[#0F766E]" />
            <h2
              id="todays-dispensing-queue-heading"
              className="font-display text-sm font-bold text-slate-900"
            >
              Today&apos;s Dispensing Queue
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Giliran DOT Syif Semasa:{' '}
            <span className="font-semibold text-slate-700">
              {currentShift.label}
            </span>{' '}
            <span className="font-mono-tabular">({currentShift.windowLabel})</span>
            <span aria-hidden="true"> · </span>
            <span>{formatMalayDate(todayIso)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Tapis status giliran DOT"
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs"
          >
            {[
              {
                id: 'all' as const,
                label: `Semua (${queueData.totalQueue})`,
              },
              {
                id: 'pending' as const,
                label: `Menunggu (${queueData.pendingCount})`,
              },
              {
                id: 'completed' as const,
                label: `Selesai DOT (${queueData.completedCount})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  setShowAllRows(false);
                }}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onOpenDispensi('kaunter')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#115E59]"
          >
            <span>Buka Kaunter</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Summary Counts Strip: Completed DOT vs Pending Current Shift */}
      <div className="grid grid-cols-1 divide-y divide-[#E2E8F0] border-b border-[#E2E8F0] md:grid-cols-12 md:divide-x md:divide-y-0">
        {/* Completed DOT Count */}
        <div className="px-5 py-4 md:col-span-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
            <span>Selesai DOT (Completed DOT)</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tabular text-3xl font-bold text-[#059669]">
              {queueData.completedCount}
            </span>
            <span className="font-mono-tabular text-xs text-slate-500">
              / {queueData.totalQueue} dijadualkan
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {queueData.completedCount === 0 ? (
              'Belum ada pendispensan DOT direkodkan hari ini.'
            ) : (
              <>
                <span className="font-mono-tabular font-semibold text-slate-700">
                  {queueData.completedInCurrentShift}
                </span>{' '}
                dalam {currentShift.label.toLowerCase()}
                <span aria-hidden="true"> · </span>
                <span className="font-mono-tabular">
                  {queueData.shiftCounts.pagi} pagi /{' '}
                  {queueData.shiftCounts.petang + queueData.shiftCounts.lanjutan} petang
                </span>
              </>
            )}
          </p>
        </div>

        {/* Pending for Current Shift Count */}
        <div className="px-5 py-4 md:col-span-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Clock
              className={`h-3.5 w-3.5 shrink-0 ${
                queueData.pendingCount > 0 ? 'text-[#D97706]' : 'text-slate-400'
              }`}
            />
            <span>Menunggu DOT ({currentShift.label})</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`font-mono-tabular text-3xl font-bold ${
                queueData.pendingCount > 0 ? 'text-[#D97706]' : 'text-slate-900'
              }`}
            >
              {queueData.pendingCount}
            </span>
            <span className="text-xs text-slate-500">
              pesakit belum didispens
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {queueData.urgentPendingCount > 0 ? (
              <span className="font-medium text-[#E11D48]">
                <span className="font-mono-tabular">
                  {queueData.urgentPendingCount}
                </span>{' '}
                kes perlu semakan segera (tercicir ≥3h / tamat)
              </span>
            ) : queueData.pendingCount === 0 && queueData.totalQueue > 0 ? (
              'Semua pesakit dijadualkan hari ini telah selesai DOT.'
            ) : (
              'Tiada kes tertunggak melebihi had amaran SOP.'
            )}
            {queueData.dbbTakeHomeCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-tabular">
                  {queueData.dbbTakeHomeCount}
                </span>{' '}
                liputan DBB dikecualikan
              </>
            )}
          </p>
        </div>

        {/* Completion Progress Bar */}
        <div className="flex flex-col justify-center px-5 py-4 md:col-span-4">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-slate-600">
              Kemajuan Giliran Hari Ini
            </span>
            <span className="font-mono-tabular text-sm font-bold text-slate-900">
              {queueData.completionPct}%
            </span>
          </div>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuenow={queueData.completionPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Peratusan pesakit selesai DOT hari ini"
          >
            <div
              className="h-full rounded-full bg-[#0F766E] transition-transform duration-200"
              style={{ width: `${queueData.completionPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-mono-tabular">
              Selesai: {queueData.completedCount}
            </span>
            <span className="font-mono-tabular">
              Baki syif: {queueData.pendingCount}
            </span>
          </div>
        </div>
      </div>

      {/* Patient Queue Breakdown List / Empty State */}
      {db.patients.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs">
          <p className="text-slate-500">
            Tiada pesakit aktif berdaftar dalam sistem. Daftar pesakit atau muatkan data demo untuk memulakan giliran DOT harian.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {canRegisterPatient && (
              <button
                type="button"
                onClick={() => onNavigate('patients')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Daftar Pesakit</span>
              </button>
            )}
            {canLoadDemo && onLoadDemoData && (
              <button
                type="button"
                onClick={onLoadDemoData}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Database className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Muat Data Demo KKM</span>
              </button>
            )}
          </div>
        </div>
      ) : queueData.totalQueue === 0 ? (
        <div className="px-5 py-4 text-xs text-slate-500">
          Tiada pesakit dijadualkan hadir DOT di kaunter hari ini
          {queueData.dbbTakeHomeCount > 0
            ? ` (${queueData.dbbTakeHomeCount} pesakit aktif berada dalam tempoh liputan bekalan DBB di rumah).`
            : '.'}
        </div>
      ) : (
        <div>
          {/* Filter Search Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-slate-50/60 px-5 py-2.5">
            <span className="text-xs font-medium text-slate-600">
              Senarai Giliran ({filteredItems.length} daripada{' '}
              <span className="font-mono-tabular">{queueData.totalQueue}</span>)
            </span>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowAllRows(false);
                }}
                placeholder="Cari nama atau ID MTM..."
                aria-label="Cari pesakit dalam giliran hari ini"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-slate-500">
              Tiada pesakit sepadan dengan penapis giliran semasa.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-slate-50/40 text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Pesakit</th>
                    <th className="px-4 py-2.5 font-medium">Regimen</th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      Dos (mg)
                    </th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      Isipadu (ml)
                    </th>
                    <th className="px-4 py-2.5 font-medium">Status DOT</th>
                    <th className="px-5 py-2.5 font-medium text-right">
                      Tindakan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleItems.map((item) => (
                    <tr key={item.patient.id} className="hover:bg-slate-50/80">
                      <td className="px-5 py-2.5">
                        <p className="font-semibold text-slate-900">
                          {item.patient.fullName}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">
                          {item.patient.methadoneId}
                          <span aria-hidden="true"> · </span>
                          Fasa {item.patient.phase}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {formatRegimenLabel(item.patient)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                        {item.patient.activePrescription.doseMg} mg
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tabular font-semibold text-[#0F766E]">
                        {Number(
                          (
                            item.patient.activePrescription.doseMg / strength
                          ).toFixed(2),
                        ).toFixed(2)}{' '}
                        ml
                      </td>
                      <td className="px-4 py-2.5">
                        {item.completed ? (
                          <div className="inline-flex items-center gap-1.5 font-medium text-[#059669]">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Selesai DOT</span>
                            <span
                              aria-hidden="true"
                              className="text-slate-300"
                            >
                              ·
                            </span>
                            <span className="font-mono-tabular text-[11px] text-slate-500">
                              {item.completedTimeLabel}
                            </span>
                          </div>
                        ) : item.isUrgentPending ? (
                          <div className="inline-flex items-center gap-1.5 font-medium text-[#E11D48]">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Menunggu
                              <span aria-hidden="true"> · </span>
                              {item.prescriptionExpired
                                ? 'Preskripsi Tamat'
                                : `Tercicir ${item.missedDays}h`}
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 font-medium text-[#D97706]">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>Menunggu DOT</span>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDispensi('kaunter', item.patient.id)
                          }
                          className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#0F766E] hover:underline"
                        >
                          <span>{item.completed ? 'Semak' : 'Dispens'}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {hasMoreRows && (
            <div className="flex items-center justify-center border-t border-[#E2E8F0] px-5 py-2.5">
              <button
                type="button"
                onClick={() => setShowAllRows((prev) => !prev)}
                className="text-xs font-semibold text-[#0F766E] hover:underline"
              >
                {showAllRows
                  ? 'Papar ringkasan (6 pesakit)'
                  : `Papar semua (${filteredItems.length} pesakit)`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
