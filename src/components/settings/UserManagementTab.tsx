import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  KeyRound,
  Lock,
  Plus,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { USER_ROLES } from '../../constants/rolesAndPermissions';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiClient } from '../../services/apiClient';
import { createStaffUser, updateStaffUser } from '../../services/authService';
import type {
  AccountRequestType,
  MtmsDatabase,
  StaffAccountRequest,
  StaffUser,
  UserRole,
} from '../../types';
import { formatTimestampMY } from '../../utils/dateFormatters';
import { PasswordPolicyChecklist } from '../auth/PasswordPolicyChecklist';
import { ProfessionalRegistrationField } from '../auth/ProfessionalRegistrationField';
import { StatusBadge } from '../common/StatusBadge';

const REQUEST_TYPE_LABELS: Record<AccountRequestType, string> = {
  registration: 'Pendaftaran Pengguna Baru',
  reset_password: 'Reset Kata Laluan',
  reset_username: 'Reset Nama Pengguna',
  reset_both: 'Reset Kata Laluan & Username',
};

function isLockedAdmin(user: StaffUser | null | undefined): boolean {
  return Boolean(
    user &&
      (user.id === 'usr_admin_primary' ||
        user.username.toLowerCase() === 'admin' ||
        user.credentialsLocked),
  );
}

export const UserManagementTab: React.FC = () => {
  const { db, updateDb, replaceDb, refreshFromServer, openReports } =
    useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  // Administrator Task queue state
  const [adminNotesById, setAdminNotesById] = useState<Record<string, string>>(
    {},
  );
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  // Direct Admin user creation/edit form state
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('PPP / Jururawat');
  const [regNo, setRegNo] = useState('');
  const [password, setPassword] = useState('');
  const [active, setActive] = useState(true);

  const pendingRequests = useMemo(
    () =>
      (db.staffAccountRequests || []).filter(
        (r) => r.status === 'Menunggu Kelulusan',
      ),
    [db.staffAccountRequests],
  );

  const handleResolveRequest = async (
    req: StaffAccountRequest,
    decision: 'approve' | 'reject',
  ) => {
    const note = (adminNotesById[req.id] || '').trim();
    if (decision === 'reject' && !note) {
      showToast(
        'warning',
        'Catatan Penolakan Diperlukan',
        'Sila nyatakan sebab penolakan ringkas sebelum menolak permohonan.',
      );
      return;
    }

    setResolvingId(req.id);
    try {
      const res = await apiClient.post<{
        ok: boolean;
        db: MtmsDatabase;
        serverRevision: number;
      }>(`/admin/account-requests/${req.id}/resolve`, {
        decision,
        adminNote: note || undefined,
      });

      replaceDb(res.db, {
        fromServer: true,
        revision: res.serverRevision,
      });
      setAdminNotesById((prev) => {
        const next = { ...prev };
        delete next[req.id];
        return next;
      });
      await refreshFromServer().catch(() => undefined);
    } catch (err) {
      showToast(
        'error',
        'Gagal Memproses Permohonan',
        err instanceof Error
          ? err.message
          : 'Ralat berlaku semasa mengemas kini Administrator Task.',
      );
    } finally {
      setResolvingId(null);
    }
  };

  const openCreate = () => {
    setEditingUser(null);
    setUsername('');
    setFullName('');
    setRole('PPP / Jururawat');
    setRegNo('');
    setPassword('');
    setActive(true);
    setShowForm(true);
  };

  const openEdit = (user: StaffUser) => {
    setEditingUser(user);
    setUsername(user.username);
    setFullName(user.fullName);
    setRole(user.role);
    setRegNo(
      user.mmcOrRegistrationNo ||
        user.medicalOfficerRegNo ||
        user.pharmacistRegNo ||
        user.assistantMedicalOfficerRegNo ||
        '',
    );
    setPassword('');
    setActive(user.active);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingUser) {
        const lockedAdmin = isLockedAdmin(editingUser);
        updateDb((prev) =>
          updateStaffUser(prev, session, editingUser.id, {
            fullName,
            role: lockedAdmin ? 'Admin' : role,
            mmcOrRegistrationNo: regNo,
            active: lockedAdmin ? true : active,
            newPassword: lockedAdmin ? undefined : password.trim() || undefined,
          }),
        );
        showToast(
          'success',
          'Pengguna Dikemaskini',
          `Akaun ${editingUser.username} berjaya dikemaskini.`,
        );
      } else {
        updateDb((prev) =>
          createStaffUser(prev, session, {
            username,
            fullName,
            role,
            mmcOrRegistrationNo: regNo,
            password,
          }),
        );
        showToast(
          'success',
          'Pengguna Baru Dicipta',
          `Akaun ${username} telah diaktifkan.`,
        );
      }
      setShowForm(false);
    } catch (err) {
      showToast(
        'error',
        'Ralat Pengurusan Staf',
        err instanceof Error ? err.message : 'Gagal menyimpan pengguna.',
      );
    }
  };

  const toggleStatus = (user: StaffUser) => {
    try {
      updateDb((prev) =>
        updateStaffUser(prev, session, user.id, {
          fullName: user.fullName,
          role: user.role,
          mmcOrRegistrationNo: user.mmcOrRegistrationNo,
          active: !user.active,
        }),
      );
      showToast(
        'info',
        'Status Akaun Ditukar',
        `${user.fullName} kini ${!user.active ? 'Aktif' : 'Tidak Aktif'}.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Tindakan Disekat',
        err instanceof Error ? err.message : 'Gagal menukar status.',
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* ADMINISTRATOR TASK: KELULUSAN PENDAFTARAN & RESET AKAUN */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] p-5">
          <div className="flex items-start gap-2.5">
            <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Administrator Task — Kelulusan Akaun &amp; Reset Akses
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Notifikasi tugas dipadam automatik selepas diluluskan atau ditolak; rekod penuh dikekalkan dalam Log Audit.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={pendingRequests.length > 0 ? 'warning' : 'success'}
              label={
                pendingRequests.length > 0
                  ? `${pendingRequests.length} Menunggu Tindakan`
                  : 'Semua Selesai'
              }
            />
            <button
              type="button"
              onClick={() => openReports('audit')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileText className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Sejarah di Log Audit</span>
            </button>
          </div>
        </div>

        {pendingRequests.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <Clock className="mx-auto h-6 w-6 text-slate-300" />
            <p className="mt-2 text-xs font-medium text-slate-600">
              Tiada permohonan akaun atau reset akses yang menunggu tindakan.
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Permohonan baharu dari skrin Log Masuk akan muncul di sini, manakala rekod yang telah selesai dipindahkan ke Log Audit.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {pendingRequests.map((req) => {
              const isBusy = resolvingId === req.id;
              return (
                <div
                  key={req.id}
                  className="flex flex-col gap-3 p-5 lg:flex-row lg:items-start lg:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-tabular font-bold text-[#0F766E]">
                        {req.requestCode}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-semibold text-slate-900">
                        {REQUEST_TYPE_LABELS[req.requestType]}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <StatusBadge tone="warning" label={req.status} />
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        {formatTimestampMY(req.submittedAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                      <span>
                        Nama Penuh:{' '}
                        <strong className="text-slate-900">{req.fullName}</strong>
                      </span>
                      <span>
                        Peranan:{' '}
                        <strong className="text-slate-900">{req.role}</strong>
                      </span>
                      <span>
                        {req.registrationLabel}:{' '}
                        <strong className="font-mono-tabular text-slate-900">
                          {req.registrationNo}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {req.requestType === 'registration' && (
                        <span>
                          Nama Pengguna Dipohon:{' '}
                          <strong className="font-mono-tabular text-slate-900">
                            {req.requestedUsername}
                          </strong>
                        </span>
                      )}
                      {req.requestType !== 'registration' && (
                        <>
                          <span>
                            ID Semasa:{' '}
                            <strong className="font-mono-tabular text-slate-900">
                              {req.currentUsername}
                            </strong>
                          </span>
                          {req.proposedUsername && (
                            <span>
                              Cadangan ID Baharu:{' '}
                              <strong className="font-mono-tabular text-[#0F766E]">
                                {req.proposedUsername}
                              </strong>
                            </span>
                          )}
                        </>
                      )}
                      {req.hasProposedPassword && (
                        <span className="text-slate-600">
                          Kata Laluan Baharu:{' '}
                          <span className="font-medium text-slate-800">
                            Disulitkan pada pelayan (mematuhi polisi 6–12 aksara)
                          </span>
                        </span>
                      )}
                    </div>

                    {req.reasonNotes && (
                      <p className="text-xs text-slate-500">
                        Catatan Pemohon: {req.reasonNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:w-[390px] shrink-0">
                    <input
                      type="text"
                      value={adminNotesById[req.id] || ''}
                      onChange={(e) =>
                        setAdminNotesById((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                      placeholder="Catatan Admin (wajib jika tolak)"
                      className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResolveRequest(req, 'approve')}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Luluskan</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResolveRequest(req, 'reject')}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#E11D48] transition-colors hover:bg-rose-50 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PENGURUSAN AKAUN STAF AKTIF */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Senarai Akaun Staf &amp; Peranan RBAC
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Urus akses Admin, Pegawai Perubatan, Pegawai Farmasi dan PPP / Jururawat.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Staf</span>
        </button>
      </div>

      {showForm && (() => {
        const lockedAdminEdit = isLockedAdmin(editingUser);
        return (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900">
                {editingUser
                  ? `Sunting Akaun: ${editingUser.username}`
                  : 'Daftar Akaun Staf Baru'}
              </h4>
              {lockedAdminEdit && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                  <span>Kelayakan Kekal &amp; Dikunci</span>
                </span>
              )}
            </div>

            {lockedAdminEdit && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <p>
                  Akaun Pentadbir Utama (<span className="font-mono-tabular font-semibold">admin</span>) dikunci secara kekal. Nama pengguna, kata laluan, peranan, dan status aktif tidak boleh diubah atau direset.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nama Pengguna (Username) *
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingUser)}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nama Penuh &amp; Gelaran *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Peranan RBAC *
                </label>
                <select
                  value={lockedAdminEdit ? 'Admin' : role}
                  disabled={lockedAdminEdit}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-500"
                >
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <ProfessionalRegistrationField
                role={lockedAdminEdit ? 'Admin' : role}
                value={regNo}
                onChange={setRegNo}
                required={false}
                compact
                showHelperText={false}
              />
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {lockedAdminEdit
                    ? 'Kata Laluan (Dikunci Kekal)'
                    : editingUser
                      ? 'Kata Laluan Baru (Kosongkan jika kekal)'
                      : 'Kata Laluan (6–12 Aksara) *'}
                </label>
                <input
                  type="password"
                  required={!editingUser && !lockedAdminEdit}
                  disabled={lockedAdminEdit}
                  maxLength={12}
                  placeholder={lockedAdminEdit ? 'Dikunci secara kekal' : undefined}
                  value={lockedAdminEdit ? '' : password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
              {editingUser && (
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={lockedAdminEdit ? true : active}
                      disabled={lockedAdminEdit}
                      onChange={(e) => setActive(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#0F766E] disabled:opacity-60"
                    />
                    <span>Akaun Aktif</span>
                  </label>
                </div>
              )}
            </div>

            {!lockedAdminEdit && (!editingUser || password.length > 0) && (
              <PasswordPolicyChecklist password={password} />
            )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
            >
              Simpan Pengguna
            </button>
          </div>
        </form>
        );
      })()}

      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Pengguna</th>
              <th className="px-4 py-3 font-medium">Nama Penuh</th>
              <th className="px-4 py-3 font-medium">Peranan</th>
              <th className="px-4 py-3 font-medium">No. Pendaftaran</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Tindakan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {db.users.map((u) => {
              const displayReg =
                u.mmcOrRegistrationNo ||
                u.medicalOfficerRegNo ||
                u.pharmacistRegNo ||
                u.assistantMedicalOfficerRegNo ||
                '—';
              const lockedAdmin = isLockedAdmin(u);
              return (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono-tabular font-medium text-slate-900">
                    <div className="flex items-center gap-1.5">
                      <span>{u.username}</span>
                      {lockedAdmin && (
                        <span
                          title="Username & kata laluan dikunci secara kekal"
                          className="inline-flex items-center gap-1 text-[11px] font-sans font-normal text-amber-700"
                        >
                          <Lock className="h-3 w-3 text-amber-600" />
                          <span>Dikunci Kekal</span>
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-800">{u.fullName}</td>
                  <td className="px-4 py-3 text-slate-700">{u.role}</td>
                  <td className="px-4 py-3 font-mono-tabular text-slate-500">
                    {displayReg}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      tone={u.active ? 'success' : 'danger'}
                      label={u.active ? 'Aktif' : 'Dinyahaktif'}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <KeyRound className="h-3 w-3" />
                        <span>{lockedAdmin ? 'Sunting Profil' : 'Sunting / Reset'}</span>
                      </button>
                      {!lockedAdmin && (
                        <button
                          type="button"
                          onClick={() => toggleStatus(u)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {u.active ? (
                            <>
                              <UserX className="h-3 w-3 text-rose-600" />
                              <span>Nyahaktif</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3 text-emerald-600" />
                              <span>Aktifkan</span>
                            </>
                          )}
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
    </div>
  );
};
