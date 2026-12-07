import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, RotateCcw, X } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { verifyStaffCredentialsViaServer } from '../../services/authService';
import { voidDispensingRecord } from '../../services/dispensingService';
import type { DispensingRecord } from '../../types';
import { formatShortDate } from '../../utils/dateFormatters';

interface VoidDispensingModalProps {
  record: DispensingRecord | null;
  onClose: () => void;
}

export const VoidDispensingModal: React.FC<VoidDispensingModalProps> = ({
  record,
  onClose,
}) => {
  const { db, updateDb } = useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  const canVoidDirectly =
    session?.role === 'Pegawai Farmasi' || session?.role === 'Admin';

  const activeAuthorizers = useMemo(
    () =>
      db.users.filter(
        (u) =>
          u.active && (u.role === 'Pegawai Farmasi' || u.role === 'Admin'),
      ),
    [db.users],
  );

  const [authorizerUserId, setAuthorizerUserId] = useState<string>(
    activeAuthorizers[0]?.id || '',
  );
  const [authorizerPassword, setAuthorizerPassword] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (record) {
      setReason('');
      setAuthorizerPassword('');
      setError('');
      setSubmitting(false);
      if (
        activeAuthorizers.length > 0 &&
        !activeAuthorizers.some((u) => u.id === authorizerUserId)
      ) {
        setAuthorizerUserId(activeAuthorizers[0].id);
      }
    }
  }, [record, activeAuthorizers, authorizerUserId]);

  if (!record) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      setError(
        'Sebab pembatalan beraudit mestilah sekurang-kurangnya 5 aksara.',
      );
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      let approvedByPharmacist = session?.fullName || '';

      if (!canVoidDirectly) {
        if (!authorizerUserId || !authorizerPassword) {
          throw new Error(
            'Sila pilih Pegawai Farmasi / Admin dan masukkan kata laluan pengesahan.',
          );
        }
        const verified = await verifyStaffCredentialsViaServer(
          authorizerUserId,
          authorizerPassword,
          ['Pegawai Farmasi', 'Admin'],
        );
        approvedByPharmacist = verified.fullName;
      }

      const res = voidDispensingRecord(db, session, {
        dispensingRecordId: record.id,
        reason: cleanReason,
        approvedByPharmacist,
      });

      updateDb(() => res.db);
      showToast(
        'success',
        'Transaksi Dibatalkan (Void) & Baki Dipulangkan',
        `+${res.reversalEntry.volumeMl.toFixed(2)} ml (${res.reversalEntry.referenceNo}) telah dikembalikan ke Lejar Psikotropik.`,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal membatalkan transaksi pendispensan.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FFF1F2] text-[#E11D48]">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Pembatalan Transaksi Beraudit (Void &amp; Reversal)
              </h3>
              <p className="text-xs text-slate-500">
                Rekod asal tidak akan dipadam — entri{' '}
                <span className="font-mono-tabular font-semibold">
                  PELARASAN_BATAL
                </span>{' '}
                akan memulangkan stok ke Lejar Lampiran 22.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs space-y-1">
          <div className="flex items-center justify-between font-semibold text-slate-900">
            <span>
              {record.patientName} ({record.methadoneId})
            </span>
            <span className="font-mono-tabular text-[#0F766E]">
              {record.dispensingType} · {record.doseMg} mg ({record.volumeMl} ml)
            </span>
          </div>
          <p className="font-mono-tabular text-[11px] text-slate-600">
            Tarikh: {formatShortDate(record.dispensedDate)} · Regimen:{' '}
            {record.regimenCategory || record.dispensingType} · Dispen oleh:{' '}
            {record.dispensedBy}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {!canVoidDirectly && (
            <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <KeyRound className="h-4 w-4 text-[#0F766E]" />
                <span>Pengesahan Pegawai Farmasi / Admin Diperlukan</span>
              </div>
              {activeAuthorizers.length === 0 ? (
                <p className="text-xs text-rose-700">
                  Tiada akaun aktif Pegawai Farmasi / Admin ditemui.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Pegawai Farmasi / Admin *
                    </label>
                    <select
                      value={authorizerUserId}
                      onChange={(e) => setAuthorizerUserId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs"
                    >
                      {activeAuthorizers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Kata Laluan Pengesahan *
                    </label>
                    <input
                      type="password"
                      required
                      value={authorizerPassword}
                      onChange={(e) => setAuthorizerPassword(e.target.value)}
                      placeholder="Masukkan kata laluan..."
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Sebab Pembatalan Transaksi (Wajib Untuk Audit) *
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              placeholder="cth: Tersalah pilih pesakit sebelum sirap dituang / Pesakit gagal hadir dan sirap belum diminum."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={submitting || (!canVoidDirectly && activeAuthorizers.length === 0)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {submitting
                  ? 'Membatalkan...'
                  : 'Sahkan Void & Pulangkan Stok'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
