import React, { useState } from 'react';
import { KeyRound, Plus, UserCheck, UserX } from 'lucide-react';
import { USER_ROLES } from '../../constants/rolesAndPermissions';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { createStaffUser, updateStaffUser } from '../../services/authService';
import type { StaffUser, UserRole } from '../../types';
import { StatusBadge } from '../common/StatusBadge';

export const UserManagementTab: React.FC = () => {
  const { db, updateDb } = useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('PPP / Jururawat');
  const [regNo, setRegNo] = useState('');
  const [password, setPassword] = useState('');
  const [active, setActive] = useState(true);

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
    setRegNo(user.mmcOrRegistrationNo || '');
    setPassword('');
    setActive(user.active);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingUser) {
        updateDb((prev) =>
          updateStaffUser(prev, session, editingUser.id, {
            fullName,
            role,
            mmcOrRegistrationNo: regNo,
            active,
            newPassword: password.trim() || undefined,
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Pengurusan Akaun Staf &amp; Peranan RBAC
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

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
        >
          <h4 className="text-sm font-semibold text-slate-900">
            {editingUser
              ? `Sunting Akaun: ${editingUser.username}`
              : 'Daftar Akaun Staf Baru'}
          </h4>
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
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-slate-50"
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
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. Pendaftaran (MMC / LFM / LJM)
              </label>
              <input
                type="text"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                {editingUser
                  ? 'Kata Laluan Baru (Kosongkan jika kekal)'
                  : 'Kata Laluan *'}
              </label>
              <input
                type="password"
                required={!editingUser}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            {editingUser && (
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                  />
                  <span>Akaun Aktif</span>
                </label>
              </div>
            )}
          </div>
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
      )}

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
            {db.users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-mono-tabular font-medium text-slate-900">
                  {u.username}
                </td>
                <td className="px-4 py-3 text-slate-800">{u.fullName}</td>
                <td className="px-4 py-3 text-slate-700">{u.role}</td>
                <td className="px-4 py-3 font-mono-tabular text-slate-500">
                  {u.mmcOrRegistrationNo || '—'}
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
                      className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <KeyRound className="h-3 w-3" />
                      <span>Sunting / Reset</span>
                    </button>
                    {u.username !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => toggleStatus(u)}
                        className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
