import React, { useMemo, useState } from 'react';
import { Edit3, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { PatientDetailDrawer } from '../components/patients/PatientDetailDrawer';
import { PatientFormModal } from '../components/patients/PatientFormModal';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import { useToast } from '../hooks/useToast';
import {
  deletePatient,
  resolvePatientFileNo,
  resolvePrescriptionSerialNo,
  upsertPatient,
} from '../services/patientService';
import type { Patient } from '../types';
import { formatShortDate } from '../utils/dateFormatters';
import { getPatientAttentionFlags } from '../utils/sopGuardrails';
import { resolvePatientDbbCycleBottles } from '../utils/treatmentCalendar';

export const PatientRegistryPage: React.FC = () => {
  const { db, updateDb } = useAppContext();
  const { session, permissions } = useAuth();
  const { sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [filterFlag, setFilterFlag] = useState<
    'all' | 'aktif' | 'perhatian' | 'ekg' | 'lain'
  >('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [drawerPatient, setDrawerPatient] = useState<Patient | null>(null);
  const [deletingPatient, setDeletingPatient] = useState<Patient | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qCompact = q.replace(/[-\s]/g, '');
    return db.patients.filter((p) => {
      const matchesSearch =
        !q ||
        p.methadoneId.toLowerCase().includes(q) ||
        resolvePatientFileNo(p).toLowerCase().includes(q) ||
        resolvePrescriptionSerialNo(p).toLowerCase().includes(q) ||
        p.icNumber.toLowerCase().includes(q) ||
        (qCompact.length > 0 &&
          p.icNumber.toLowerCase().replace(/[-\s]/g, '').includes(qCompact)) ||
        p.fullName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        (qCompact.length > 0 &&
          p.phone.toLowerCase().replace(/[-\s]/g, '').includes(qCompact));
      if (!matchesSearch) return false;

      const flags = getPatientAttentionFlags(
        p,
        db.dispensingRecords,
        sopConfig.ekgThresholdMg,
      );
      if (filterFlag === 'aktif') return p.status === 'Aktif';
      if (filterFlag === 'perhatian') return flags.needsAttention;
      if (filterFlag === 'ekg') return flags.requiresAnnualEkg;
      if (filterFlag === 'lain') return p.status !== 'Aktif';
      return true;
    });
  }, [db.patients, db.dispensingRecords, sopConfig.ekgThresholdMg, query, filterFlag]);

  const handleSavePatient = (formData: Parameters<typeof upsertPatient>[2]) => {
    try {
      const res = upsertPatient(db, session, formData);
      updateDb(() => res.db);
      setModalOpen(false);
      setEditingPatient(null);
      if (drawerPatient?.id === res.patient.id) {
        setDrawerPatient(res.patient);
      }
      showToast(
        'success',
        formData.id ? 'Profil Pesakit Dikemaskini' : 'Pesakit Baru Didaftarkan',
        `${res.patient.fullName} (${res.patient.methadoneId})`,
      );
    } catch (err) {
      showToast(
        'error',
        'Ralat Pendaftaran',
        err instanceof Error ? err.message : 'Gagal menyimpan rekod pesakit.',
      );
    }
  };

  const handleConfirmDelete = () => {
    if (!deletingPatient) return;
    try {
      const res = deletePatient(db, session, deletingPatient.id);
      updateDb(() => res.db);
      if (drawerPatient?.id === deletingPatient.id) {
        setDrawerPatient(null);
      }
      setDeletingPatient(null);
      showToast(
        'success',
        'Rekod Pesakit Dipadam',
        `${res.deletedPatient.fullName} (${res.deletedPatient.methadoneId}) telah dikeluarkan daripada daftar.`,
      );
    } catch (err) {
      setDeletingPatient(null);
      showToast(
        'error',
        'Tidak Boleh Dipadam',
        err instanceof Error ? err.message : 'Gagal memadam rekod pesakit.',
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari ID, No. KP, Nama atau Telefon..."
              className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'aktif', label: 'Aktif' },
              { id: 'perhatian', label: 'Perhatian' },
              { id: 'ekg', label: 'Wajib EKG' },
              { id: 'lain', label: 'Tamat/Lain' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setFilterFlag(
                    tab.id as 'all' | 'aktif' | 'perhatian' | 'ekg' | 'lain',
                  )
                }
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  filterFlag === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {permissions.canRegisterPatient && (
          <button
            type="button"
            onClick={() => {
              setEditingPatient(null);
              setModalOpen(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <Plus className="h-4 w-4" />
            <span>Daftar Pesakit</span>
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Tiada Rekod Pesakit Ditemui"
          description="Tiada pesakit sepadan dengan carian atau penapis semasa. Daftar pesakit baru untuk bermula."
          actionLabel={
            permissions.canRegisterPatient ? 'Daftar Pesakit Baru' : undefined
          }
          onAction={
            permissions.canRegisterPatient
              ? () => {
                  setEditingPatient(null);
                  setModalOpen(true);
                }
              : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">ID Methadone</th>
                <th className="px-4 py-3 font-medium">Nama Penuh &amp; KP</th>
                <th className="px-4 py-3 font-medium">Fasa</th>
                <th className="px-4 py-3 font-medium text-right">Dos</th>
                <th className="px-4 py-3 font-medium">Tamat Preskripsi</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => {
                const flags = getPatientAttentionFlags(
                  p,
                  db.dispensingRecords,
                  sopConfig.ekgThresholdMg,
                );
                return (
                  <tr
                    key={p.id}
                    onClick={() => setDrawerPatient(p)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-mono-tabular">
                      <p className="font-semibold text-[#0F766E]">
                        {resolvePatientFileNo(p)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {resolvePrescriptionSerialNo(p)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.fullName}</p>
                      <p className="font-mono-tabular text-[11px] text-slate-500">
                        {p.icNumber}
                        {p.phone ? ` · ${p.phone}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <p className="font-medium text-slate-800">{p.phase}</p>
                      <p className="text-[11px] text-[#0F766E]">
                        {p.defaultRegimen === 'DOT & DBB (1-6 Botol)'
                          ? `DOT & DBB (${resolvePatientDbbCycleBottles(p)} btl)`
                          : p.defaultRegimen || 'DOT'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900">
                      {p.activePrescription.doseMg} mg
                    </td>
                    <td
                      className={`px-4 py-3 font-mono-tabular ${
                        flags.expired ? 'font-semibold text-rose-700' : 'text-slate-700'
                      }`}
                    >
                      {formatShortDate(p.activePrescription.expiryDate)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge
                          tone={p.status === 'Aktif' ? 'success' : 'neutral'}
                          label={p.status}
                        />
                        {flags.requiresAnnualEkg && (
                          <StatusBadge tone="info" label="Wajib EKG" />
                        )}
                        {flags.expired && (
                          <StatusBadge tone="danger" label="Preskripsi Tamat" />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDrawerPatient(p);
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Lihat</span>
                        </button>
                        {permissions.canRegisterPatient && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingPatient(p);
                              setModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Sunting</span>
                          </button>
                        )}
                        {permissions.canDeletePatient && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingPatient(p);
                            }}
                            aria-label={`Padam ${p.fullName}`}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <PatientFormModal
        open={modalOpen}
        editingPatient={editingPatient}
        onClose={() => {
          setModalOpen(false);
          setEditingPatient(null);
        }}
        onSubmit={handleSavePatient}
      />

      <PatientDetailDrawer
        patient={drawerPatient}
        onClose={() => setDrawerPatient(null)}
        onEditPatient={
          permissions.canRegisterPatient
            ? (p) => {
                setEditingPatient(p);
                setModalOpen(true);
              }
            : undefined
        }
        onDeletePatient={
          permissions.canDeletePatient
            ? (p) => {
                setDeletingPatient(p);
              }
            : undefined
        }
      />

      <ConfirmModal
        open={Boolean(deletingPatient)}
        title="Padam Rekod Pesakit?"
        description={
          deletingPatient
            ? `Adakah anda pasti ingin memadam rekod ${deletingPatient.fullName} (${deletingPatient.methadoneId})? Tindakan ini tidak boleh dibatalkan dan hanya dibenarkan untuk rekod tanpa sejarah pendispensan DOT/DBB.`
            : ''
        }
        confirmLabel="Ya, Padam Rekod"
        cancelLabel="Batal"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingPatient(null)}
      />
    </div>
  );
};
