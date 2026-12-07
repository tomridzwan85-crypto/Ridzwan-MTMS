import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  HelpCircle,
  KeyRound,
  PackageCheck,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { StatusBadge } from '../components/common/StatusBadge';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import { useToast } from '../hooks/useToast';
import {
  resolveAdminReferral,
  submitAdminReferral,
} from '../services/referenceService';
import type { AdminReferralCategory, AppPageId } from '../types';
import { formatTimestampMY } from '../utils/dateFormatters';
import { CALENDAR_CATEGORY_META } from '../utils/treatmentCalendar';

type ReferenceTab = 'workflow' | 'panduan' | 'sop' | 'admin';
type GuideScope = 'semua' | 'dot_dbb' | 'klinikal' | 'stok_laporan';

const REFERRAL_CATEGORIES: AdminReferralCategory[] = [
  'Akses & Kata Laluan',
  'Konfigurasi SOP & Had Dos',
  'Pembetulan Lejar & Stok',
  'Rekod Pesakit & DBB',
  'Teknikal & Sandaran',
];

const WORKFLOW_STAGES: {
  step: string;
  title: string;
  roleOwner: string;
  items: {
    code: string;
    name: string;
    summary: string;
    page: AppPageId;
    icon: React.ReactNode;
  }[];
}[] = [
  {
    step: '01',
    title: 'Pendaftaran & Penilaian',
    roleOwner: 'Pegawai Perubatan / PPP',
    items: [
      {
        code: '2.1',
        name: 'Daftar & Profil Pesakit',
        summary: 'Jana ID MTM, rekod demografi, DSM-5, persetujuan dan preskripsi.',
        page: 'patients',
        icon: <Users className="h-4 w-4 text-[#0F766E]" />,
      },
      {
        code: '2.2',
        name: 'Saringan, Makmal & MO',
        summary: 'Urin 5-strip, LFT, serologi HIV/Hep/RPR, saringan TB, EKG dan susulan MO.',
        page: 'screening',
        icon: <Activity className="h-4 w-4 text-[#4F46E5]" />,
      },
    ],
  },
  {
    step: '02',
    title: 'Pendispensan Harian & DBB',
    roleOwner: 'Pegawai Farmasi / PPP',
    items: [
      {
        code: '1.1',
        name: 'Kalendar Rawatan Bulanan',
        summary: 'Pantau jumlah pesakit harian mengikut kategori DOT, DBB, Split Dose dan TCA.',
        page: 'dashboard',
        icon: <CalendarDays className="h-4 w-4 text-[#0F766E]" />,
      },
      {
        code: '1.2',
        name: 'Kaunter Dispensi Bersepadu',
        summary: 'Pendispensan harian (DOT, DOT & DBB 1–6 Botol, Split Dose, TCA) dan amaran dos tertinggal.',
        page: 'dispensi',
        icon: <ClipboardCheck className="h-4 w-4 text-[#0F766E]" />,
      },
    ],
  },
  {
    step: '03',
    title: 'Kelayakan & Bypass DBB',
    roleOwner: 'Pegawai Perubatan / Farmasi',
    items: [
      {
        code: '1.2',
        name: 'Lampiran 12, 13 & Label Racun',
        summary: 'Penilaian 90 hari / 3 urin, Bypass Farmasi, Slip Pemulangan Botol & Label Akta Racun 1952 di Kaunter Dispensi.',
        page: 'dispensi',
        icon: <PackageCheck className="h-4 w-4 text-[#1D4ED8]" />,
      },
    ],
  },
  {
    step: '04',
    title: 'Kawalan Stok Psikotropik',
    roleOwner: 'Pegawai Farmasi',
    items: [
      {
        code: '3.1',
        name: 'Lejar Psikotropik (Lamp. 22)',
        summary: 'Stok masuk dakwat merah, pengeluaran dakwat hitam dan Check & Found harian.',
        page: 'ledger',
        icon: <BookOpen className="h-4 w-4 text-[#B45309]" />,
      },
    ],
  },
  {
    step: '05',
    title: 'Pelaporan & Pentadbiran',
    roleOwner: 'Semua Staf / Admin',
    items: [
      {
        code: '4.1',
        name: 'Laporan & Dokumen Rasmi',
        summary: 'Laporan Harian, Reten 24A/24B, Beban Kerja PPP/MO, Insiden dan Surat Rasmi.',
        page: 'reports',
        icon: <FileBarChart2 className="h-4 w-4 text-[#0F766E]" />,
      },
      {
        code: '4.2',
        name: 'Tetapan Sistem & SOP',
        summary: 'Profil fasiliti, akaun staf RBAC, had SOP dan sandaran JSON (Admin).',
        page: 'settings',
        icon: <Settings className="h-4 w-4 text-slate-600" />,
      },
    ],
  },
];

const USAGE_GUIDES: {
  id: string;
  scope: GuideScope;
  moduleName: string;
  targetPage: AppPageId;
  steps: string[];
}[] = [
  {
    id: 'g_kalendar',
    scope: 'dot_dbb',
    moduleName: 'Papan Pemuka & Kalendar Bulanan',
    targetPage: 'dashboard',
    steps: [
      'Kiraan kedatangan harian adalah mengikut kategori pendaftaran: pesakit DOT dikira setiap hari, manakala DOT & DBB hanya mengira hari hadir DOT (hari liputan DBB tidak dikira).',
      'Klik mana-mana tarikh pada kalendar untuk menyemak senarai kedatangan harian serta senarai pesakit dalam liputan DBB berasingan.',
      'Gunakan penapis kategori untuk menumpukan paparan pada DOT, DOT + DBB, Split Dose atau Lain-lain.',
    ],
  },
  {
    id: 'g_dispensi',
    scope: 'dot_dbb',
    moduleName: 'Kaunter Dispensi Bersepadu (DOT & DOT+DBB)',
    targetPage: 'dispensi',
    steps: [
      'Tekan kekunci "/" pada papan kekunci untuk memfokuskan carian pesakit melalui ID MTM, No. Fail, No. KP atau nama pada panel giliran kiri.',
      'Pilih kategori regimen (DOT, DOT & DBB 1–6 Botol, Split Dose atau TCA Agensi Lain) pada tab 1. Pendispensan Harian. Override Pegawai Perubatan diperlukan jika dos tertinggal ≥ 4 hari.',
      'Gunakan tab 2–4 dalam skrin yang sama untuk Bekalan Khas DBB & Label Akta Racun 1952, penilaian Lampiran 12 & 13, serta kelulusan Bypass Farmasi + Slip Pemulangan Botol.',
    ],
  },
  {
    id: 'g_patients',
    scope: 'klinikal',
    moduleName: 'Daftar Pesakit & Saringan Makmal',
    targetPage: 'patients',
    steps: [
      'Daftarkan pesakit baru untuk menjana ID MTM-YYYY-XXXX dan tetapkan regimen lalai serta preskripsi.',
      'Rekodkan ujian urin 5-strip, LFT, saringan serologi, TB dan EKG di modul Saringan mengikut jadual tugasan.',
      'Sebarang keputusan urin positif akan menarik balik status DBB secara automatik demi keselamatan klinikal.',
    ],
  },
  {
    id: 'g_ledger',
    scope: 'stok_laporan',
    moduleName: 'Lejar Psikotropik (Lampiran 22)',
    targetPage: 'ledger',
    steps: [
      'Rekodkan penerimaan stok baru menggunakan butang Stok Masuk (dipaparkan dengan dakwat merah).',
      'Setiap pendispensan di kaunter menolak baki secara automatik dengan rekod dakwat hitam.',
      'Laksanakan semakan Check & Found pada penghujung sesi klinik dan nyatakan alasan jika wujud selisih.',
    ],
  },
  {
    id: 'g_reports',
    scope: 'stok_laporan',
    moduleName: 'Laporan Harian, Reten & Dokumen Rasmi',
    targetPage: 'reports',
    steps: [
      'Gunakan tab Harian Operasi untuk memantau kehadiran, pengeluaran stok, pelarasan kurang dan insiden harian.',
      'Eksport line listing beban kerja PPP/MO dalam format Excel (.xlsx) berserta cap masa rekod.',
      'Semak pratonton kepala surat rasmi sebelum mengesahkan cetakan atau simpanan PDF.',
    ],
  },
];

const ADMIN_TROUBLESHOOTING_ROWS = [
  {
    issue: 'Lupa kata laluan staf atau akaun staf perlu diaktifkan / dinyahaktifkan',
    action: 'Admin mengemas kini status pengguna atau menetapkan semula kata laluan di Tetapan > Staf & Akses.',
  },
  {
    issue: 'Tiada akaun Pegawai Farmasi aktif untuk kelulusan Bypass DBB',
    action: 'Admin mendaftarkan akaun staf berperanan Pegawai Farmasi di Tetapan > Staf & Akses.',
  },
  {
    issue: 'Had dos wajib EKG, tempoh preskripsi atau julat LFT fasiliti perlu diubah',
    action: 'Admin melaraskan parameter di Tetapan > Konfigurasi SOP.',
  },
  {
    issue: 'Selisih stok fizikal lejar atau keperluan pembetulan baki sistem',
    action: 'Gunakan Pelarasan Stok Kurang (berserta alasan sah) atau rujuk Admin bagi semakan integriti lejar.',
  },
  {
    issue: 'Pertukaran maklumat fasiliti, kod klinik atau pemulihan data sandaran JSON',
    action: 'Admin mengemas kini Profil Fasiliti atau mengimport fail sandaran di Tetapan > Sandaran & Integriti.',
  },
];

export const SystemReferencePage: React.FC = () => {
  const { db, updateDb, setActivePage } = useAppContext();
  const { session, permissions } = useAuth();
  const { facility, sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<ReferenceTab>('workflow');
  const [guideScope, setGuideScope] = useState<GuideScope>('semua');

  // Borang Rujukan Admin
  const [refCategory, setRefCategory] = useState<AdminReferralCategory>(
    'Konfigurasi SOP & Had Dos',
  );
  const [refModule, setRefModule] = useState('Kaunter Dispensi (DOT & DBB)');
  const [refDescription, setRefDescription] = useState('');
  const [resolvingTicketId, setResolvingTicketId] = useState<string | null>(null);
  const [adminNoteInput, setAdminNoteInput] = useState('');

  const activeAdmins = useMemo(
    () => db.users.filter((u) => u.active && u.role === 'Admin'),
    [db.users],
  );

  const referrals = db.adminReferrals || [];
  const pendingReferralsCount = referrals.filter(
    (r) => r.status === 'Menunggu Admin',
  ).length;

  const filteredGuides = useMemo(
    () =>
      guideScope === 'semua'
        ? USAGE_GUIDES
        : USAGE_GUIDES.filter((g) => g.scope === guideScope),
    [guideScope],
  );

  const handleSubmitReferral = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = submitAdminReferral(db, session, {
        category: refCategory,
        module: refModule,
        description: refDescription,
      });
      updateDb(() => res.db);
      setRefDescription('');
      showToast(
        'success',
        'Rujukan Admin Dihantar',
        'Permintaan penyesuaian telah direkodkan untuk semakan Pentadbir Sistem.',
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menghantar Rujukan',
        err instanceof Error ? err.message : 'Sila semak input anda.',
      );
    }
  };

  const handleResolveReferral = (ticketId: string) => {
    try {
      updateDb((prev) =>
        resolveAdminReferral(prev, session, {
          ticketId,
          adminAdjustmentNote: adminNoteInput,
        }),
      );
      setResolvingTicketId(null);
      setAdminNoteInput('');
      showToast(
        'success',
        'Penyesuaian Admin Disahkan',
        'Rujukan ditandakan selesai dan direkodkan dalam Log Audit.',
      );
    } catch (err) {
      showToast(
        'error',
        'Pengesahan Gagal',
        err instanceof Error ? err.message : 'Hanya Admin boleh mengesahkan.',
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Segmented Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'workflow', label: 'Aliran Kerja Sistem' },
            { id: 'panduan', label: 'Panduan & Legenda' },
            { id: 'sop', label: 'Rujukan SOP & Akta Racun' },
            {
              id: 'admin',
              label:
                pendingReferralsCount > 0
                  ? `Rujukan Admin (${pendingReferralsCount})`
                  : 'Rujukan & Penyesuaian Admin',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as ReferenceTab)}
              className={`whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                activeTab === tab.id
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
          onClick={() => setActiveTab('admin')}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
        >
          <Wrench className="h-3.5 w-3.5 text-[#B45309]" />
          <span>Perlukan Penyesuaian Admin?</span>
        </button>
      </div>

      {/* TAB 1: WORKFLOW & HIERARKI SISTEM */}
      {activeTab === 'workflow' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Hierarki Aliran Kerja Operasi Klinik Methadone
                </h2>
                <p className="text-xs text-slate-500">
                  Susunan langkah kerja standard daripada pendaftaran pesakit hingga pelaporan KKM.
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-medium text-[#0F766E]">
                5 Peringkat Operasi
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
              {WORKFLOW_STAGES.map((stage) => (
                <div
                  key={stage.step}
                  className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="space-y-2">
                    <div className="border-b border-[#E2E8F0] pb-2">
                      <span className="font-mono-tabular text-xs font-bold text-[#0F766E]">
                        Peringkat {stage.step}
                      </span>
                      <h3 className="mt-0.5 text-sm font-bold text-slate-900">
                        {stage.title}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {stage.roleOwner}
                      </p>
                    </div>

                    <div className="space-y-2">
                      {stage.items.map((item) => (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => setActivePage(item.page)}
                          className="flex w-full flex-col rounded-lg border border-[#E2E8F0] bg-white p-3 text-left transition-colors hover:border-[#0F766E]"
                        >
                          <div className="flex w-full items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                              {item.icon}
                              <span>
                                {item.code} {item.name}
                              </span>
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                            {item.summary}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PANDUAN PENGGUNAAN & LEGENDA */}
      {activeTab === 'panduan' && (
        <div className="space-y-5">
          {/* Legenda Kalendar Rawatan */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Legenda Paparan Kalendar Rawatan Bulanan
              </h2>
              <p className="text-xs text-slate-500">
                Panduan membaca kod warna dan bilangan pesakit harian pada papan pemuka utama.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
              <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 space-y-1.5">
                <span className="inline-flex h-7 min-w-[32px] items-center justify-center rounded border border-slate-300 bg-white px-2 font-mono-tabular text-base font-extrabold text-black">
                  24
                </span>
                <p className="font-bold text-slate-900">Jumlah Keseluruhan</p>
                <p className="text-[11px] text-slate-600">
                  Angka hitam bersaiz besar menunjukkan jumlah keseluruhan pesakit pada tarikh tersebut.
                </p>
              </div>

              {(['DOT', 'DOT_DBB', 'SPLIT_DOSE', 'LAIN_LAIN'] as const).map(
                (catKey) => {
                  const meta = CALENDAR_CATEGORY_META[catKey];
                  return (
                    <div
                      key={catKey}
                      className={`rounded-lg border p-3.5 space-y-1.5 ${meta.cellBgClass} ${meta.borderClass}`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-sm ${meta.swatchBgClass}`}
                      />
                      <p className={`font-bold ${meta.textColorClass}`}>
                        {meta.label}
                      </p>
                      <p className="text-[11px] text-slate-700">
                        {meta.description}
                      </p>
                    </div>
                  );
                },
              )}
            </div>
          </section>

          {/* Panduan Operasi Mengikut Modul */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-[#0F766E]" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Panduan Penggunaan Mengikut Modul
                  </h2>
                  <p className="text-xs text-slate-500">
                    Langkah ringkas operasi harian bagi petugas klinik dan farmasi.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                {[
                  { id: 'semua', label: 'Semua' },
                  { id: 'dot_dbb', label: 'DOT & DBB' },
                  { id: 'klinikal', label: 'Pesakit & Saringan' },
                  { id: 'stok_laporan', label: 'Lejar & Laporan' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setGuideScope(f.id as GuideScope)}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      guideScope === f.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredGuides.map((guide) => (
                <div
                  key={guide.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-slate-50/50 p-4 space-y-3"
                >
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      {guide.moduleName}
                    </h3>
                    <ol className="list-decimal space-y-1.5 pl-4 text-xs text-slate-700">
                      {guide.steps.map((st, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {st}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePage(guide.targetPage)}
                    className="inline-flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-slate-50"
                  >
                    <span>Buka Modul</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Matriks Peranan & Akses (RBAC) */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              Matriks Peranan &amp; Kebenaran Akses Sistem (RBAC)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Peranan Staf</th>
                    <th className="px-3 py-2.5 font-medium">Skop Tugas Utama</th>
                    <th className="px-3 py-2.5 font-medium">Kuasa Kelulusan Khas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      Admin
                    </td>
                    <td className="px-3 py-2.5">
                      Tetapan fasiliti, pengurusan akaun staf, konfigurasi SOP &amp; sandaran JSON
                    </td>
                    <td className="px-3 py-2.5">
                      Akses penuh tetapan sistem &amp; penyesuaian rujukan operasi
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      Pegawai Perubatan
                    </td>
                    <td className="px-3 py-2.5">
                      Daftar pesakit, preskripsi, susulan klinikal, LFT/EKG &amp; Lampiran 12
                    </td>
                    <td className="px-3 py-2.5">
                      Override dos tertinggal ≥ 4 hari &amp; kelulusan standard DBB
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      Pegawai Farmasi
                    </td>
                    <td className="px-3 py-2.5">
                      Kaunter Dispensi (DOT &amp; DBB), Lejar Psikotropik &amp; Check &amp; Found
                    </td>
                    <td className="px-3 py-2.5">
                      Keizinan mandatori Bypass DBB (TCA / Perjalanan / Peribadi) &amp; stok masuk
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      PPP / Jururawat
                    </td>
                    <td className="px-3 py-2.5">
                      Kaunter Dispensi harian, ujian urin 5-strip, saringan RTK/RPR/TB &amp; dokumen
                    </td>
                    <td className="px-3 py-2.5">
                      Pengendalian kaunter DOT harian &amp; saringan beban kerja PPP
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: RUJUKAN SOP KKM & AKTA RACUN */}
      {activeTab === 'sop' && (
        <div className="space-y-5">
          {/* Parameter Konfigurasi Semasa */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Parameter Klinikal &amp; SOP Fasiliti Semasa
                </h2>
                <p className="text-xs text-slate-500">
                  Nilai aktif yang ditetapkan oleh Pentadbir Sistem untuk fasiliti ini.
                </p>
              </div>
              {permissions.canAccessSettings && (
                <button
                  type="button"
                  onClick={() => setActivePage('settings')}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-slate-50"
                >
                  Ubah di Tetapan SOP
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
              {[
                ['Sah Preskripsi', `${sopConfig.prescriptionValidityDays} hari`],
                ['Had Wajib EKG', `> ${sopConfig.ekgThresholdMg} mg`],
                ['Titrat Maks/Minggu', `${sopConfig.maxWeeklyTitrationMg} mg`],
                ['Pencairan Min DOT', `${sopConfig.minDotDilutionMl} ml`],
                ['Kepekatan Sirap', `${sopConfig.methadoneStrengthMgPerMl} mg/ml`],
                [
                  'Had Atas ALT / AST',
                  `${sopConfig.lftUpperBounds.alt} / ${sopConfig.lftUpperBounds.ast} U/L`,
                ],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3"
                >
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="mt-1 font-mono-tabular text-sm font-bold text-slate-900">
                    {val}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Peraturan Dos Tertinggal */}
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                1. Protokol Dos Tertinggal (SOP KKM 2016)
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Tempoh Tertinggal</th>
                    <th className="px-3 py-2 font-medium">Tindakan Klinikal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="px-3 py-2 font-mono-tabular font-semibold">
                      1 – 2 Hari
                    </td>
                    <td className="px-3 py-2">
                      Dispens dos penuh biasa selepas semakan simptom.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono-tabular font-semibold text-[#B45309]">
                      3 Hari
                    </td>
                    <td className="px-3 py-2">
                      Kurangkan dos sebanyak 25%–50% mengikut penilaian.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono-tabular font-semibold text-[#E11D48]">
                      4 Hari
                    </td>
                    <td className="px-3 py-2">
                      Sekat kaunter biasa; wajib Override Pegawai Perubatan.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono-tabular font-semibold text-[#E11D48]">
                      ≥ 5 Hari
                    </td>
                    <td className="px-3 py-2">
                      Sekat penuh; pesakit perlu proses Re-Induksi oleh Pegawai Perubatan.
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* Undang-Undang DBB & Bypass */}
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                2. Kelayakan DBB (1–6 Botol) &amp; Bypass Farmasi
              </h3>
              <ul className="list-disc space-y-2 pl-4 text-xs text-slate-700">
                <li>
                  <strong>Botol Pertama (1 Botol):</strong> Kehadiran penuh{' '}
                  <span className="font-mono-tabular font-semibold">90 hari</span> tanpa gagal serta minimum{' '}
                  <span className="font-mono-tabular font-semibold">3 kali</span> ujian urin 5-strip semua negatif.
                </li>
                <li>
                  <strong>Penambahan Botol (2–6 Botol):</strong> Setiap tambahan{' '}
                  <span className="font-mono-tabular font-semibold">30 hari</span> berikutnya dengan{' '}
                  <span className="font-mono-tabular font-semibold">1 ujian urin negatif</span> melayakkan penambahan 1 botol sehingga maksimum 6 botol.
                </li>
                <li>
                  <strong>Ujian Urin Positif:</strong> Semua kelayakan DBB ditarik balik serta-merta dan kitaran bermula semula pada 90 hari pertama.
                </li>
                <li>
                  <strong>Bypass DBB Farmasi:</strong> Untuk kes berbukti (TCA / Perjalanan Mendesak / Perkara Peribadi) dengan input alasan <em>Amalan</em>, keizinan Pegawai Farmasi bertugas serta Slip Pemulangan Botol automatik.
                </li>
              </ul>
            </section>

            {/* Akta Racun 1952 & Lejar */}
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-2.5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                3. Kawalan Lejar Psikotropik (Akta Racun 1952 · Lamp. 22)
              </h3>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                <li>
                  Entri <strong>MASUK</strong> stok direkod dengan{' '}
                  <span className="font-semibold text-red-700">Dakwat Merah</span>; entri{' '}
                  <strong>KELUAR</strong> pendispensan direkod dengan{' '}
                  <strong>Dakwat Hitam</strong>.
                </li>
                <li>
                  Tiada baris kosong atau pemadaman dibenarkan; pembetulan direkod melalui nota pindaan bertarikh atau Pelarasan Stok Kurang.
                </li>
                <li>
                  Semakan fizikal harian (<strong>Check &amp; Found</strong>) wajib dibuat setiap hari operasi.
                </li>
              </ul>
            </section>

            {/* Pelaporan KKM */}
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-2.5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                4. Jadual Penghantaran Reten &amp; Pelaporan KKM
              </h3>
              <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                <li>
                  <strong>Laporan Harian:</strong> Kedatangan harian, imbangan stok lejar, pelarasan kurang, prosedur dan insiden setiap hari operasi.
                </li>
                <li>
                  <strong>Reten Bulanan (Lamp. 24A &amp; 24B):</strong> Hantar ke PKD sebelum{' '}
                  <span className="font-mono-tabular font-semibold">5hb</span> → JKN sebelum{' '}
                  <span className="font-mono-tabular font-semibold">10hb</span> → KKM sebelum{' '}
                  <span className="font-mono-tabular font-semibold">15hb</span>.
                </li>
                <li>
                  <strong>Reten Beban Kerja:</strong> Line listing PPP (Urin/RTK/RPR) dan Pegawai Perubatan (Susulan) boleh dieksport terus ke Excel bersama cap masa.
                </li>
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: RUJUKAN & PENYESUAIAN ADMIN */}
      {activeTab === 'admin' && (
        <div className="space-y-5">
          {/* Direktori Admin & Tindakan Penyesuaian Pantas */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="flex items-start gap-2.5 border-b border-[#E2E8F0] pb-3">
                <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Rujukan Pentadbir Sistem (Admin)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Sekiranya berlaku sebarang masalah operasi, rujuk Admin fasiliti untuk penyesuaian sistem.
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <p className="font-semibold text-slate-800">
                  Fasiliti: {facility.facilityName} ({facility.facilityCode})
                </p>
                <p className="text-slate-600">
                  Telefon Klinik: <span className="font-mono-tabular">{facility.phone || '—'}</span>
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Akaun Pentadbir Aktif ({activeAdmins.length})
                </p>
                {activeAdmins.map((admin) => (
                  <div
                    key={admin.id}
                    className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{admin.fullName}</p>
                      <p className="font-mono-tabular text-[11px] text-slate-500">
                        ID Pengguna: {admin.username}
                        {admin.mmcOrRegistrationNo
                          ? ` · ${admin.mmcOrRegistrationNo}`
                          : ''}
                      </p>
                    </div>
                    <StatusBadge tone="success" label="Admin" />
                  </div>
                ))}
              </div>

              {permissions.canAccessSettings ? (
                <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                  <p className="text-xs font-semibold text-[#0F766E]">
                    Tindakan Penyesuaian Pantas (Akses Admin)
                  </p>
                  <button
                    type="button"
                    onClick={() => setActivePage('settings')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
                  >
                    <Settings className="h-4 w-4" />
                    <span>Buka Modul Tetapan Sistem &amp; SOP</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-amber-200 bg-[#FFFBEB] p-3 text-xs text-amber-950">
                  Anda sedang log masuk sebagai <strong>{session?.role}</strong>. Hantar rujukan di sebelah kanan jika memerlukan penyesuaian oleh Admin.
                </div>
              )}
            </section>

            {/* Jadual Masalah Lazim & Penyesuaian Admin */}
            <section className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                <ShieldAlert className="h-5 w-5 text-[#B45309]" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Panduan Masalah &amp; Tindakan Penyesuaian Admin
                  </h2>
                  <p className="text-xs text-slate-500">
                    Rujukan situasi yang memerlukan campur tangan serta pelarasan Pentadbir Sistem.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">Masalah / Situasi</th>
                      <th className="px-3 py-2 font-medium">Penyesuaian Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {ADMIN_TROUBLESHOOTING_ROWS.map((row) => (
                      <tr key={row.issue}>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {row.issue}
                        </td>
                        <td className="px-3 py-2.5">{row.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Borang & Log Rujukan Penyesuaian Admin */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <form
              onSubmit={handleSubmitReferral}
              className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
            >
              <div className="border-b border-[#E2E8F0] pb-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Hantar Rujukan Masalah / Permintaan Penyesuaian Admin
                </h3>
                <p className="text-xs text-slate-500">
                  Rekod akan disimpan dalam sistem dan Log Audit untuk tindakan Admin.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Kategori Masalah *
                </label>
                <select
                  value={refCategory}
                  onChange={(e) =>
                    setRefCategory(e.target.value as AdminReferralCategory)
                  }
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium"
                >
                  {REFERRAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Modul Berkaitan *
                </label>
                <select
                  value={refModule}
                  onChange={(e) => setRefModule(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium"
                >
                  {[
                    'Kalendar & Papan Pemuka',
                    'Kaunter Dispensi (DOT & DBB)',
                    'Daftar & Profil Pesakit',
                    'Saringan & Makmal',
                    'Lejar Psikotropik',
                    'Laporan & Dokumen Rasmi',
                    'Akses & Akaun Staf',
                  ].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Huraian Masalah / Penyesuaian Diperlukan *
                </label>
                <textarea
                  rows={3}
                  required
                  value={refDescription}
                  onChange={(e) => setRefDescription(e.target.value)}
                  placeholder="Nyatakan isu yang dihadapi, ID pesakit (jika berkaitan) atau penyesuaian yang dimohon..."
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Hantar Rujukan kepada Admin</span>
              </button>
            </form>

            <section className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Senarai Rujukan &amp; Penyesuaian Admin ({referrals.length})
                </h3>
                <span className="font-mono-tabular text-xs text-slate-500">
                  {pendingReferralsCount} menunggu tindakan
                </span>
              </div>

              {referrals.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
                  Tiada rekod rujukan masalah kepada Admin buat masa ini.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {referrals.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="rounded-lg border border-[#E2E8F0] bg-slate-50/50 p-3.5 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {ticket.category} · {ticket.module}
                        </span>
                        <StatusBadge
                          tone={ticket.status === 'Selesai' ? 'success' : 'warning'}
                          label={ticket.status}
                        />
                      </div>
                      <p className="text-slate-700">{ticket.description}</p>
                      <p className="font-mono-tabular text-[11px] text-slate-500">
                        Dilapor oleh {ticket.reportedByName} ({ticket.reportedByRole}) ·{' '}
                        {formatTimestampMY(ticket.createdAt)}
                      </p>

                      {ticket.status === 'Selesai' && ticket.adminAdjustmentNote && (
                        <div className="rounded border border-emerald-200 bg-[#ECFDF5] p-2.5 text-[11px] text-emerald-950">
                          <p className="font-semibold flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                            <span>
                              Penyesuaian Admin ({ticket.resolvedBy}):
                            </span>
                          </p>
                          <p className="mt-0.5">{ticket.adminAdjustmentNote}</p>
                        </div>
                      )}

                      {ticket.status === 'Menunggu Admin' &&
                        permissions.canAccessSettings && (
                          <div className="pt-1">
                            {resolvingTicketId === ticket.id ? (
                              <div className="space-y-2 rounded border border-[#E2E8F0] bg-white p-2.5">
                                <input
                                  type="text"
                                  value={adminNoteInput}
                                  onChange={(e) => setAdminNoteInput(e.target.value)}
                                  placeholder="Catatan tindakan penyesuaian yang telah dibuat..."
                                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResolvingTicketId(null);
                                      setAdminNoteInput('');
                                    }}
                                    className="rounded border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-medium text-slate-600"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleResolveReferral(ticket.id)}
                                    className="inline-flex items-center gap-1 rounded bg-[#0F766E] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#115E59]"
                                  >
                                    <ShieldCheck className="h-3 w-3" />
                                    <span>Sahkan Selesai</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setResolvingTicketId(ticket.id);
                                  setAdminNoteInput('');
                                }}
                                className="rounded-lg border border-[#0F766E] bg-white px-3 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-teal-50"
                              >
                                Rekod Penyesuaian &amp; Selesai
                              </button>
                            )}
                          </div>
                        )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
