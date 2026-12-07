import React, { useEffect, useState } from 'react';
import { CheckCircle2, PackageCheck, ShieldAlert } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { confirmDbbBottleReturn } from '../../services/dbbService';
import type { DispensingRecord, Patient } from '../../types';
import { formatShortDate } from '../../utils/dateFormatters';
import type { PendingBottleReturnEvaluation } from '../../utils/clinicalGuardrails';

interface DbbBottleReturnPanelProps {
  patient: Patient;
  evaluation: PendingBottleReturnEvaluation;
}

export const DbbBottleReturnPanel: React.FC<DbbBottleReturnPanelProps> = ({
  patient,
  evaluation,
}) => {
  const { updateDb } = useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  const [selectedRecordId, setSelectedRecordId] = useState<string>(
    evaluation.pendingRecords[0]?.id || '',
  );
  const activeRecord: DispensingRecord | undefined =
    evaluation.pendingRecords.find((r) => r.id === selectedRecordId) ||
    evaluation.pendingRecords[0];

  const [returnedCount, setReturnedCount] = useState<number>(
    activeRecord?.bottleCount || 1,
  );
  const [status, setStatus] = useState<
    'Selesai Dipulangkan' | 'Separa / Tertunggak' | 'Hilang dengan Laporan'
  >('Selesai Dipulangkan');
  const [notes, setNotes] = useState('');
  const [createIncidentIfMissing, setCreateIncidentIfMissing] = useState(true);

  useEffect(() => {
    const nextRec =
      evaluation.pendingRecords.find((r) => r.id === selectedRecordId) ||
      evaluation.pendingRecords[0];
    if (nextRec) {
      setSelectedRecordId(nextRec.id);
      setReturnedCount(nextRec.bottleCount);
      setStatus('Selesai Dipulangkan');
      setNotes('');
    }
  }, [patient.id, evaluation.pendingRecords, selectedRecordId]);

  if (!evaluation.hasPendingReturn || !activeRecord) {
    return null;
  }

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const effectiveStatus =
        returnedCount >= activeRecord.bottleCount
          ? 'Selesai Dipulangkan'
          : status === 'Selesai Dipulangkan'
            ? 'Separa / Tertunggak'
            : status;

      updateDb((prev) =>
        confirmDbbBottleReturn(prev, session, {
          dispensingRecordId: activeRecord.id,
          returnedCount,
          status: effectiveStatus,
          notes,
          createIncidentIfMissing:
            returnedCount < activeRecord.bottleCount && createIncidentIfMissing,
        }),
      );

      showToast(
        returnedCount >= activeRecord.bottleCount ? 'success' : 'warning',
        'Pemulangan Botol DBB Direkodkan',
        `${patient.fullName}: ${returnedCount}/${activeRecord.bottleCount} botol disahkan (${effectiveStatus}).`,
      );
      setNotes('');
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengesahkan Pulangan Botol',
        err instanceof Error ? err.message : 'Sila semak input.',
      );
    }
  };

  return (
    <form
      onSubmit={handleConfirm}
      className={`no-print rounded-xl border p-4 space-y-3 ${
        evaluation.hasOverdueReturn
          ? 'border-rose-300 bg-[#FFF1F2] text-rose-950'
          : 'border-amber-300 bg-[#FFFBEB] text-amber-950'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {evaluation.hasOverdueReturn ? (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
          ) : (
            <PackageCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-wide">
              Pengesahan Wajib Pemulangan Botol Kosong DBB ({evaluation.totalUnreturnedBottles} Botol Belum Disahkan)
            </p>
            <p className="mt-0.5 text-xs">
              Sekatan Akta Racun 1952 &amp; SOP KKM: Sahkan bilangan botol kosong terdahulu sebelum membekalkan DBB baharu kepada{' '}
              <strong>{patient.fullName}</strong>.
            </p>
          </div>
        </div>
        {evaluation.pendingRecords.length > 1 && (
          <select
            value={activeRecord.id}
            onChange={(e) => setSelectedRecordId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono-tabular text-slate-900"
          >
            {evaluation.pendingRecords.map((rec) => (
              <option key={rec.id} value={rec.id}>
                {formatShortDate(rec.dispensedDate)} · {rec.bottleCount} botol (Tamat{' '}
                {formatShortDate(rec.coverageEndDate)})
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div>
          <span className="text-[11px] text-slate-500">Bekalan Terdahulu</span>
          <p className="font-mono-tabular font-semibold text-slate-900">
            {formatShortDate(activeRecord.coverageStartDate)} –{' '}
            {formatShortDate(activeRecord.coverageEndDate)}
          </p>
          <p className="text-[11px] text-slate-500">
            Tarikh Pulang: {formatShortDate(activeRecord.bottleReturnDueDate)}
          </p>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700">
            Botol Dipulangkan (Drpd {activeRecord.bottleCount})
          </label>
          <input
            type="number"
            min={0}
            max={activeRecord.bottleCount}
            value={returnedCount}
            onChange={(e) => {
              const val = Math.max(
                0,
                Math.min(activeRecord.bottleCount, Number(e.target.value)),
              );
              setReturnedCount(val);
              if (val >= activeRecord.bottleCount) {
                setStatus('Selesai Dipulangkan');
              } else if (status === 'Selesai Dipulangkan') {
                setStatus('Hilang dengan Laporan');
              }
            }}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular text-xs font-bold text-slate-900"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700">
            Status Pemulangan
          </label>
          <select
            value={
              returnedCount >= activeRecord.bottleCount
                ? 'Selesai Dipulangkan'
                : status
            }
            onChange={(e) =>
              setStatus(
                e.target.value as
                  | 'Selesai Dipulangkan'
                  | 'Separa / Tertunggak'
                  | 'Hilang dengan Laporan',
              )
            }
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            {returnedCount >= activeRecord.bottleCount && (
              <option value="Selesai Dipulangkan">
                Selesai Dipulangkan ({activeRecord.bottleCount}/{activeRecord.bottleCount})
              </option>
            )}
            <option value="Hilang dengan Laporan">
              Hilang dengan Laporan (Buka Sekatan + Rekod)
            </option>
            <option value="Separa / Tertunggak">
              Separa / Tertunggak (Kekalkan Sekatan)
            </option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700">
            Catatan Semakan
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="cth: Botol berlabel lengkap & bersih"
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs text-slate-900"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {returnedCount < activeRecord.bottleCount ? (
          <label className="flex items-center gap-2 text-xs font-medium text-rose-900">
            <input
              type="checkbox"
              checked={createIncidentIfMissing}
              onChange={(e) => setCreateIncidentIfMissing(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#E11D48]"
            />
            <span>
              Jana draf Laporan Insiden (Lampiran 26 — Penyelewengan DBB) bagi{' '}
              {activeRecord.bottleCount - returnedCount} botol hilang/kurang
            </span>
          </label>
        ) : (
          <span className="text-xs text-slate-700">
            Kesemua {activeRecord.bottleCount} botol kosong telah diterima &amp; disemak di kaunter.
          </span>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Sahkan Pulangan Botol</span>
        </button>
      </div>
    </form>
  );
};
