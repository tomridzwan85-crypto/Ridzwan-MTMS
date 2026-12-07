import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, ShieldAlert, X } from 'lucide-react';
import { isDoctorOrAdmin } from '../../constants/rolesAndPermissions';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { verifyStaffCredentialsViaServer } from '../../services/authService';
import type { Patient } from '../../types';
import type { ClinicalSafetyEvaluation } from '../../utils/clinicalGuardrails';

interface ClinicalSafetyOverrideModalProps {
  open: boolean;
  patient: Patient | null;
  evaluation: ClinicalSafetyEvaluation | null;
  onConfirm: (approvedBy: string, reason: string) => void;
  onCancel: () => void;
}

export const ClinicalSafetyOverrideModal: React.FC<
  ClinicalSafetyOverrideModalProps
> = ({ open, patient, evaluation, onConfirm, onCancel }) => {
  const { db } = useAppContext();
  const { session } = useAuth();

  const currentUserIsMoOrAdmin = isDoctorOrAdmin(session?.role);
  const activeDoctors = useMemo(
    () =>
      db.users.filter(
        (u) =>
          u.active && (u.role === 'Pegawai Perubatan' || u.role === 'Admin'),
      ),
    [db.users],
  );

  const [doctorUserId, setDoctorUserId] = useState<string>(
    activeDoctors[0]?.id || '',
  );
  const [doctorPassword, setDoctorPassword] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (open) {
      setReason('');
      setDoctorPassword('');
      setError('');
      setVerifying(false);
      if (
        activeDoctors.length > 0 &&
        !activeDoctors.some((u) => u.id === doctorUserId)
      ) {
        setDoctorUserId(activeDoctors[0].id);
      }
    }
  }, [open, activeDoctors, doctorUserId]);

  if (!open || !patient || !evaluation) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      setError('Justifikasi klinikal mestilah sekurang-kurangnya 5 aksara.');
      return;
    }

    if (currentUserIsMoOrAdmin) {
      onConfirm(session?.fullName || 'Pegawai Perubatan', cleanReason);
      return;
    }

    if (!doctorUserId || !doctorPassword) {
      setError(
        'Sila pilih akaun Pegawai Perubatan / Admin dan masukkan kata laluan pengesahan.',
      );
      return;
    }

    setVerifying(true);
    setError('');
    try {
      const verified = await verifyStaffCredentialsViaServer(
        doctorUserId,
        doctorPassword,
        ['Pegawai Perubatan', 'Admin'],
      );
      onConfirm(verified.fullName, cleanReason);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Pengesahan kelayakan Pegawai Perubatan gagal.',
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FFF1F2] text-[#E11D48]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Pengesahan Keselamatan Klinikal (LFT / EKG QTc)
              </h3>
              <p className="text-xs text-slate-500">
                {patient.fullName} ({patient.methadoneId}) · Dos:{' '}
                {patient.activePrescription.doseMg} mg
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {evaluation.alerts
            .filter((a) => a.severity === 'critical')
            .map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-rose-200 bg-[#FFF1F2] p-3 text-xs text-rose-950"
              >
                <p className="font-semibold">{a.title}</p>
                <p className="mt-0.5 text-[11px]">{a.message}</p>
              </div>
            ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {!currentUserIsMoOrAdmin && (
            <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <KeyRound className="h-4 w-4 text-[#0F766E]" />
                <span>Pengesahan Kedua Pegawai Perubatan / Admin</span>
              </div>
              {activeDoctors.length === 0 ? (
                <p className="text-xs text-rose-700">
                  Tiada akaun aktif Pegawai Perubatan / Admin ditemui dalam sistem.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Pegawai Perubatan *
                    </label>
                    <select
                      value={doctorUserId}
                      onChange={(e) => setDoctorUserId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs"
                    >
                      {activeDoctors.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.fullName} ({doc.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Kata Laluan MO / Admin *
                    </label>
                    <input
                      type="password"
                      required
                      value={doctorPassword}
                      onChange={(e) => setDoctorPassword(e.target.value)}
                      placeholder="Kata laluan pengesah..."
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Justifikasi Klinikal MO / Pelan Tindakan (Wajib) *
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              placeholder="cth: Pesakit tiada simptom hepatotoksisiti/sinkope. EKG ulangan telah dipesan hari ini; teruskan dos semasa dengan pemantauan rapi."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={verifying || (!currentUserIsMoOrAdmin && activeDoctors.length === 0)}
              className="whitespace-nowrap rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {verifying
                ? 'Mengesahkan MO...'
                : 'Sahkan & Teruskan Pendispensan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
