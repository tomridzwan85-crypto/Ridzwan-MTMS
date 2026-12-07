import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  KeyRound,
  PackageCheck,
  Printer,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { isPharmacyOrAdmin } from '../../constants/rolesAndPermissions';
import { DBB_MAX_BOTTLES, DBB_MIN_BOTTLES } from '../../constants/sopDefaults';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { verifyStaffCredentialsViaServer } from '../../services/authService';
import { approveDbbBypass, revokeDbbBypass } from '../../services/dbbService';
import type {
  DbbBypassApproval,
  DbbBypassReasonType,
  DbbEligibilityEvaluation,
  Patient,
} from '../../types';
import {
  addDaysToIsoDate,
  formatShortDate,
  getTodayIsoDate,
  isPrescriptionExpired,
} from '../../utils/dateFormatters';
import { StatusBadge } from '../common/StatusBadge';

export interface SlipPreviewPayload {
  bottleCount: number;
  startDate: string;
  endDate: string;
  returnDueDate: string;
  isBypass: boolean;
  bypassReasonType?: DbbBypassReasonType;
  amalanReason?: string;
  evidenceSummary?: string;
  evidenceRefNo?: string;
  pharmacistName?: string;
  pharmacistRegNo?: string;
  verifiedByStaff?: string;
}

interface DbbBypassApprovalPanelProps {
  patient: Patient;
  dbbEval: DbbEligibilityEvaluation;
  onGoToDispense: () => void;
  onOpenSlipPreview: (payload: SlipPreviewPayload) => void;
}

export const DbbBypassApprovalPanel: React.FC<DbbBypassApprovalPanelProps> = ({
  patient,
  dbbEval,
  onGoToDispense,
  onOpenSlipPreview,
}) => {
  const { db, updateDb, setActivePage } = useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  const today = getTodayIsoDate();
  const expired = isPrescriptionExpired(
    patient.activePrescription.expiryDate,
    today,
  );
  const currentUserIsPharmacist = isPharmacyOrAdmin(session?.role);

  const activePharmacists = useMemo(
    () =>
      db.users.filter((u) => u.active && isPharmacyOrAdmin(u.role)),
    [db.users],
  );

  const [reasonType, setReasonType] = useState<DbbBypassReasonType>('TCA');
  const [amalanReason, setAmalanReason] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [evidenceRefNo, setEvidenceRefNo] = useState('');
  const [verifiedByStaff, setVerifiedByStaff] = useState(
    session?.fullName || '',
  );
  const [requestedBottles, setRequestedBottles] = useState<number>(2);
  const [startDate, setStartDate] = useState<string>(
    addDaysToIsoDate(today, 1),
  );
  const [notes, setNotes] = useState('');
  const [bottleReturnAgreed, setBottleReturnAgreed] = useState(false);

  const [pharmacistUserId, setPharmacistUserId] = useState<string>(
    activePharmacists[0]?.id || '',
  );
  const [pharmacistPassword, setPharmacistPassword] = useState('');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (
      activePharmacists.length > 0 &&
      !activePharmacists.some((u) => u.id === pharmacistUserId)
    ) {
      setPharmacistUserId(activePharmacists[0].id);
    }
  }, [activePharmacists, pharmacistUserId]);

  useEffect(() => {
    setVerifiedByStaff(session?.fullName || '');
    setAmalanReason('');
    setEvidenceSummary('');
    setEvidenceRefNo('');
    setNotes('');
    setBottleReturnAgreed(false);
    setPharmacistPassword('');
    setRequestedBottles(2);
    setStartDate(addDaysToIsoDate(getTodayIsoDate(), 1));
  }, [patient.id, session?.fullName]);

  const endDate = addDaysToIsoDate(
    startDate || addDaysToIsoDate(today, 1),
    requestedBottles - 1,
  );
  const returnDueDate = addDaysToIsoDate(endDate, 1);

  const selectedPharmacistObj = currentUserIsPharmacist
    ? db.users.find((u) => u.id === session?.userId)
    : activePharmacists.find((u) => u.id === pharmacistUserId);

  const handleApproveBypass = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    try {
      let verifiedPharmacist:
        | { id: string; fullName: string; mmcOrRegistrationNo?: string }
        | undefined;

      if (!currentUserIsPharmacist) {
        if (!pharmacistUserId || !pharmacistPassword) {
          throw new Error(
            'Sila pilih akaun Pegawai Farmasi bertugas dan masukkan kata laluan pengesahan.',
          );
        }
        const verified = await verifyStaffCredentialsViaServer(
          pharmacistUserId,
          pharmacistPassword,
          ['Pegawai Farmasi', 'Admin'],
        );
        verifiedPharmacist = {
          id: verified.id,
          fullName: verified.fullName,
          mmcOrRegistrationNo: verified.mmcOrRegistrationNo,
        };
      }

      const res = approveDbbBypass(db, session, {
        patientId: patient.id,
        reasonType,
        amalanReason,
        evidenceSummary,
        evidenceReferenceNo: evidenceRefNo,
        evidenceVerifiedByStaff: verifiedByStaff,
        requestedBottles,
        startDate,
        notes,
        bottleReturnSlipAgreed: bottleReturnAgreed,
        verifiedPharmacist,
      });
      updateDb(() => res.db);
      setPharmacistPassword('');
      showToast(
        'success',
        'Bypass Kelulusan DBB Diluluskan & Slip Dijana',
        `${patient.fullName}: ${res.bypassApproval.requestedBottles} botol (${res.bypassApproval.reasonType}) diluluskan oleh ${res.bypassApproval.approvedByPharmacistName}.`,
      );
      onOpenSlipPreview({
        bottleCount: res.bypassApproval.requestedBottles,
        startDate: res.bypassApproval.startDate,
        endDate: res.bypassApproval.endDate,
        returnDueDate: res.bypassApproval.bottleReturnDueDate,
        isBypass: true,
        bypassReasonType: res.bypassApproval.reasonType,
        amalanReason: res.bypassApproval.amalanReason,
        evidenceSummary: res.bypassApproval.evidenceSummary,
        evidenceRefNo: res.bypassApproval.evidenceReferenceNo,
        pharmacistName: res.bypassApproval.approvedByPharmacistName,
        pharmacistRegNo: res.bypassApproval.approvedByPharmacistRegNo,
        verifiedByStaff: res.bypassApproval.evidenceVerifiedByStaff,
      });
    } catch (err) {
      showToast(
        'error',
        'Kelulusan Bypass DBB Disekat',
        err instanceof Error ? err.message : 'Gagal meluluskan Bypass DBB.',
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleRevokeBypass = () => {
    updateDb((prev) => revokeDbbBypass(prev, session, patient.id));
    showToast(
      'info',
      'Bypass DBB Dibatalkan',
      `Kelulusan Bypass DBB untuk ${patient.fullName} telah dibatalkan.`,
    );
  };

  const activeBypass: DbbBypassApproval | null = dbbEval.activeBypass;

  const handlePreviewSlipFromActiveOrDraft = () => {
    if (activeBypass) {
      onOpenSlipPreview({
        bottleCount: activeBypass.requestedBottles,
        startDate: activeBypass.startDate,
        endDate: activeBypass.endDate,
        returnDueDate: activeBypass.bottleReturnDueDate,
        isBypass: true,
        bypassReasonType: activeBypass.reasonType,
        amalanReason: activeBypass.amalanReason,
        evidenceSummary: activeBypass.evidenceSummary,
        evidenceRefNo: activeBypass.evidenceReferenceNo,
        pharmacistName: activeBypass.approvedByPharmacistName,
        pharmacistRegNo: activeBypass.approvedByPharmacistRegNo,
        verifiedByStaff: activeBypass.evidenceVerifiedByStaff,
      });
      return;
    }

    onOpenSlipPreview({
      bottleCount: requestedBottles,
      startDate,
      endDate,
      returnDueDate,
      isBypass: true,
      bypassReasonType: reasonType,
      amalanReason: amalanReason.trim() || undefined,
      evidenceSummary:
        evidenceSummary.trim() ||
        `Bukti ${reasonType} ditunjukkan kepada petugas`,
      evidenceRefNo: evidenceRefNo.trim() || undefined,
      pharmacistName:
        selectedPharmacistObj?.fullName ||
        (currentUserIsPharmacist ? session?.fullName : 'Pegawai Farmasi Bertugas'),
      pharmacistRegNo: selectedPharmacistObj?.mmcOrRegistrationNo,
      verifiedByStaff: verifiedByStaff.trim() || session?.fullName,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/50 px-4 py-3 text-xs text-slate-800">
        <div className="flex items-center gap-2 font-semibold text-[#0F766E]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Bypass DBB · Keizinan Pegawai Farmasi · Min {DBB_MIN_BOTTLES} – Maks{' '}
            {DBB_MAX_BOTTLES} Botol
          </span>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('reference')}
          className="font-medium text-[#0F766E] hover:underline"
        >
          Rujuk SOP DBB &amp; Bypass
        </button>
      </div>

      {expired && (
        <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] p-4 text-rose-950">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
            <div>
              <p className="text-sm font-semibold">
                Bypass DBB disekat — Preskripsi pesakit telah tamat tempoh.
              </p>
              <p className="mt-1 text-xs text-rose-800">
                Tarikh tamat preskripsi:{' '}
                <span className="font-mono-tabular font-semibold">
                  {formatShortDate(patient.activePrescription.expiryDate)}
                </span>
                . Perbaharui preskripsi dahulu sebelum memohon Bypass DBB.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Kad Status Jika Bypass DBB Aktif */}
      {activeBypass && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                <span className="text-sm font-semibold text-emerald-950">
                  Bypass DBB Aktif &amp; Sedia Untuk Pendispensan
                </span>
                <StatusBadge
                  tone="success"
                  label={`${activeBypass.reasonType} · ${activeBypass.requestedBottles} Botol`}
                />
              </div>
              <p className="text-xs text-emerald-900">
                Alasan Amalan: <strong>{activeBypass.amalanReason}</strong> · Bukti:{' '}
                <strong>{activeBypass.evidenceSummary}</strong>
                {activeBypass.evidenceReferenceNo
                  ? ` (No. Ruj: ${activeBypass.evidenceReferenceNo})`
                  : ''}{' '}
                · Disemak oleh: {activeBypass.evidenceVerifiedByStaff}
              </p>
              <p className="font-mono-tabular text-[11px] text-emerald-800">
                Tempoh: {formatShortDate(activeBypass.startDate)} –{' '}
                {formatShortDate(activeBypass.endDate)} · Wajib pulang semua{' '}
                {activeBypass.requestedBottles} botol pada{' '}
                <strong>{formatShortDate(activeBypass.bottleReturnDueDate)}</strong>{' '}
                · Keizinan PF: <strong>{activeBypass.approvedByPharmacistName}</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePreviewSlipFromActiveOrDraft}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Pratonton &amp; Cetak Slip Botol</span>
              </button>
              <button
                type="button"
                onClick={onGoToDispense}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <PackageCheck className="h-3.5 w-3.5" />
                <span>Terus ke Pendispensan DBB</span>
              </button>
              <button
                type="button"
                onClick={handleRevokeBypass}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Batal Bypass</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Borang Permohonan & Pengesahan Pegawai Farmasi */}
      <form
        onSubmit={handleApproveBypass}
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-[#0F766E]" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Permohonan &amp; Keizinan Bypass DBB
            </h3>
          </div>
          <button
            type="button"
            onClick={handlePreviewSlipFromActiveOrDraft}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Slip Pemulangan Botol</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Kategori Sebab Permohonan Bypass *
            </label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(['TCA', 'Perjalanan Mendesak', 'Perkara Peribadi'] as DbbBypassReasonType[]).map(
                (type) => (
                  <button
                    key={type}
                    type="button"
                    disabled={expired}
                    onClick={() => setReasonType(type)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      reasonType === type
                        ? 'border-[#0F766E] bg-teal-50 text-[#0F766E]'
                        : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {type === 'TCA'
                      ? 'TCA Rasmi'
                      : type === 'Perjalanan Mendesak'
                        ? 'Perjalanan Mendesak'
                        : 'Perkara Peribadi'}
                  </button>
                ),
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Bilangan Botol DBB Dimohon (Min 1 – Maks 6 Botol) *
            </label>
            <div className="mt-1.5 grid grid-cols-6 gap-1.5">
              {[1, 2, 3, 4, 5, 6].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  disabled={expired}
                  onClick={() => setRequestedBottles(cnt)}
                  className={`rounded-lg border py-2 text-center font-mono-tabular text-xs font-semibold transition-colors ${
                    requestedBottles === cnt
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cnt} Btl
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Input Alasan &ldquo;Amalan&rdquo; (Wajib) *
          </label>
          <input
            type="text"
            required
            disabled={expired}
            value={amalanReason}
            onChange={(e) => setAmalanReason(e.target.value)}
            placeholder="cth: Amalan klinikal farmasi — pesakit stabil, patuh rawatan & telah mengemukakan bukti sah."
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none disabled:bg-slate-50"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Ringkasan Bukti Yang Ditunjukkan Kepada Petugas *
          </label>
          <textarea
            rows={2}
            required
            disabled={expired}
            value={evidenceSummary}
            onChange={(e) => setEvidenceSummary(e.target.value)}
            placeholder={
              reasonType === 'TCA'
                ? 'cth: Pesakit menunjukkan kad temujanji Klinik Pakar Ortopedik Hospital Melaka / surat panggilan agensi AADK.'
                : reasonType === 'Perjalanan Mendesak'
                  ? 'cth: Pesakit menunjukkan tiket penerbangan / surat kecemasan keluarga di luar negeri.'
                  : 'cth: Pesakit menunjukkan dokumen sokongan urusan peribadi rasmi.'
            }
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none disabled:bg-slate-50"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              No. Rujukan Dokumen Bukti (Pilihan)
            </label>
            <input
              type="text"
              disabled={expired}
              value={evidenceRefNo}
              onChange={(e) => setEvidenceRefNo(e.target.value)}
              placeholder="cth: HM/TCA/2026-102"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Nama Petugas Yang Menyemak Bukti *
            </label>
            <input
              type="text"
              required
              disabled={expired}
              value={verifiedByStaff}
              onChange={(e) => setVerifiedByStaff(e.target.value)}
              placeholder="cth: Aisyah binti Rahman (PPP)"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Tarikh Mula Bekalan Bypass *
            </label>
            <input
              type="date"
              required
              disabled={expired}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular disabled:bg-slate-50"
            />
            <p className="mt-1 font-mono-tabular text-[11px] text-slate-500">
              Liputan: {formatShortDate(startDate)}–{formatShortDate(endDate)} · Pulang botol:{' '}
              <strong className="text-rose-700">
                {formatShortDate(returnDueDate)}
              </strong>
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Catatan Klinikal / Farmasi Tambahan (Pilihan)
          </label>
          <input
            type="text"
            disabled={expired}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="cth: Pesakit dinasihatkan pulang semua botol kosong pada hari hadir berikutnya."
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>

        {/* Persetujuan Slip Pemulangan Botol */}
        <label className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 text-xs font-medium text-slate-800">
          <input
            type="checkbox"
            disabled={expired}
            checked={bottleReturnAgreed}
            onChange={(e) => setBottleReturnAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E]"
          />
          <span>
            Pesakit bersetuju dengan{' '}
            <strong>
              Slip Persetujuan Mengembalikan Botol Yang Telah Dibekalkan
            </strong>{' '}
            dan berjanji memulangkan kesemua{' '}
            <strong className="font-mono-tabular">{requestedBottles} botol</strong>{' '}
            kosong pada atau sebelum{' '}
            <strong className="font-mono-tabular">
              {formatShortDate(returnDueDate)}
            </strong>
            .
          </span>
        </label>

        {/* Seksyen Pengesahan Mandatori Pegawai Farmasi */}
        <div className="rounded-xl border border-[#E2E8F0] bg-slate-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-[#0F766E]" />
              <span>
                Keizinan Mandatori Pegawai Farmasi Bertugas (Sekatan Undang-Undang)
              </span>
            </div>
            <StatusBadge
              tone={currentUserIsPharmacist ? 'success' : 'warning'}
              label={
                currentUserIsPharmacist
                  ? `Log Masuk: ${session?.role} (${session?.fullName})`
                  : `Peranan Semasa: ${session?.role || '—'} · Perlu Pengesahan Pegawai Farmasi / Admin`
              }
            />
          </div>

          {currentUserIsPharmacist ? (
            <p className="text-xs text-emerald-800">
              Anda sedang log masuk sebagai <strong>{session?.role}</strong> ({session?.fullName}). Kelulusan Bypass DBB boleh disahkan terus oleh anda.
            </p>
          ) : activePharmacists.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-[#FFF1F2] p-3 text-xs text-rose-900">
              <span>
                Tiada akaun aktif <strong>Pegawai Farmasi</strong> ditemui dalam sistem. Sila daftar atau aktifkan akaun Pegawai Farmasi di Tetapan Sistem (atau muatkan Data Demo).
              </span>
              <button
                type="button"
                onClick={() => setActivePage('settings')}
                className="whitespace-nowrap rounded-lg bg-[#E11D48] px-3 py-1.5 font-medium text-white hover:bg-rose-700"
              >
                Buka Tetapan Sistem
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Pilih Pegawai Farmasi Bertugas *
                </label>
                <select
                  disabled={expired}
                  value={pharmacistUserId}
                  onChange={(e) => setPharmacistUserId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                >
                  {activePharmacists.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.username}
                      {u.mmcOrRegistrationNo ? ` · ${u.mmcOrRegistrationNo}` : ''})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Kata Laluan Pengesahan Pegawai Farmasi *
                </label>
                <input
                  type="password"
                  required
                  disabled={expired}
                  value={pharmacistPassword}
                  onChange={(e) => setPharmacistPassword(e.target.value)}
                  placeholder="Masukkan kata laluan Pegawai Farmasi..."
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
          <button
            type="button"
            onClick={() => setActivePage('reference')}
            className="text-xs font-medium text-[#0F766E] hover:underline"
          >
            Rujuk SOP &amp; Log Audit
          </button>
          <button
            type="submit"
            disabled={
              verifying ||
              expired ||
              (!currentUserIsPharmacist && activePharmacists.length === 0)
            }
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {verifying
                ? 'Mengesahkan Pegawai Farmasi...'
                : 'Luluskan Bypass & Jana Slip'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
