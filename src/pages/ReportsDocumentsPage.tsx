import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Pill,
  Printer,
  RotateCcw,
  Search,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { StatusBadge } from '../components/common/StatusBadge';
import { BottleReturnConsentSlipPrint } from '../components/dbb/BottleReturnConsentSlipPrint';
import { BatchRetenModal } from '../components/documents/BatchRetenModal';
import { BatchRetenPrintView } from '../components/documents/BatchRetenPrintView';
import { DailyClinicReportPrint } from '../components/documents/DailyClinicReportPrint';
import { EmployerVerificationLetterPrint } from '../components/documents/EmployerVerificationLetterPrint';
import { IncidentFormPrint } from '../components/documents/IncidentFormPrint';
import { IndividualPatientMonthlyReportPrint } from '../components/documents/IndividualPatientMonthlyReportPrint';
import { OfficialLetterhead } from '../components/documents/OfficialLetterhead';
import { PatientIdCardPrint } from '../components/documents/PatientIdCardPrint';
import { PrintPreviewModal } from '../components/documents/PrintPreviewModal';
import { TransferLetterPrint } from '../components/documents/TransferLetterPrint';
import { TravelClearancePrint } from '../components/documents/TravelClearancePrint';
import { PharmacistWorkloadPrint } from '../components/ledger/PharmacistWorkloadPrint';
import {
  MoWorkloadPrint,
  PppWorkloadPrint,
} from '../components/documents/WorkloadLineListingPrint';
import { isPharmacyOrAdmin } from '../constants/rolesAndPermissions';
import { MALAY_MONTHS } from '../constants/sopDefaults';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import { useToast } from '../hooks/useToast';
import { appendAuditLog } from '../services/auditService';
import {
  getCurrentLedgerBalanceMl,
  recordDailyCheckAndFound,
  recordStockShortfallAdjustment,
} from '../services/ledgerService';
import {
  createIncidentReport,
  markMonthlyRetenSubmitted,
  recordOfficialDocumentIssued,
  updateIncidentStatus,
} from '../services/reportsService';
import type {
  BatchMonthlyRetenItem,
  BatchRetenIncludeOptions,
  DbbBypassReasonType,
  IncidentCategory,
  IncidentReport,
  IncidentStatus,
  OfficialDocumentType,
  PppScreeningTestCategory,
  RetenTier,
} from '../types';
import {
  exportAllPatientsMonthlySummaryCsv,
  exportDailyClinicReportCsv,
  exportIndividualPatientMonthlyCsv,
  exportMonthlyReportCsv,
} from '../utils/csvExporter';
import {
  addDaysToIsoDate,
  formatMalayDate,
  formatShortDate,
  formatTimestampMY,
  getNowTimeHHMM,
  getTodayIsoDate,
} from '../utils/dateFormatters';
import {
  exportDailyClinicReportExcel,
  exportMoWorkloadExcel,
  exportPharmacistWorkloadExcel,
  exportPppWorkloadExcel,
} from '../utils/excelExporter';
import {
  exportBatchMonthlyRetenPdf,
  exportDailyPsychotropicAuditPdf,
} from '../utils/pdfExporter';
import {
  compileAllPatientsMonthlyOverview,
  compileBatchMonthlyRetenReports,
  compileDailyClinicReport,
  compileDailyPsychotropicAuditReport,
  compileIndividualPatientMonthlyReport,
  compileMonthlyReport,
  compileMoWorkloadReport,
  compilePharmacistWorkloadReport,
  compilePppWorkloadReport,
} from '../utils/reportCompiler';

type ReportTab =
  | 'harian'
  | 'reten'
  | 'individu'
  | 'beban_kerja'
  | 'insiden'
  | 'dokumen'
  | 'audit';

type PrintPreviewTarget =
  | 'harian'
  | 'reten'
  | 'batch_reten'
  | 'individu'
  | 'ppp_workload'
  | 'mo_workload'
  | 'pharmacist_workload'
  | 'insiden'
  | 'dokumen'
  | null;

const INCIDENT_CATEGORIES: IncidentCategory[] = [
  'Kematian Pesakit',
  'Kecurian / Kehilangan Ubat',
  'Ancaman / Agresif Terhadap Staf',
  'Penyelewengan DBB',
  'Kesilapan Dos / Overdos',
  'Lain-lain',
];

export const ReportsDocumentsPage: React.FC = () => {
  const {
    db,
    updateDb,
    reportsTab: activeTab,
    setReportsTab: setActiveTab,
    reportsTargetPeriod,
    setReportsTargetPeriod,
  } = useAppContext();
  const { session, permissions } = useAuth();
  const { facility, sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  // Tab 0: Laporan Harian Operasi Klinik
  const [selectedDailyDate, setSelectedDailyDate] = useState(getTodayIsoDate());
  const [dailyOperationNotes, setDailyOperationNotes] = useState('');
  const [dailyStockBalanceNote, setDailyStockBalanceNote] = useState('');
  const [showStockAdjustPanel, setShowStockAdjustPanel] = useState(false);
  const [stockAdjustMode, setStockAdjustMode] = useState<
    'check_found' | 'shortfall_deduct'
  >('check_found');
  const [physicalBalanceInput, setPhysicalBalanceInput] = useState('');
  const [shortfallMlInput, setShortfallMlInput] = useState('');
  const [shortfallReasonInput, setShortfallReasonInput] = useState('');

  const dailyReport = useMemo(
    () => compileDailyClinicReport(db, selectedDailyDate),
    [db, selectedDailyDate],
  );
  const currentSystemBalanceMl = useMemo(
    () => getCurrentLedgerBalanceMl(db.psychotropicLedger),
    [db.psychotropicLedger],
  );

  // Tab 1 & 2: Month/Year shared between Reten & Individual Patient Monthly Report
  const [initialNow] = useState(() => new Date());
  const [selectedMonth, setSelectedMonth] = useState(initialNow.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(initialNow.getFullYear());

  useEffect(() => {
    if (reportsTargetPeriod) {
      setSelectedYear(reportsTargetPeriod.year);
      setSelectedMonth(reportsTargetPeriod.month);
      setReportsTargetPeriod(null);
    }
  }, [reportsTargetPeriod, setReportsTargetPeriod]);

  const availableYears = useMemo(() => {
    const baseYear = initialNow.getFullYear();
    const startYear = Math.min(2024, baseYear - 2);
    const endYear = Math.max(2027, baseYear + 1);
    const years: number[] = [];
    for (let y = startYear; y <= endYear; y += 1) {
      years.push(y);
    }
    return years;
  }, [initialNow]);

  const report = useMemo(
    () => compileMonthlyReport(db, selectedYear, selectedMonth),
    [db, selectedYear, selectedMonth],
  );

  const selectedPeriodKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const selectedRetenSubmission = useMemo(
    () =>
      (db.monthlyRetenSubmissions || []).find(
        (s) => s.periodKey === selectedPeriodKey,
      ) || null,
    [db.monthlyRetenSubmissions, selectedPeriodKey],
  );

  const canManageRetenSubmission = isPharmacyOrAdmin(session?.role);

  const handleToggleRetenTier = (tier: RetenTier, markAsSubmitted: boolean) => {
    try {
      updateDb((prev) =>
        markMonthlyRetenSubmitted(prev, session, {
          year: selectedYear,
          month: selectedMonth,
          tier,
          submitted: markAsSubmitted,
        }),
      );
      showToast(
        'success',
        markAsSubmitted
          ? `Reten ${tier} Disahkan Dihantar`
          : `Status Reten ${tier} Ditetapkan Semula`,
        `Rekod penghantaran ${report.monthLabel} (${tier}) telah dikemas kini dalam log audit.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Tindakan Tidak Dibenarkan',
        err instanceof Error ? err.message : 'Sila cuba lagi.',
      );
    }
  };

  // Tab 2: Individual Patient Monthly Report
  const [individualPatientId, setIndividualPatientId] = useState(
    db.patients[0]?.id || '',
  );
  const [individualSearch, setIndividualSearch] = useState('');
  const [individualStatusFilter, setIndividualStatusFilter] = useState('Semua');
  const individualReportRef = useRef<HTMLDivElement | null>(null);

  const resolvedIndividualPatientId = useMemo(() => {
    if (
      individualPatientId &&
      db.patients.some((p) => p.id === individualPatientId)
    ) {
      return individualPatientId;
    }
    return db.patients[0]?.id || '';
  }, [db.patients, individualPatientId]);

  const allPatientsMonthlyRows = useMemo(
    () => compileAllPatientsMonthlyOverview(db, selectedYear, selectedMonth),
    [db, selectedYear, selectedMonth],
  );

  const filteredPatientRows = useMemo(() => {
    const q = individualSearch.trim().toLowerCase();
    const qNorm = q.replace(/-/g, '');
    return allPatientsMonthlyRows.filter((r) => {
      if (
        individualStatusFilter !== 'Semua' &&
        r.status !== individualStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.methadoneId.toLowerCase().includes(q) ||
        r.icNumber.toLowerCase().includes(q) ||
        r.icNumber.replace(/-/g, '').toLowerCase().includes(qNorm)
      );
    });
  }, [allPatientsMonthlyRows, individualSearch, individualStatusFilter]);

  const currentPatientIndex = useMemo(
    () =>
      allPatientsMonthlyRows.findIndex(
        (r) => r.patientId === resolvedIndividualPatientId,
      ),
    [allPatientsMonthlyRows, resolvedIndividualPatientId],
  );

  const selectAndScrollToPatientReport = (patientId: string) => {
    setIndividualPatientId(patientId);
    setTimeout(() => {
      individualReportRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  };

  const individualReport = useMemo(() => {
    if (!resolvedIndividualPatientId) return null;
    return compileIndividualPatientMonthlyReport(
      db,
      resolvedIndividualPatientId,
      selectedYear,
      selectedMonth,
    );
  }, [db, resolvedIndividualPatientId, selectedYear, selectedMonth]);

  // Print Preview Confirmation Modal
  const [printPreviewTarget, setPrintPreviewTarget] =
    useState<PrintPreviewTarget>(null);

  // Batch Print Reten Bulanan
  const [batchRetenModalOpen, setBatchRetenModalOpen] = useState(false);
  const [batchPreviewItems, setBatchPreviewItems] = useState<
    BatchMonthlyRetenItem[]
  >([]);
  const [batchPreviewOptions, setBatchPreviewOptions] =
    useState<BatchRetenIncludeOptions>({
      includeComparisonSummary: true,
      includeLampiran24AB: true,
      includePppWorkloadSummary: false,
      includeMoWorkloadSummary: false,
    });

  // Tab 3: Reten Beban Kerja (Line Listing PPP, MO & Pegawai Farmasi)
  const [workloadRoleView, setWorkloadRoleView] = useState<'ppp' | 'mo' | 'farmasi'>('ppp');
  const [pppCategoryFilter, setPppCategoryFilter] = useState<
    'Semua' | PppScreeningTestCategory
  >('Semua');
  const [workloadSearch, setWorkloadSearch] = useState('');

  const pppWorkloadReport = useMemo(
    () => compilePppWorkloadReport(db, selectedYear, selectedMonth),
    [db, selectedYear, selectedMonth],
  );
  const moWorkloadReport = useMemo(
    () => compileMoWorkloadReport(db, selectedYear, selectedMonth),
    [db, selectedYear, selectedMonth],
  );
  const pharmacistWorkloadReport = useMemo(
    () =>
      compilePharmacistWorkloadReport(
        db,
        selectedYear,
        selectedMonth,
        selectedDailyDate,
      ),
    [db, selectedYear, selectedMonth, selectedDailyDate],
  );

  const filteredPppItems = useMemo(() => {
    const q = workloadSearch.trim().toLowerCase();
    return pppWorkloadReport.items.filter((item) => {
      if (
        pppCategoryFilter !== 'Semua' &&
        item.testCategory !== pppCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.patientName.toLowerCase().includes(q) ||
        item.methadoneId.toLowerCase().includes(q) ||
        item.icNumber.toLowerCase().includes(q) ||
        item.performedBy.toLowerCase().includes(q) ||
        item.result.toLowerCase().includes(q)
      );
    });
  }, [pppWorkloadReport.items, pppCategoryFilter, workloadSearch]);

  const filteredMoItems = useMemo(() => {
    const q = workloadSearch.trim().toLowerCase();
    if (!q) return moWorkloadReport.items;
    return moWorkloadReport.items.filter(
      (item) =>
        item.patientName.toLowerCase().includes(q) ||
        item.methadoneId.toLowerCase().includes(q) ||
        item.icNumber.toLowerCase().includes(q) ||
        item.clinicianName.toLowerCase().includes(q) ||
        item.clinicalNotes.toLowerCase().includes(q),
    );
  }, [moWorkloadReport.items, workloadSearch]);

  const filteredPharmacistDispensingLines = useMemo(() => {
    const q = workloadSearch.trim().toLowerCase();
    if (!q) return pharmacistWorkloadReport.dispensingLineListing;
    return pharmacistWorkloadReport.dispensingLineListing.filter(
      (item) =>
        item.fileNo.toLowerCase().includes(q) ||
        item.patientName.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q) ||
        item.prescriptionSerialNo.toLowerCase().includes(q) ||
        item.doseMgMlLabel.toLowerCase().includes(q) ||
        item.verifiedBy.toLowerCase().includes(q) ||
        item.dispensedBy.toLowerCase().includes(q) ||
        item.regimenLabel.toLowerCase().includes(q),
    );
  }, [pharmacistWorkloadReport.dispensingLineListing, workloadSearch]);

  // Tab 4: Incident Form (Lampiran 26)
  const [incDate, setIncDate] = useState(getTodayIsoDate());
  const [incTime, setIncTime] = useState(getNowTimeHHMM());
  const [incCategory, setIncCategory] =
    useState<IncidentCategory>('Penyelewengan DBB');
  const [incPatientId, setIncPatientId] = useState('');
  const [incLocation, setIncLocation] = useState('Kaunter Farmasi Methadone');
  const [incDescription, setIncDescription] = useState('');
  const [incAction, setIncAction] = useState('');
  const [incPolice, setIncPolice] = useState(false);
  const [incPoliceNo, setIncPoliceNo] = useState('');
  const [incStatus, setIncStatus] = useState<IncidentStatus>('Draf');
  const [printIncident, setPrintIncident] = useState<IncidentReport | null>(
    null,
  );

  // Tab 5: Official Documents
  const [docPatientId, setDocPatientId] = useState(db.patients[0]?.id || '');
  const [docType, setDocType] = useState<
    'id' | 'transfer' | 'travel' | 'employer' | 'bottle_return'
  >('id');
  const [receivingFacility, setReceivingFacility] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [travelDest, setTravelDest] = useState('Mekah & Madinah, Arab Saudi');
  const [travelPurpose, setTravelPurpose] = useState('Ibadah Umrah');
  const [travelStart, setTravelStart] = useState(getTodayIsoDate());
  const [travelEnd, setTravelEnd] = useState(
    addDaysToIsoDate(getTodayIsoDate(), 13),
  );
  const [travelDays, setTravelDays] = useState(14);

  // Auto-generate Surat Pengesahan Penerimaan Rawatan (Pelepasan Majikan)
  const [employerName, setEmployerName] = useState('');
  const [employerAttention, setEmployerAttention] = useState(
    'Pengurus Sumber Manusia / Majikan',
  );
  const [employerAddress, setEmployerAddress] = useState('');
  const [treatmentTimeWindow, setTreatmentTimeWindow] = useState(
    'Setiap Isnin – Jumaat, 8:00 pagi – 9:30 pagi (Sesi DOT Klinik)',
  );
  const [employerValidFrom, setEmployerValidFrom] = useState(getTodayIsoDate());
  const [employerValidUntil, setEmployerValidUntil] = useState(
    addDaysToIsoDate(getTodayIsoDate(), 90),
  );
  const [discloseProgramName, setDiscloseProgramName] = useState(false);
  const [employerNotes, setEmployerNotes] = useState('');

  // Slip Persetujuan Mengembalikan Botol DBB (Min 1 – Maks 6 Botol)
  const [slipBottles, setSlipBottles] = useState(2);
  const [slipStartDate, setSlipStartDate] = useState(
    addDaysToIsoDate(getTodayIsoDate(), 1),
  );
  const [slipIsBypass, setSlipIsBypass] = useState(true);
  const [slipBypassReason, setSlipBypassReason] =
    useState<DbbBypassReasonType>('TCA');
  const [slipAmalanReason, setSlipAmalanReason] = useState('');
  const [slipEvidenceSummary, setSlipEvidenceSummary] = useState('');
  const [slipEvidenceRefNo, setSlipEvidenceRefNo] = useState('');
  const [slipPharmacistName, setSlipPharmacistName] = useState('');

  // Tab 6: Audit Log
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModuleFilter, setAuditModuleFilter] = useState('Semua');

  const docPatient =
    db.patients.find((p) => p.id === docPatientId) || db.patients[0] || null;

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return db.auditLogs.filter((log) => {
      if (auditModuleFilter !== 'Semua' && log.module !== auditModuleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        log.userName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    });
  }, [db.auditLogs, auditSearch, auditModuleFilter]);

  const handleCreateIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incDescription.trim() || !incAction.trim()) {
      showToast(
        'error',
        'Maklumat Tidak Lengkap',
        'Sila isi huraian kronologi dan tindakan segera.',
      );
      return;
    }
    const res = createIncidentReport(db, session, {
      incidentDate: incDate,
      incidentTime: incTime,
      category: incCategory,
      patientId: incPatientId || undefined,
      location: incLocation,
      description: incDescription,
      immediateAction: incAction,
      policeReportFiled: incPolice,
      policeReportNo: incPoliceNo,
      status: incStatus,
    });
    updateDb(() => res.db);
    setPrintIncident(res.report);
    setIncDescription('');
    setIncAction('');
    setIncPoliceNo('');
    showToast(
      'success',
      'Notifikasi Insiden (Lamp. 26) Disimpan',
      `Kategori: ${res.report.category} (${res.report.status})`,
    );
  };

  const handleAutoPopulateEmployerLetter = () => {
    if (!docPatient) return;
    if (!employerName.trim()) {
      setEmployerName('Majikan / Syarikat Berkenaan');
    }
    if (!employerAddress.trim()) {
      setEmployerAddress(docPatient.address || 'Alamat Majikan Berdaftar');
    }
    const startIso = getTodayIsoDate();
    setEmployerValidFrom(startIso);
    setEmployerValidUntil(addDaysToIsoDate(startIso, 90));
    setTreatmentTimeWindow(
      docPatient.defaultRegimen === 'Split Dose'
        ? 'Setiap hari bekerja (Sesi Pagi 8:00 pagi – 9:30 pagi; Sesi Petang 4:00 ptg – 5:00 ptg)'
        : 'Setiap Isnin – Jumaat, 8:00 pagi – 9:30 pagi (Sesi DOT Klinik)',
    );
    showToast(
      'success',
      'Surat Majikan Dijana Automatik',
      `Butiran ${docPatient.fullName} telah dipadankan bersama ruangan tandatangan rasmi.`,
    );
  };

  const handleAutoPopulateBottleSlip = () => {
    if (!docPatient) return;
    const bypass = docPatient.dbbAssessment?.bypassApproval;
    const latestDbb = db.dispensingRecords.find(
      (r) => r.patientId === docPatient.id && r.dispensingType === 'DBB',
    );
    if (bypass) {
      setSlipBottles(Math.min(6, Math.max(1, bypass.requestedBottles)));
      setSlipStartDate(bypass.startDate);
      setSlipIsBypass(true);
      setSlipBypassReason(bypass.reasonType);
      setSlipAmalanReason(bypass.amalanReason || '');
      setSlipEvidenceSummary(bypass.evidenceSummary);
      setSlipEvidenceRefNo(bypass.evidenceReferenceNo || '');
      setSlipPharmacistName(bypass.approvedByPharmacistName);
      showToast(
        'success',
        'Slip Dipadankan dari Bypass DBB',
        `Butiran Bypass (${bypass.reasonType}, ${bypass.requestedBottles} botol) dimuatkan.`,
      );
      return;
    }
    if (latestDbb) {
      setSlipBottles(Math.min(6, Math.max(1, latestDbb.bottleCount)));
      setSlipStartDate(latestDbb.coverageStartDate || getTodayIsoDate());
      setSlipIsBypass(Boolean(latestDbb.isBypassDbb));
      if (latestDbb.bypassReasonType) {
        setSlipBypassReason(latestDbb.bypassReasonType);
      }
      setSlipAmalanReason(latestDbb.bypassAmalanReason || '');
      setSlipEvidenceSummary(latestDbb.bypassEvidenceSummary || '');
      setSlipEvidenceRefNo(latestDbb.bypassEvidenceRefNo || '');
      setSlipPharmacistName(
        latestDbb.bypassApprovedByPharmacist || latestDbb.dispensedBy,
      );
      showToast(
        'success',
        'Slip Dipadankan dari Rekod DBB',
        `Rekod DBB terkini (${latestDbb.bottleCount} botol) dimuatkan.`,
      );
      return;
    }
    const defaultBottles = Math.min(
      6,
      Math.max(1, docPatient.dbbAssessment?.maxDaysAllowed || 1),
    );
    setSlipBottles(defaultBottles);
    setSlipStartDate(addDaysToIsoDate(getTodayIsoDate(), 1));
    setSlipIsBypass(false);
    setSlipAmalanReason('');
    setSlipEvidenceSummary('');
    setSlipEvidenceRefNo('');
    setSlipPharmacistName(
      session?.role === 'Pegawai Farmasi' || session?.role === 'Admin'
        ? session.fullName
        : '',
    );
    showToast(
      'info',
      'Templat Slip Dijana',
      `Slip pemulangan ${defaultBottles} botol disediakan untuk ${docPatient.fullName}.`,
    );
  };

  const slipEndDate = addDaysToIsoDate(
    slipStartDate || addDaysToIsoDate(getTodayIsoDate(), 1),
    Math.min(6, Math.max(1, slipBottles)) - 1,
  );
  const slipReturnDueDate = addDaysToIsoDate(slipEndDate, 1);

  const handleOpenDocumentPrintPreview = () => {
    if (!docPatient) return;
    setPrintPreviewTarget('dokumen');
  };

  const handleConfirmPrintFromModal = () => {
    if (printPreviewTarget === 'dokumen' && docPatient) {
      const labelMap: Record<typeof docType, OfficialDocumentType> = {
        id: 'Kad ID (Lamp. 7)',
        transfer: 'Surat Perpindahan (Lamp. 27)',
        travel: 'Surat Perjalanan (Lamp. 15/16/18)',
        employer: 'Surat Pengesahan Majikan',
        bottle_return: 'Slip Pemulangan Botol DBB',
      };
      const details =
        docType === 'id'
          ? 'Kad pengenalan pesakit dicetak.'
          : docType === 'transfer'
            ? `Rujukan ke ${receivingFacility || 'Klinik Penerima'}`
            : docType === 'travel'
              ? `Perjalanan (${travelPurpose}) ke ${travelDest} selama ${travelDays} hari.`
              : docType === 'employer'
                ? `Pengesahan rawatan & pelepasan majikan (${employerName || 'Majikan'}) dari ${employerValidFrom} hingga ${employerValidUntil}.`
                : `${slipIsBypass ? `Bypass DBB (${slipBypassReason}) · ` : ''}${slipBottles} botol (${slipStartDate}–${slipEndDate}) · Wajib pulang botol pada ${slipReturnDueDate}.`;

      updateDb((prev) =>
        recordOfficialDocumentIssued(prev, session, {
          docType: labelMap[docType],
          patientId: docPatient.id,
          details,
        }),
      );
    } else if (
      printPreviewTarget === 'batch_reten' &&
      batchPreviewItems.length > 0
    ) {
      const monthLabels = batchPreviewItems
        .map((it) => it.monthlyReport.monthLabel)
        .join(', ');
      updateDb((prev) =>
        appendAuditLog(
          prev,
          session,
          'Laporan',
          'CETAK_BATCH_RETEN',
          `Cetakan kelompok bersepadu (${batchPreviewItems.length} bulan: ${monthLabels}) disahkan untuk cetakan / PDF.`,
        ),
      );
    }

    setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleDownloadBatchRetenPdf = (
    selections: Array<{ year: number; month: number }>,
    options: BatchRetenIncludeOptions,
  ) => {
    try {
      const compiledItems = compileBatchMonthlyRetenReports(
        db,
        selections,
        options,
      );
      const fileName = exportBatchMonthlyRetenPdf(
        compiledItems,
        facility,
        session,
        options,
      );
      const monthLabels = compiledItems
        .map((it) => it.monthlyReport.monthLabel)
        .join(', ');
      updateDb((prev) =>
        appendAuditLog(
          prev,
          session,
          'Laporan',
          'EKSPORT_BATCH_PDF_RETEN',
          `PDF Kelompok Reten Bulanan (${compiledItems.length} bulan: ${monthLabels}) dijana: ${fileName}.`,
        ),
      );
      setBatchRetenModalOpen(false);
      showToast(
        'success',
        'PDF Kelompok Reten Bulanan Dijana',
        `${compiledItems.length} bulan digabungkan ke dalam fail ${fileName}.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menjana PDF Kelompok',
        err instanceof Error
          ? err.message
          : 'Ralat semasa menjana dokumen PDF kelompok.',
      );
    }
  };

  const handleOpenBatchRetenPreview = (
    selections: Array<{ year: number; month: number }>,
    options: BatchRetenIncludeOptions,
  ) => {
    const compiledItems = compileBatchMonthlyRetenReports(
      db,
      selections,
      options,
    );
    if (compiledItems.length === 0) {
      showToast(
        'error',
        'Tiada Bulan Dipilih',
        'Sila pilih sekurang-kurangnya satu bulan untuk pratonton cetakan kelompok.',
      );
      return;
    }
    setBatchPreviewItems(compiledItems);
    setBatchPreviewOptions(options);
    setBatchRetenModalOpen(false);
    setPrintPreviewTarget('batch_reten');
  };

  const handleSaveDailyStockAction = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (stockAdjustMode === 'check_found') {
        const physicalVal = Number(physicalBalanceInput);
        if (Number.isNaN(physicalVal) || physicalVal < 0) {
          showToast(
            'error',
            'Baki Fizikal Tidak Sah',
            'Sila masukkan bacaan baki fizikal sirap (ml) yang sah.',
          );
          return;
        }
        updateDb((prev) =>
          recordDailyCheckAndFound(prev, session, {
            physicalBalanceMl: physicalVal,
            varianceReason: shortfallReasonInput,
            date: selectedDailyDate,
          }),
        );
        showToast(
          'success',
          'Semakan Fizikal Disimpan',
          `Rekod Check & Found bagi ${formatShortDate(selectedDailyDate)} telah dikemaskini.`,
        );
      } else {
        const shortfallVal = Number(shortfallMlInput);
        updateDb((prev) =>
          recordStockShortfallAdjustment(prev, session, {
            shortfallMl: shortfallVal,
            reason: shortfallReasonInput,
            date: selectedDailyDate,
          }),
        );
        showToast(
          'success',
          'Pelarasan Stok Kurang Direkodkan',
          `Pelarasan -${shortfallVal.toFixed(2)} ml telah ditolak dalam Lejar Psikotropik (Lamp. 22).`,
        );
      }
      setShortfallMlInput('');
      setShortfallReasonInput('');
      setPhysicalBalanceInput('');
      setShowStockAdjustPanel(false);
    } catch (err) {
      showToast(
        'error',
        'Gagal Merekod Pelarasan Stok',
        err instanceof Error ? err.message : 'Sila semak input pelarasan.',
      );
    }
  };

  const activeIncidentForPrint = printIncident || db.incidentReports[0] || null;

  const renderRetenBody = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            Lampiran 24A — Pendaftaran &amp; Kehadiran Klinikal
          </h3>
          <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
            <tbody className="divide-y divide-slate-200">
              {[
                ['Pendaftaran Kumulatif', report.lampiran24A.cumulativeRegistered],
                ['Pesakit Aktif Semasa', report.lampiran24A.activePatients],
                ['Pendaftaran Baru Bulan Ini', report.lampiran24A.newRegistrations],
                [
                  'Tamat / Digantung / Berpindah / Meninggal',
                  report.lampiran24A.exitedOrSuspendedOrTransferred,
                ],
                ['Fasa Induksi (Aktif)', report.lampiran24A.phaseCounts.Induksi],
                [
                  'Fasa Pentitratan (Aktif)',
                  report.lampiran24A.phaseCounts.Pentitratan,
                ],
                [
                  'Fasa Pengekalan (Aktif)',
                  report.lampiran24A.phaseCounts.Pengekalan,
                ],
                [
                  'Pesakit Dos > 100 mg (Wajib EKG)',
                  report.lampiran24A.highDoseOver100MgCount,
                ],
                ['Jumlah Sesi DOT Bulan Ini', report.lampiran24A.dotSessionsCount],
                ['Jumlah Sesi DBB Bulan Ini', report.lampiran24A.dbbSessionsCount],
              ].map(([label, val]) => (
                <tr key={String(label)}>
                  <td className="bg-slate-50 px-3 py-2 font-medium text-slate-700">
                    {label}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-tabular font-bold text-slate-900">
                    {val}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            Lampiran 24B — Saringan, Makmal &amp; Stok Farmasi
          </h3>
          <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
            <tbody className="divide-y divide-slate-200">
              {[
                ['Jumlah Ujian Urin 5-Strip Bulan Ini', report.lampiran24B.urineTotalTests],
                [
                  'Positif (Heroin / THC / Benzo / Meth / Amp)',
                  `${report.lampiran24B.urinePositiveByStrip.heroin} / ${report.lampiran24B.urinePositiveByStrip.thc} / ${report.lampiran24B.urinePositiveByStrip.benzo} / ${report.lampiran24B.urinePositiveByStrip.meth} / ${report.lampiran24B.urinePositiveByStrip.amp}`,
                ],
                [
                  'HIV (Disaring / Positif)',
                  `${report.lampiran24B.infectiousCounts.hivScreened} / ${report.lampiran24B.infectiousCounts.hivPositive}`,
                ],
                [
                  'Hepatitis B (Disaring / Positif)',
                  `${report.lampiran24B.infectiousCounts.hepBScreened} / ${report.lampiran24B.infectiousCounts.hepBPositive}`,
                ],
                [
                  'Hepatitis C (Disaring / Positif)',
                  `${report.lampiran24B.infectiousCounts.hepCScreened} / ${report.lampiran24B.infectiousCounts.hepCPositive}`,
                ],
                [
                  'TB (Disaring / Abnormal)',
                  `${report.lampiran24B.infectiousCounts.tbScreened} / ${report.lampiran24B.infectiousCounts.tbAbnormal}`,
                ],
                [
                  'Baki Awal Sirap Methadone (ml)',
                  `${report.lampiran24B.ledgerSummary.openingBalanceMl} ml`,
                ],
                [
                  'Jumlah Stok Masuk (ml)',
                  `${report.lampiran24B.ledgerSummary.totalInMl} ml`,
                ],
                [
                  'Jumlah Stok Keluar DOT+DBB (ml)',
                  `${report.lampiran24B.ledgerSummary.totalOutMl} ml`,
                ],
                [
                  'Baki Akhir Sirap Methadone (ml)',
                  `${report.lampiran24B.ledgerSummary.closingBalanceMl} ml`,
                ],
              ].map(([label, val]) => (
                <tr key={String(label)}>
                  <td className="bg-slate-50 px-3 py-2 font-medium text-slate-700">
                    {label}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-tabular font-bold text-slate-900">
                    {val}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-10 pt-8 text-xs">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disediakan Oleh:</p>
          <p className="mt-1 text-slate-600">
            Nama &amp; Jawatan: {session?.fullName}
          </p>
          <p className="text-slate-600">
            Tarikh: {formatMalayDate(getTodayIsoDate())}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disahkan Oleh (Ketua Klinik / FMS):</p>
          <p className="mt-1 text-slate-600">Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'harian', label: 'Harian Operasi' },
            { id: 'reten', label: 'Reten 24A/24B' },
            { id: 'individu', label: 'Laporan Individu' },
            { id: 'beban_kerja', label: 'Beban Kerja PPP/MO/Farmasi' },
            { id: 'insiden', label: 'Insiden (Lamp. 26)' },
            { id: 'dokumen', label: 'Dokumen Rasmi' },
            { id: 'audit', label: `Log Audit (${db.auditLogs.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as ReportTab)}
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
      </div>

      {activeTab === 'harian' && (
        <div className="space-y-5">
          {/* Bar Kawalan Laporan Harian */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="text-xs font-semibold text-slate-700">
                Tarikh Operasi:
              </label>
              <input
                type="date"
                value={selectedDailyDate}
                onChange={(e) => setSelectedDailyDate(e.target.value)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-mono-tabular font-medium"
              />
              <button
                type="button"
                onClick={() => setSelectedDailyDate(getTodayIsoDate())}
                className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Hari Ini
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {permissions.canDoDailyReconciliation && (
                <button
                  type="button"
                  onClick={() => {
                    setPhysicalBalanceInput(String(currentSystemBalanceMl));
                    setShowStockAdjustPanel((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                >
                  <span>
                    {showStockAdjustPanel
                      ? 'Tutup Panel Pelarasan Stok'
                      : 'Pelarasan Stok / Semakan Fizikal'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  exportDailyClinicReportCsv(
                    dailyReport,
                    facility,
                    dailyOperationNotes,
                    dailyStockBalanceNote,
                  );
                  showToast(
                    'success',
                    'CSV Laporan Harian Dieksport',
                    `Laporan harian bagi ${dailyReport.dateLabel} dimuat turun.`,
                  );
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Eksport CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportDailyClinicReportExcel(
                    dailyReport,
                    facility,
                    dailyOperationNotes,
                    dailyStockBalanceNote,
                  );
                  showToast(
                    'success',
                    'Excel Laporan Harian Dieksport',
                    `Fail Excel lengkap bagi ${dailyReport.dateLabel} dimuat turun.`,
                  );
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300 bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                <span>Eksport Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const auditReport = compileDailyPsychotropicAuditReport(
                      db,
                      selectedDailyDate,
                    );
                    const fileName = exportDailyPsychotropicAuditPdf(
                      auditReport,
                      facility,
                      session,
                      dailyStockBalanceNote,
                    );
                    updateDb((prev) =>
                      appendAuditLog(
                        prev,
                        session,
                        'Lejar',
                        'EKSPORT_PDF_AUDIT_LEJAR',
                        `PDF Jejak Audit Lejar Psikotropik (${auditReport.dateLabel}) dieksport dari Laporan Harian: ${fileName} (Baki tutup: ${auditReport.summary.closingBalanceMl.toFixed(2)} ml).`,
                      ),
                    );
                    showToast(
                      'success',
                      'PDF Audit Lejar Psikotropik Dijana',
                      `Fail ${fileName} mengikut format KKM Lampiran 22 berjaya dimuat turun.`,
                    );
                  } catch (err) {
                    showToast(
                      'error',
                      'Gagal Menjana PDF Audit',
                      err instanceof Error
                        ? err.message
                        : 'Ralat semasa menjana dokumen PDF.',
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>PDF Audit Lejar</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintPreviewTarget('harian')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>
          </div>

          {/* Panel Semakan Fizikal & Pelarasan Stok Kurang (Stock Adjustment + Alasan Kurang) */}
          {showStockAdjustPanel && permissions.canDoDailyReconciliation && (
            <form
              onSubmit={handleSaveDailyStockAction}
              className="no-print rounded-xl border border-amber-200 bg-[#FFFBEB]/60 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-2.5">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-amber-950">
                    Semakan Fizikal (Check &amp; Found) &amp; Pelarasan Stok Kurang —{' '}
                    {dailyReport.dateLabel}
                  </h4>
                  <p className="text-[11px] text-amber-900">
                    Baki Semasa Sistem (Lejar Lamp. 22):{' '}
                    <strong className="font-mono-tabular">
                      {currentSystemBalanceMl.toFixed(2)} ml
                    </strong>
                    . Rekodkan baki fizikal atau pelarasan jika kuantiti kurang berserta alasan yang sah.
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-white p-1 border border-amber-200">
                  <button
                    type="button"
                    onClick={() => setStockAdjustMode('check_found')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      stockAdjustMode === 'check_found'
                        ? 'bg-[#0F766E] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Semakan Fizikal (Check &amp; Found)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockAdjustMode('shortfall_deduct')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      stockAdjustMode === 'shortfall_deduct'
                        ? 'bg-[#E11D48] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Tolak Pelarasan Kuantiti Kurang
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {stockAdjustMode === 'check_found' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-800">
                      Baki Fizikal Sebenar di Kaunter (ml) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      required
                      value={physicalBalanceInput}
                      onChange={(e) => setPhysicalBalanceInput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-800">
                      Kuantiti Stok Kurang Untuk Dilaras (ml) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0.01}
                      required
                      value={shortfallMlInput}
                      onChange={(e) => setShortfallMlInput(e.target.value)}
                      placeholder="cth: 5.00"
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular"
                    />
                  </div>
                )}

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-800">
                    Alasan Kuantiti Kurang / Catatan Pelarasan Stok *
                  </label>
                  <input
                    type="text"
                    value={shortfallReasonInput}
                    onChange={(e) => setShortfallReasonInput(e.target.value)}
                    placeholder="cth: Tumpahan 5 ml semasa pencairan dos / residu baki botol kosong / tiada selisih (seimbang)."
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowStockAdjustPanel(false)}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
                >
                  {stockAdjustMode === 'check_found'
                    ? 'Sahkan Semakan Fizikal'
                    : 'Rekod Pelarasan Stok Kurang'}
                </button>
              </div>
            </form>
          )}

          {/* Input Catatan Baki Stok Semasa & Operasi Klinik */}
          <div className="no-print grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Catatan Baki Stok Semasa
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setDailyStockBalanceNote(
                      dailyReport.ledgerAndStock.defaultStockStatusNote,
                    )
                  }
                  className="text-[11px] font-semibold text-[#0F766E] hover:underline"
                >
                  Isi Auto Baki Live
                </button>
              </div>
              <textarea
                rows={2}
                value={dailyStockBalanceNote}
                onChange={(e) => setDailyStockBalanceNote(e.target.value)}
                placeholder={dailyReport.ledgerAndStock.defaultStockStatusNote}
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <label className="block text-xs font-semibold text-slate-800">
                Catatan Operasi Harian
              </label>
              <textarea
                rows={2}
                value={dailyOperationNotes}
                onChange={(e) => setDailyOperationNotes(e.target.value)}
                placeholder="cth: Operasi berjalan lancar. Pesakit tidak hadir telah dihubungi melalui telefon untuk pengesahan kehadiran esok."
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Paparan Lengkap Laporan Harian */}
          <div className="print-area">
            <DailyClinicReportPrint
              report={dailyReport}
              operationNotes={dailyOperationNotes}
              stockBalanceNote={dailyStockBalanceNote}
            />
          </div>
        </div>
      )}

      {activeTab === 'reten' && (
        <div className="space-y-5">
          <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium"
              >
                {MALAY_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular font-medium"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500">
                Penghantaran: <strong>PKD &lt;5hb</strong> · <strong>JKN &lt;10hb</strong> · <strong>KKM &lt;15hb</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setBatchRetenModalOpen(true)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#0F766E] bg-teal-50/60 px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-teal-100/70"
              >
                <Layers className="h-4 w-4" />
                <span>Cetak Kelompok (Batch PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportMonthlyReportCsv(report, facility);
                  showToast('success', 'CSV Dieksport', `Reten ${report.monthLabel} dimuat turun.`);
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-[#0F766E]" />
                <span>Eksport CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintPreviewTarget('reten')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
              >
                <Printer className="h-4 w-4" />
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>
          </div>

          {/* Status Penghantaran Reten Bulanan (PKD · JKN · KKM) */}
          <div className="no-print rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Pengesahan Status Penghantaran Reten — {report.monthLabel}
                </h3>
                <p className="text-xs text-slate-500">
                  Amaran pop-up Admin/Farmasi akan ditutup secara automatik bagi peringkat yang telah disahkan dihantar.
                </p>
              </div>
              {!canManageRetenSubmission && (
                <span className="text-[11px] font-medium text-slate-500">
                  Pengesahan hanya dibuka kepada Admin &amp; Pegawai Farmasi
                </span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              {(
                [
                  {
                    tier: 'PKD' as RetenTier,
                    agency: 'Pejabat Kesihatan Daerah',
                    dueHint: 'Sebelum 5hb bulan berikutnya',
                    submittedAt: selectedRetenSubmission?.pkdSubmittedAt,
                    submittedBy: selectedRetenSubmission?.pkdSubmittedBy,
                  },
                  {
                    tier: 'JKN' as RetenTier,
                    agency: 'Jabatan Kesihatan Negeri',
                    dueHint: 'Sebelum 10hb bulan berikutnya',
                    submittedAt: selectedRetenSubmission?.jknSubmittedAt,
                    submittedBy: selectedRetenSubmission?.jknSubmittedBy,
                  },
                  {
                    tier: 'KKM' as RetenTier,
                    agency: 'Kementerian Kesihatan Malaysia',
                    dueHint: 'Sebelum 15hb bulan berikutnya',
                    submittedAt: selectedRetenSubmission?.kkmSubmittedAt,
                    submittedBy: selectedRetenSubmission?.kkmSubmittedBy,
                  },
                ]
              ).map((item) => {
                const isDone = Boolean(item.submittedAt);
                return (
                  <div
                    key={item.tier}
                    className={`flex flex-col justify-between gap-3 rounded-lg border p-3.5 ${
                      isDone
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-[#E2E8F0] bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {item.tier} — {item.agency}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {item.dueHint}
                        </p>
                      </div>
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                      ) : (
                        <Clock className="h-4 w-4 shrink-0 text-[#D97706]" />
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                      {isDone ? (
                        <span className="truncate text-[11px] font-mono-tabular text-emerald-800">
                          {formatTimestampMY(item.submittedAt)} · {item.submittedBy}
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-amber-800">
                          Belum disahkan dihantar
                        </span>
                      )}

                      {canManageRetenSubmission && (
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleRetenTier(item.tier, !isDone)
                          }
                          className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isDone
                              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              : 'border-[#0F766E] bg-[#0F766E] text-white hover:bg-[#115E59]'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <RotateCcw className="h-3 w-3" />
                              <span>Tetap Semula</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Sahkan Dihantar</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="print-area space-y-6 rounded-xl border border-[#E2E8F0] bg-white p-6">
            <OfficialLetterhead
              documentCode="LAMPIRAN 24A & 24B"
              documentTitle={`RETEN BULANAN PROGRAM RAWATAN METHADONE — ${report.monthLabel.toUpperCase()}`}
              referenceNumber={`${facility.facilityCode}/RETEN/${selectedYear}${String(selectedMonth).padStart(2, '0')}`}
            />
            {renderRetenBody()}
          </div>
        </div>
      )}

      {activeTab === 'individu' && (
        <div className="space-y-5">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium"
              >
                {MALAY_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular font-medium"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <select
                value={resolvedIndividualPatientId}
                onChange={(e) => setIndividualPatientId(e.target.value)}
                className="min-w-[260px] rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-slate-800"
              >
                {db.patients.length === 0 ? (
                  <option value="">Tiada pesakit berdaftar</option>
                ) : (
                  db.patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.methadoneId} — {p.fullName} ({p.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={allPatientsMonthlyRows.length === 0}
                onClick={() => {
                  exportAllPatientsMonthlySummaryCsv(
                    allPatientsMonthlyRows,
                    report.monthLabel,
                    selectedYear,
                    selectedMonth,
                    facility,
                  );
                  showToast(
                    'success',
                    'CSV Ringkasan Semua Pesakit Dieksport',
                    `Ringkasan ${allPatientsMonthlyRows.length} pesakit bagi ${report.monthLabel} dimuat turun.`,
                  );
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>CSV Semua Pesakit</span>
              </button>
              <button
                type="button"
                disabled={!individualReport}
                onClick={() => {
                  if (!individualReport) return;
                  exportIndividualPatientMonthlyCsv(individualReport, facility);
                  showToast(
                    'success',
                    'CSV Laporan Individu Dieksport',
                    `${individualReport.patient.fullName} (${individualReport.monthLabel})`,
                  );
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Eksport CSV Individu</span>
              </button>
              <button
                type="button"
                disabled={!individualReport}
                onClick={() => setPrintPreviewTarget('individu')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59] disabled:opacity-50"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>
          </div>

          {/* Jadual Ringkasan Semua Pesakit Berdaftar */}
          <div className="no-print rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#0F766E]" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Ringkasan Bulanan Pesakit — {report.monthLabel}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={individualStatusFilter}
                  onChange={(e) => setIndividualStatusFilter(e.target.value)}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  {[
                    'Semua',
                    'Aktif',
                    'Tamat',
                    'Digantung',
                    'Berpindah',
                    'Meninggal Dunia',
                  ].map((st) => (
                    <option key={st} value={st}>
                      Status: {st}
                    </option>
                  ))}
                </select>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={individualSearch}
                    onChange={(e) => setIndividualSearch(e.target.value)}
                    placeholder="Cari nama, No. K/P atau MTM ID..."
                    className="w-full rounded-lg border border-[#E2E8F0] py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>
              </div>
            </div>

            {filteredPatientRows.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-slate-500">
                Tiada pesakit berdaftar ditemui untuk carian semasa.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-slate-50 text-[11px] text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">ID &amp; Nama Pesakit</th>
                      <th className="px-3 py-2 font-medium">Fasa / Status</th>
                      <th className="px-3 py-2 font-medium text-right">Dos</th>
                      <th className="px-3 py-2 font-medium text-right">DOT</th>
                      <th className="px-3 py-2 font-medium text-right">DBB (Btl)</th>
                      <th className="px-3 py-2 font-medium text-right">Sirap (ml)</th>
                      <th className="px-3 py-2 font-medium text-right">Susulan</th>
                      <th className="px-3 py-2 font-medium text-right">Urin (+ve)</th>
                      <th className="px-3 py-2 font-medium text-right">Makmal / EKG</th>
                      <th className="px-3 py-2 font-medium text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPatientRows.map((row) => {
                      const isSelected = row.patientId === resolvedIndividualPatientId;
                      return (
                        <tr
                          key={row.patientId}
                          className={
                            isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                          }
                        >
                          <td className="px-3 py-2">
                            <p className="font-mono-tabular font-semibold text-[#0F766E]">
                              {row.methadoneId}
                            </p>
                            <p className="font-medium text-slate-900">{row.fullName}</p>
                            <p className="font-mono-tabular text-[11px] text-slate-500">
                              {row.icNumber}
                            </p>
                          </td>
                          <td className="px-3 py-2">
                            <p className="font-medium text-slate-800">{row.phase}</p>
                            <StatusBadge
                              tone={
                                row.status === 'Aktif'
                                  ? 'success'
                                  : row.status === 'Digantung'
                                    ? 'warning'
                                    : 'danger'
                              }
                              label={row.status}
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono-tabular font-semibold">
                            {row.currentDoseMg} mg
                          </td>
                          <td className="px-3 py-2 text-right font-mono-tabular">
                            {row.dotSessions}
                          </td>
                          <td className="px-3 py-2 text-right font-mono-tabular">
                            {row.dbbSessions} ({row.dbbBottlesTotal})
                          </td>
                          <td className="px-3 py-2 text-right font-mono-tabular font-medium">
                            {row.totalSyrupMl}
                          </td>
                          <td className="px-3 py-2 text-right font-mono-tabular">
                            {row.followUpCount}
                          </td>
                          <td className="px-3 py-2 text-right font-mono-tabular">
                            {row.urineCount}{' '}
                            <span
                              className={
                                row.urinePositiveCount > 0
                                  ? 'font-semibold text-[#E11D48]'
                                  : 'text-slate-500'
                              }
                            >
                              ({row.urinePositiveCount})
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono-tabular">
                            {row.labCount} / {row.ekgCount}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                selectAndScrollToPatientReport(row.patientId)
                              }
                              className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                isSelected
                                  ? 'bg-[#0F766E] text-white'
                                  : 'border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {isSelected ? 'Sedang Dipapar' : 'Buka Laporan'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div ref={individualReportRef} className="space-y-3">
            {individualReport && allPatientsMonthlyRows.length > 1 && (
              <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs">
                <span className="font-medium text-slate-700">
                  Paparan Individu:{' '}
                  <strong className="font-mono-tabular text-[#0F766E]">
                    {individualReport.patient.methadoneId}
                  </strong>{' '}
                  — {individualReport.patient.fullName} (
                  <span className="font-mono-tabular">
                    {currentPatientIndex + 1}/{allPatientsMonthlyRows.length}
                  </span>
                  )
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPatientIndex <= 0}
                    onClick={() => {
                      const prevRow =
                        allPatientsMonthlyRows[currentPatientIndex - 1];
                      if (prevRow) setIndividualPatientId(prevRow.patientId);
                    }}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Sebelumnya</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      currentPatientIndex < 0 ||
                      currentPatientIndex >= allPatientsMonthlyRows.length - 1
                    }
                    onClick={() => {
                      const nextRow =
                        allPatientsMonthlyRows[currentPatientIndex + 1];
                      if (nextRow) setIndividualPatientId(nextRow.patientId);
                    }}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <span>Seterusnya</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {individualReport ? (
              <IndividualPatientMonthlyReportPrint report={individualReport} />
            ) : (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-10 text-center text-xs text-slate-500">
                Tiada pesakit berdaftar ditemui. Daftar pesakit atau muatkan Data Demo untuk menjana laporan individu bulanan.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'beban_kerja' && (
        <div className="space-y-5">
          {/* Bar Kawalan & Penapis Reten Beban Kerja */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setWorkloadRoleView('ppp')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    workloadRoleView === 'ppp'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ClipboardList className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Beban Kerja PPP (Urin, RTK &amp; RPR)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWorkloadRoleView('mo')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    workloadRoleView === 'mo'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Stethoscope className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Beban Kerja Pegawai Perubatan (Susulan)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWorkloadRoleView('farmasi')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    workloadRoleView === 'farmasi'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Pill className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Beban Tugas Pegawai Farmasi (Line Listing)</span>
                </button>
              </div>

              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium"
              >
                {MALAY_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular font-medium"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {workloadRoleView === 'ppp' ? (
                <>
                  <button
                    type="button"
                    disabled={pppWorkloadReport.items.length === 0}
                    onClick={() => {
                      exportPppWorkloadExcel(pppWorkloadReport, facility);
                      showToast(
                        'success',
                        'Fail Excel (.xlsx) Dijana',
                        `Line listing beban kerja PPP (${pppWorkloadReport.monthLabel}) dimuat turun dengan cap masa.`,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>Eksport Excel (.xlsx) PPP</span>
                  </button>
                  <button
                    type="button"
                    disabled={pppWorkloadReport.items.length === 0}
                    onClick={() => setPrintPreviewTarget('ppp_workload')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59] disabled:opacity-50"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Cetak / Simpan PDF</span>
                  </button>
                </>
              ) : workloadRoleView === 'mo' ? (
                <>
                  <button
                    type="button"
                    disabled={moWorkloadReport.items.length === 0}
                    onClick={() => {
                      exportMoWorkloadExcel(moWorkloadReport, facility);
                      showToast(
                        'success',
                        'Fail Excel (.xlsx) Dijana',
                        `Line listing beban kerja Pegawai Perubatan (${moWorkloadReport.monthLabel}) dimuat turun.`,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>Eksport Excel (.xlsx) MO</span>
                  </button>
                  <button
                    type="button"
                    disabled={moWorkloadReport.items.length === 0}
                    onClick={() => setPrintPreviewTarget('mo_workload')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59] disabled:opacity-50"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Cetak / Simpan PDF</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      exportPharmacistWorkloadExcel(
                        pharmacistWorkloadReport,
                        facility,
                      );
                      showToast(
                        'success',
                        'Excel Line Listing Farmasi Dijana',
                        `Reten Line Listing Beban Tugas Pegawai Farmasi (${pharmacistWorkloadReport.monthLabel}) lengkap dengan 8 kolum dimuat turun.`,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>Eksport Excel (.xlsx) Farmasi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintPreviewTarget('pharmacist_workload')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Cetak / Simpan PDF</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {workloadRoleView === 'ppp' ? (
            <div className="space-y-4">
              {/* KPI Beban Kerja PPP */}
              <div className="no-print grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  {
                    label: 'Jumlah Dilaksanakan',
                    val: pppWorkloadReport.counts.totalExecuted,
                    accent: 'text-[#0F766E]',
                  },
                  {
                    label: 'Ujian Urin 5-Strip',
                    val: pppWorkloadReport.counts.urineTests,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'RTK HIV',
                    val: pppWorkloadReport.counts.rtkHiv,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'RTK Hepatitis B',
                    val: pppWorkloadReport.counts.rtkHepB,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'RTK Hepatitis C',
                    val: pppWorkloadReport.counts.rtkHepC,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'RPR (Sifilis)',
                    val: pppWorkloadReport.counts.rprTests,
                    accent: 'text-slate-900',
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3"
                  >
                    <p className="text-[11px] font-medium text-slate-500">
                      {k.label}
                    </p>
                    <p
                      className={`mt-1 font-mono-tabular text-2xl font-bold ${k.accent}`}
                    >
                      {k.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div className="no-print flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Line Listing Saringan PPP — {pppWorkloadReport.monthLabel}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pppCategoryFilter}
                      onChange={(e) =>
                        setPppCategoryFilter(
                          e.target.value as 'Semua' | PppScreeningTestCategory,
                        )
                      }
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium"
                    >
                      {[
                        'Semua',
                        'Ujian Urin 5-Strip',
                        'RTK HIV',
                        'RTK Hepatitis B',
                        'RTK Hepatitis C',
                        'RPR (Sifilis)',
                      ].map((cat) => (
                        <option key={cat} value={cat}>
                          Ujian: {cat}
                        </option>
                      ))}
                    </select>
                    <div className="relative w-64">
                      <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={workloadSearch}
                        onChange={(e) => setWorkloadSearch(e.target.value)}
                        placeholder="Cari pesakit, MTM ID atau PPP..."
                        className="w-full rounded-lg border border-[#E2E8F0] py-1.5 pl-8 pr-3 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {filteredPppItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
                    Tiada rekod ujian urin, RTK HIV/Hep B/C atau RPR dilaksanakan bagi {pppWorkloadReport.monthLabel}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E2E8F0] bg-slate-50 text-[11px] text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-medium">Bil</th>
                          <th className="px-3 py-2 font-medium">Tarikh &amp; Cap Masa</th>
                          <th className="px-3 py-2 font-medium">ID &amp; Nama Pesakit</th>
                          <th className="px-3 py-2 font-medium">Kategori Ujian</th>
                          <th className="px-3 py-2 font-medium">Keputusan</th>
                          <th className="px-3 py-2 font-medium">Butiran</th>
                          <th className="px-3 py-2 font-medium">Dilaksanakan Oleh</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPppItems.map((item, idx) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono-tabular text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                              <p className="font-medium text-slate-900">
                                {formatShortDate(item.recordDate)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatTimestampMY(item.recordedAtTimestamp)}
                              </p>
                            </td>
                            <td className="px-3 py-2">
                              <p className="font-mono-tabular font-semibold text-[#0F766E]">
                                {item.methadoneId}
                              </p>
                              <p className="font-medium text-slate-900">
                                {item.patientName}
                              </p>
                              <p className="font-mono-tabular text-[11px] text-slate-500">
                                {item.icNumber}
                              </p>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <p className="font-semibold text-slate-900">
                                {item.testCategory}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {item.scheduleOrContext}
                              </p>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <StatusBadge
                                tone={
                                  item.result.includes('Positif')
                                    ? 'danger'
                                    : 'success'
                                }
                                label={item.result}
                              />
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-700 max-w-xs">
                              {item.details}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                              {item.performedBy}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : workloadRoleView === 'mo' ? (
            <div className="space-y-4">
              {/* KPI Beban Kerja Pegawai Perubatan */}
              <div className="no-print grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  {
                    label: 'Jumlah Susulan MO',
                    val: moWorkloadReport.counts.totalFollowUps,
                    accent: 'text-[#0F766E]',
                  },
                  {
                    label: 'Pesakit Unik Disusul',
                    val: moWorkloadReport.counts.uniquePatients,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'Fasa Induksi',
                    val: moWorkloadReport.counts.phaseBreakdown.Induksi,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'Fasa Pentitratan',
                    val: moWorkloadReport.counts.phaseBreakdown.Pentitratan,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'Fasa Pengekalan',
                    val: moWorkloadReport.counts.phaseBreakdown.Pengekalan,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'Purata OTI / WHOQOL',
                    val: `${moWorkloadReport.counts.avgOtiScore ?? '—'} / ${moWorkloadReport.counts.avgWhoqolScore ?? '—'}`,
                    accent: 'text-slate-900',
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3"
                  >
                    <p className="text-[11px] font-medium text-slate-500">
                      {k.label}
                    </p>
                    <p
                      className={`mt-1 font-mono-tabular text-2xl font-bold ${k.accent}`}
                    >
                      {k.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div className="no-print flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Line Listing Susulan MO — {moWorkloadReport.monthLabel}
                  </h3>
                  <div className="relative w-72">
                    <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={workloadSearch}
                      onChange={(e) => setWorkloadSearch(e.target.value)}
                      placeholder="Cari pesakit, MTM ID atau doktor..."
                      className="w-full rounded-lg border border-[#E2E8F0] py-1.5 pl-8 pr-3 text-xs"
                    />
                  </div>
                </div>

                {filteredMoItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
                    Tiada rekod rawatan susulan Pegawai Perubatan bagi {moWorkloadReport.monthLabel}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E2E8F0] bg-slate-50 text-[11px] text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-medium">Bil</th>
                          <th className="px-3 py-2 font-medium">Tarikh &amp; Cap Masa</th>
                          <th className="px-3 py-2 font-medium">ID &amp; Nama Pesakit</th>
                          <th className="px-3 py-2 font-medium">Minggu / Fasa / Dos</th>
                          <th className="px-3 py-2 font-medium">Skor OTI / WHOQOL</th>
                          <th className="px-3 py-2 font-medium">Catatan Klinikal</th>
                          <th className="px-3 py-2 font-medium">Susulan Seterusnya</th>
                          <th className="px-3 py-2 font-medium">Pegawai Perubatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredMoItems.map((item, idx) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono-tabular text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                              <p className="font-medium text-slate-900">
                                {formatShortDate(item.visitDate)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatTimestampMY(item.recordedAtTimestamp)}
                              </p>
                            </td>
                            <td className="px-3 py-2">
                              <p className="font-mono-tabular font-semibold text-[#0F766E]">
                                {item.methadoneId}
                              </p>
                              <p className="font-medium text-slate-900">
                                {item.patientName}
                              </p>
                              <p className="font-mono-tabular text-[11px] text-slate-500">
                                {item.icNumber}
                              </p>
                            </td>
                            <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                              <p className="font-semibold text-slate-900">
                                Minggu {item.treatmentWeek} · {item.currentPhase}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Dos: {item.currentDoseMg} mg
                              </p>
                            </td>
                            <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                              <p>OTI: {item.otiScore ?? '—'}</p>
                              <p className="text-[11px] text-slate-500">
                                WHOQOL: {item.whoqolScore ?? '—'}
                              </p>
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-700 max-w-xs">
                              {item.clinicalNotes || '—'}
                            </td>
                            <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                              <p>Klinik: {formatShortDate(item.nextDoctorFollowUpDate)}</p>
                              <p className="text-[11px] text-slate-500">
                                Urin: {formatShortDate(item.nextUrineDueDate)}
                              </p>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                              {item.clinicianName}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* KPI Beban Tugas Pegawai Farmasi */}
              <div className="no-print grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  {
                    label: 'Sesi Pendispensan',
                    val: pharmacistWorkloadReport.counts.dispensingEvents,
                    accent: 'text-[#0F766E]',
                  },
                  {
                    label: 'Pesakit Unik',
                    val: pharmacistWorkloadReport.counts.uniquePatientsDispensed,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'DOT Kaunter',
                    val: pharmacistWorkloadReport.counts.dotCount,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'Botol DBB Dibekal',
                    val: pharmacistWorkloadReport.counts.dbbBottlesIssued,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'Isipadu Sirap (ml)',
                    val: `${pharmacistWorkloadReport.counts.totalDispensedMl.toFixed(1)} ml`,
                    accent: 'text-slate-900',
                  },
                  {
                    label: 'Bypass PF & Inden',
                    val:
                      pharmacistWorkloadReport.counts.bypassApprovals +
                      pharmacistWorkloadReport.counts.indentCount,
                    accent: 'text-slate-900',
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3"
                  >
                    <p className="text-[11px] font-medium text-slate-500">
                      {k.label}
                    </p>
                    <p
                      className={`mt-1 font-mono-tabular text-2xl font-bold ${k.accent}`}
                    >
                      {k.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div className="no-print flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Reten Line Listing Beban Tugas Pegawai Farmasi — {pharmacistWorkloadReport.monthLabel}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Diselaraskan merentasi Pendaftaran, Kaunter Dispensi &amp; Lejar Psikotropik (5mg/ml).
                    </p>
                  </div>
                  <div className="relative w-72">
                    <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={workloadSearch}
                      onChange={(e) => setWorkloadSearch(e.target.value)}
                      placeholder="Cari No. Fail, Nama, No. Rx, Pengesah..."
                      className="w-full rounded-lg border border-[#E2E8F0] py-1.5 pl-8 pr-3 text-xs"
                    />
                  </div>
                </div>

                {filteredPharmacistDispensingLines.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
                    Tiada rekod pendispensan Pegawai Farmasi bagi {pharmacistWorkloadReport.monthLabel}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E2E8F0] bg-slate-50 text-[11px] text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-medium">Bil</th>
                          <th className="px-3 py-2 font-medium">No File</th>
                          <th className="px-3 py-2 font-medium">TimeStamping Dispensing</th>
                          <th className="px-3 py-2 font-medium">Nama</th>
                          <th className="px-3 py-2 font-medium">Alamat</th>
                          <th className="px-3 py-2 font-medium">No Siri Perscription</th>
                          <th className="px-3 py-2 font-medium">Dose MG / ML (5mg/ml)</th>
                          <th className="px-3 py-2 font-medium">Disahkan Oleh</th>
                          <th className="px-3 py-2 font-medium">Dispen Oleh</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPharmacistDispensingLines.map((row, idx) => (
                          <tr key={row.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-mono-tabular text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5 font-mono-tabular font-semibold text-[#0F766E] whitespace-nowrap">
                              {row.fileNo}
                            </td>
                            <td className="px-3 py-2.5 font-mono-tabular whitespace-nowrap text-slate-700">
                              {row.dispensedTimestampLabel}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                              {row.patientName}
                            </td>
                            <td className="px-3 py-2.5 text-[11px] text-slate-600 max-w-[220px]">
                              {row.address}
                            </td>
                            <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                              {row.prescriptionSerialNo}
                            </td>
                            <td className="px-3 py-2.5 font-mono-tabular whitespace-nowrap">
                              <p className="font-semibold text-slate-900">
                                {row.doseMgMlLabel}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {row.regimenLabel}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                              {row.verifiedBy}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                              {row.dispensedBy}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'insiden' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="no-print lg:col-span-6 space-y-5">
            <form
              onSubmit={handleCreateIncident}
              className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                <AlertOctagon className="h-5 w-5 text-[#E11D48]" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Borang Notifikasi Insiden (Lampiran 26)
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tarikh Kejadian
                  </label>
                  <input
                    type="date"
                    required
                    value={incDate}
                    onChange={(e) => setIncDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Masa Kejadian
                  </label>
                  <input
                    type="time"
                    required
                    value={incTime}
                    onChange={(e) => setIncTime(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kategori Insiden *
                  </label>
                  <select
                    value={incCategory}
                    onChange={(e) =>
                      setIncCategory(e.target.value as IncidentCategory)
                    }
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                  >
                    {INCIDENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Pesakit Terlibat (Opsyenal)
                  </label>
                  <select
                    value={incPatientId}
                    onChange={(e) => setIncPatientId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                  >
                    <option value="">— Tiada / Umum —</option>
                    {db.patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.methadoneId} — {p.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Lokasi Kejadian *
                </label>
                <input
                  type="text"
                  required
                  value={incLocation}
                  onChange={(e) => setIncLocation(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Kronologi &amp; Huraian Kejadian *
                </label>
                <textarea
                  rows={3}
                  required
                  value={incDescription}
                  onChange={(e) => setIncDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Tindakan Segera Diambil *
                </label>
                <textarea
                  rows={2}
                  required
                  value={incAction}
                  onChange={(e) => setIncAction(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={incPolice}
                      onChange={(e) => setIncPolice(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                    />
                    <span>Laporan Polis Dibuat</span>
                  </label>
                  {incPolice && (
                    <input
                      type="text"
                      value={incPoliceNo}
                      onChange={(e) => setIncPoliceNo(e.target.value)}
                      placeholder="No. Repot Polis"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-mono-tabular"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Status Laporan
                  </label>
                  <select
                    value={incStatus}
                    onChange={(e) =>
                      setIncStatus(e.target.value as IncidentStatus)
                    }
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                  >
                    <option value="Draf">Draf</option>
                    <option value="Dihantar ke PKD/JKN">
                      Dihantar ke PKD/JKN
                    </option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
                <button
                  type="submit"
                  className="whitespace-nowrap rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
                >
                  Simpan Notifikasi Insiden
                </button>
              </div>
            </form>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">
                Senarai Laporan Insiden ({db.incidentReports.length})
              </h4>
              {db.incidentReports.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Tiada insiden direkodkan.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {db.incidentReports.map((inc) => (
                    <div
                      key={inc.id}
                      className="rounded-lg border border-[#E2E8F0] p-3 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {inc.category}
                        </span>
                        <StatusBadge
                          tone={
                            inc.status === 'Dihantar ke PKD/JKN'
                              ? 'success'
                              : 'warning'
                          }
                          label={inc.status}
                        />
                      </div>
                      <p className="font-mono-tabular text-[11px] text-slate-500">
                        {formatShortDate(inc.incidentDate)} {inc.incidentTime} · {inc.location}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPrintIncident(inc)}
                          className="rounded border border-[#E2E8F0] px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Pratonton &amp; Cetak
                        </button>
                        {inc.status === 'Draf' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDb((prev) =>
                                updateIncidentStatus(
                                  prev,
                                  session,
                                  inc.id,
                                  'Dihantar ke PKD/JKN',
                                ),
                              )
                            }
                            className="rounded bg-[#0F766E] px-2.5 py-1 font-medium text-white hover:bg-[#115E59]"
                          >
                            Tanda Dihantar ke PKD/JKN
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            {printIncident || db.incidentReports[0] ? (
              <div className="space-y-3">
                <div className="no-print flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5">
                  <span className="text-xs font-medium text-slate-700">
                    Pratonton Lampiran 26
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrintPreviewTarget('insiden')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#115E59]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Cetak Lampiran 26</span>
                  </button>
                </div>
                <div className="print-area">
                  <IncidentFormPrint
                    incident={printIncident || db.incidentReports[0]}
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-10 text-center text-xs text-slate-500">
                Rekodkan atau pilih insiden di sebelah kiri untuk pratonton Borang Lampiran 26.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'dokumen' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="no-print lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                <FileText className="h-5 w-5 text-[#0F766E]" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Penjana Dokumen Rasmi KKM
                </h3>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Pilih Pesakit
                </label>
                <select
                  value={docPatient?.id || ''}
                  onChange={(e) => setDocPatientId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                >
                  {db.patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.methadoneId} — {p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Jenis Templat Dokumen
                </label>
                <select
                  value={docType}
                  onChange={(e) =>
                    setDocType(
                      e.target.value as
                        | 'id'
                        | 'transfer'
                        | 'travel'
                        | 'employer'
                        | 'bottle_return',
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                >
                  <option value="id">Kad ID Pesakit Methadone (Lamp. 7)</option>
                  <option value="bottle_return">
                    Slip Persetujuan Mengembalikan Botol DBB (1–6 Botol)
                  </option>
                  <option value="employer">
                    Surat Pengesahan Penerimaan Rawatan &amp; Pelepasan Majikan (Auto-Jana)
                  </option>
                  <option value="transfer">
                    Surat Rujukan Perpindahan (Lamp. 27)
                  </option>
                  <option value="travel">
                    Surat Pengesahan Perjalanan / Umrah / Haji (Lamp. 15, 16 &amp; 18)
                  </option>
                </select>
              </div>

              {docType === 'bottle_return' && (
                <div className="space-y-3 rounded-lg border border-teal-200 bg-teal-50/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                      Butiran Slip Pemulangan Botol DBB
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoPopulateBottleSlip}
                      className="rounded-md border border-[#0F766E] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-teal-50"
                    >
                      Muat Rekod DBB / Bypass
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Bilangan Botol (1–6)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={slipBottles}
                        onChange={(e) =>
                          setSlipBottles(
                            Math.min(6, Math.max(1, Number(e.target.value) || 1)),
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Tarikh Mula Bekalan
                      </label>
                      <input
                        type="date"
                        value={slipStartDate}
                        onChange={(e) => setSlipStartDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 text-xs font-mono-tabular"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={slipIsBypass}
                      onChange={(e) => setSlipIsBypass(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F766E]"
                    />
                    <span>Kelulusan Bypass Pegawai Farmasi (TCA / Perjalanan Mendesak / Peribadi)</span>
                  </label>

                  {slipIsBypass && (
                    <div className="space-y-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Kategori Sebab Bypass
                        </label>
                        <select
                          value={slipBypassReason}
                          onChange={(e) =>
                            setSlipBypassReason(
                              e.target.value as DbbBypassReasonType,
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="TCA">TCA (Temujanji Rasmi)</option>
                          <option value="Perjalanan Mendesak">Perjalanan Mendesak</option>
                          <option value="Perkara Peribadi">Perkara Peribadi</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Alasan &ldquo;Amalan&rdquo; (Justifikasi Farmasi)
                        </label>
                        <input
                          type="text"
                          value={slipAmalanReason}
                          onChange={(e) => setSlipAmalanReason(e.target.value)}
                          placeholder="cth: Amalan budi bicara farmasi — temujanji pakar di hospital luar daerah."
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Ringkasan Bukti Ditunjukkan
                        </label>
                        <input
                          type="text"
                          value={slipEvidenceSummary}
                          onChange={(e) => setSlipEvidenceSummary(e.target.value)}
                          placeholder="cth: Surat temujanji pakar / dokumen rasmi."
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            No. Rujukan Bukti
                          </label>
                          <input
                            type="text"
                            value={slipEvidenceRefNo}
                            onChange={(e) => setSlipEvidenceRefNo(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-mono-tabular"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Pegawai Farmasi Bertugas
                          </label>
                          <input
                            type="text"
                            value={slipPharmacistName}
                            onChange={(e) => setSlipPharmacistName(e.target.value)}
                            placeholder="Nama Pegawai Farmasi"
                            className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {docType === 'employer' && (
                <div className="space-y-3 rounded-lg border border-teal-200 bg-teal-50/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                      Butiran Surat Pelepasan Majikan
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoPopulateEmployerLetter}
                      className="rounded-md border border-[#0F766E] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-teal-50"
                    >
                      Auto-Jana Surat
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Nama Majikan / Syarikat / Agensi
                    </label>
                    <input
                      type="text"
                      value={employerName}
                      onChange={(e) => setEmployerName(e.target.value)}
                      placeholder="cth: Syarikat Logistik Maju Sdn. Bhd."
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Untuk Perhatian / Jawatan Penerima
                    </label>
                    <input
                      type="text"
                      value={employerAttention}
                      onChange={(e) => setEmployerAttention(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Alamat Majikan
                    </label>
                    <textarea
                      rows={2}
                      value={employerAddress}
                      onChange={(e) => setEmployerAddress(e.target.value)}
                      placeholder="Masukkan alamat lengkap majikan..."
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Jadual Kehadiran / Pelepasan Waktu Dimohon
                    </label>
                    <input
                      type="text"
                      value={treatmentTimeWindow}
                      onChange={(e) => setTreatmentTimeWindow(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Sah Dari
                      </label>
                      <input
                        type="date"
                        value={employerValidFrom}
                        onChange={(e) => setEmployerValidFrom(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 text-xs font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Sah Hingga
                      </label>
                      <input
                        type="date"
                        value={employerValidUntil}
                        onChange={(e) => setEmployerValidUntil(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 py-1.5 text-xs font-mono-tabular"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2 text-[11px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={discloseProgramName}
                      onChange={(e) => setDiscloseProgramName(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#0F766E]"
                    />
                    <span>
                      Nyatakan nama program &ldquo;Terapi Gantian Methadone&rdquo; dalam surat (nyah-tanda untuk klasifikasi sulit klinik kesihatan)
                    </span>
                  </label>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Catatan Tambahan (Opsyenal)
                    </label>
                    <input
                      type="text"
                      value={employerNotes}
                      onChange={(e) => setEmployerNotes(e.target.value)}
                      placeholder="cth: Pesakit perlu menghadiri sesi kaunseling bulanan."
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
              )}

              {docType === 'transfer' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Klinik / Hospital Penerima
                    </label>
                    <input
                      type="text"
                      value={receivingFacility}
                      onChange={(e) => setReceivingFacility(e.target.value)}
                      placeholder="cth: Klinik Kesihatan Tampin"
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Sebab Perpindahan
                    </label>
                    <input
                      type="text"
                      value={transferReason}
                      onChange={(e) => setTransferReason(e.target.value)}
                      placeholder="cth: Bertukar alamat kediaman."
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              {docType === 'travel' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Tujuan Perjalanan
                    </label>
                    <input
                      type="text"
                      value={travelPurpose}
                      onChange={(e) => setTravelPurpose(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Destinasi
                    </label>
                    <input
                      type="text"
                      value={travelDest}
                      onChange={(e) => setTravelDest(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Mula
                      </label>
                      <input
                        type="date"
                        value={travelStart}
                        onChange={(e) => setTravelStart(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Tamat
                      </label>
                      <input
                        type="date"
                        value={travelEnd}
                        onChange={(e) => setTravelEnd(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Hari DBB
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={45}
                        value={travelDays}
                        onChange={(e) => setTravelDays(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs font-mono-tabular"
                      />
                    </div>
                  </div>
                </>
              )}

              <button
                type="button"
                disabled={!docPatient}
                onClick={handleOpenDocumentPrintPreview}
                className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                <span>Pratonton &amp; Cetak Dokumen Rasmi</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <h4 className="mb-3 text-sm font-semibold text-slate-900">
                Sejarah Pengeluaran Dokumen ({db.officialDocumentLogs.length})
              </h4>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {db.officialDocumentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-[#E2E8F0] p-2.5 text-xs"
                  >
                    <p className="font-semibold text-slate-900">
                      {log.docType} · {log.patientName}
                    </p>
                    <p className="text-[11px] text-slate-500">{log.details}</p>
                    <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                      {formatTimestampMY(log.issuedAt)} · {log.issuedBy}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="print-area lg:col-span-7">
            {docPatient ? (
              docType === 'id' ? (
                <PatientIdCardPrint patient={docPatient} />
              ) : docType === 'bottle_return' ? (
                <BottleReturnConsentSlipPrint
                  patient={docPatient}
                  bottleCount={slipBottles}
                  doseMg={docPatient.activePrescription.doseMg}
                  syrupPerBottleMl={Number(
                    (
                      docPatient.activePrescription.doseMg /
                      (sopConfig.methadoneStrengthMgPerMl || 5)
                    ).toFixed(2),
                  )}
                  dilutionPerBottleMl={
                    docPatient.activePrescription.doseMg <= 25 ? 30 : 50
                  }
                  startDate={slipStartDate}
                  endDate={slipEndDate}
                  returnDueDate={slipReturnDueDate}
                  isBypass={slipIsBypass}
                  bypassReasonType={slipBypassReason}
                  amalanReason={slipAmalanReason || undefined}
                  evidenceSummary={slipEvidenceSummary}
                  evidenceRefNo={slipEvidenceRefNo}
                  pharmacistName={slipPharmacistName || undefined}
                />
              ) : docType === 'employer' ? (
                <EmployerVerificationLetterPrint
                  patient={docPatient}
                  employerName={employerName}
                  employerAttention={employerAttention}
                  employerAddress={employerAddress}
                  treatmentTimeWindow={treatmentTimeWindow}
                  validFrom={employerValidFrom}
                  validUntil={employerValidUntil}
                  discloseProgramName={discloseProgramName}
                  additionalNotes={employerNotes}
                />
              ) : docType === 'transfer' ? (
                <TransferLetterPrint
                  patient={docPatient}
                  receivingFacility={receivingFacility}
                  transferReason={transferReason}
                />
              ) : (
                <TravelClearancePrint
                  patient={docPatient}
                  destination={travelDest}
                  purpose={travelPurpose}
                  startDate={travelStart}
                  endDate={travelEnd}
                  approvedDays={travelDays}
                />
              )
            ) : (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-10 text-center text-xs text-slate-500">
                Daftar pesakit atau muatkan Data Demo untuk menjana dokumen rasmi.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Cari pengguna, tindakan atau butiran audit..."
                className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={auditModuleFilter}
              onChange={(e) => setAuditModuleFilter(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium"
            >
              {[
                'Semua',
                'Auth',
                'Tetapan',
                'Pesakit',
                'DOT',
                'DBB',
                'Lejar',
                'Saringan',
                'Laporan',
                'Sistem',
              ].map((m) => (
                <option key={m} value={m}>
                  Modul: {m}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Cap Masa</th>
                  <th className="px-3 py-2.5 font-medium">Pengguna &amp; Peranan</th>
                  <th className="px-3 py-2.5 font-medium">Modul</th>
                  <th className="px-3 py-2.5 font-medium">Tindakan</th>
                  <th className="px-3 py-2.5 font-medium">Butiran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAudit.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono-tabular whitespace-nowrap text-slate-600">
                      {formatTimestampMY(log.timestamp)}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-slate-900">
                        {log.userName}
                      </p>
                      <p className="text-[11px] text-slate-500">{log.role}</p>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[#0F766E]">
                      {log.module}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-[11px] text-slate-700">
                      {log.action}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Pemilihan Cetakan Kelompok Reten Bulanan */}
      <BatchRetenModal
        isOpen={batchRetenModalOpen}
        onClose={() => setBatchRetenModalOpen(false)}
        db={db}
        availableYears={availableYears}
        initialYear={selectedYear}
        initialMonth={selectedMonth}
        onDownloadUnifiedPdf={handleDownloadBatchRetenPdf}
        onOpenUnifiedPreview={handleOpenBatchRetenPreview}
      />

      {/* Modal Pratonton & Pengesahan Cetakan Rasmi (Head Rasmi Sistem) */}
      <PrintPreviewModal
        isOpen={printPreviewTarget !== null}
        onClose={() => setPrintPreviewTarget(null)}
        onConfirmPrint={handleConfirmPrintFromModal}
        title={
          printPreviewTarget === 'harian'
            ? `LAPORAN LENGKAP HARIAN OPERASI KLINIK METHADONE — ${dailyReport.dateLabel.toUpperCase()}`
            : printPreviewTarget === 'batch_reten'
              ? `CETAKAN KELOMPOK RETEN BULANAN (${batchPreviewItems.length} BULAN)`
              : printPreviewTarget === 'reten'
                ? `RETEN BULANAN PROGRAM RAWATAN METHADONE — ${report.monthLabel.toUpperCase()}`
                : printPreviewTarget === 'individu' && individualReport
                  ? `LAPORAN KESELURUHAN INDIVIDU PESAKIT — ${individualReport.monthLabel.toUpperCase()}`
                  : printPreviewTarget === 'ppp_workload'
                    ? `RETEN BEBAN KERJA PENOLONG PEGAWAI PERUBATAN (PPP) — ${pppWorkloadReport.monthLabel.toUpperCase()}`
                    : printPreviewTarget === 'mo_workload'
                      ? `RETEN BEBAN KERJA PEGAWAI PERUBATAN (MO) — ${moWorkloadReport.monthLabel.toUpperCase()}`
                      : printPreviewTarget === 'pharmacist_workload'
                        ? `RETEN LINE LISTING BEBAN TUGAS PEGAWAI FARMASI — ${pharmacistWorkloadReport.monthLabel.toUpperCase()}`
                        : printPreviewTarget === 'insiden'
                          ? 'BORANG NOTIFIKASI INSIDEN PROGRAM RAWATAN METHADONE'
                          : 'DOKUMEN RASMI PROGRAM RAWATAN METHADONE'
        }
        documentCode={
          printPreviewTarget === 'harian'
            ? 'LAPORAN HARIAN OPERASI'
            : printPreviewTarget === 'batch_reten'
              ? 'LAMPIRAN 24A & 24B (KELOMPOK)'
              : printPreviewTarget === 'reten'
                ? 'LAMPIRAN 24A & 24B'
                : printPreviewTarget === 'individu'
                  ? 'REKOD KLINIKAL INDIVIDU'
                  : printPreviewTarget === 'ppp_workload'
                    ? 'LINE LISTING BEBAN KERJA PPP'
                    : printPreviewTarget === 'mo_workload'
                      ? 'LINE LISTING BEBAN KERJA MO'
                      : printPreviewTarget === 'pharmacist_workload'
                        ? 'LINE LISTING BEBAN TUGAS FARMASI'
                        : undefined
        }
        referenceNumber={
          printPreviewTarget === 'harian'
            ? `${facility.facilityCode}/HARIAN/${dailyReport.dateIso.replace(/-/g, '')}`
            : printPreviewTarget === 'batch_reten' && batchPreviewItems.length > 0
              ? `${facility.facilityCode}/RETEN-KELOMPOK/${batchPreviewItems[0].key.replace('-', '')}-${batchPreviewItems[batchPreviewItems.length - 1].key.replace('-', '')}`
              : printPreviewTarget === 'individu' && individualReport
                ? individualReport.patient.methadoneId
                : printPreviewTarget === 'reten'
                  ? `${facility.facilityCode}/RETEN/${selectedYear}${String(selectedMonth).padStart(2, '0')}`
                  : printPreviewTarget === 'pharmacist_workload'
                    ? `${facility.facilityCode}/FARMASI/${selectedYear}${String(selectedMonth).padStart(2, '0')}`
                    : `${facility.facilityCode}/${selectedYear}${String(selectedMonth).padStart(2, '0')}`
        }
        includeLetterhead={
          printPreviewTarget === 'harian' ||
          printPreviewTarget === 'reten' ||
          printPreviewTarget === 'individu' ||
          printPreviewTarget === 'ppp_workload' ||
          printPreviewTarget === 'mo_workload' ||
          printPreviewTarget === 'pharmacist_workload'
        }
        confirmLabel={
          printPreviewTarget === 'dokumen'
            ? 'Sahkan Pengeluaran & Cetak / PDF'
            : 'Sahkan & Cetak / Simpan PDF'
        }
      >
        {printPreviewTarget === 'harian' && (
          <DailyClinicReportPrint
            report={dailyReport}
            operationNotes={dailyOperationNotes}
            stockBalanceNote={dailyStockBalanceNote}
            hideHeader
          />
        )}
        {printPreviewTarget === 'reten' && renderRetenBody()}
        {printPreviewTarget === 'batch_reten' && (
          <BatchRetenPrintView
            items={batchPreviewItems}
            includeOptions={batchPreviewOptions}
          />
        )}
        {printPreviewTarget === 'individu' && individualReport && (
          <IndividualPatientMonthlyReportPrint
            report={individualReport}
            hideHeader
          />
        )}
        {printPreviewTarget === 'ppp_workload' && (
          <PppWorkloadPrint report={pppWorkloadReport} />
        )}
        {printPreviewTarget === 'mo_workload' && (
          <MoWorkloadPrint report={moWorkloadReport} />
        )}
        {printPreviewTarget === 'pharmacist_workload' && (
          <PharmacistWorkloadPrint report={pharmacistWorkloadReport} />
        )}
        {printPreviewTarget === 'insiden' && activeIncidentForPrint && (
          <IncidentFormPrint incident={activeIncidentForPrint} />
        )}
        {printPreviewTarget === 'dokumen' && docPatient && (
          docType === 'id' ? (
            <PatientIdCardPrint patient={docPatient} />
          ) : docType === 'bottle_return' ? (
            <BottleReturnConsentSlipPrint
              patient={docPatient}
              bottleCount={slipBottles}
              doseMg={docPatient.activePrescription.doseMg}
              syrupPerBottleMl={Number(
                (
                  docPatient.activePrescription.doseMg /
                  (sopConfig.methadoneStrengthMgPerMl || 5)
                ).toFixed(2),
              )}
              dilutionPerBottleMl={
                docPatient.activePrescription.doseMg <= 25 ? 30 : 50
              }
              startDate={slipStartDate}
              endDate={slipEndDate}
              returnDueDate={slipReturnDueDate}
              isBypass={slipIsBypass}
              bypassReasonType={slipBypassReason}
              amalanReason={slipAmalanReason || undefined}
              evidenceSummary={slipEvidenceSummary}
              evidenceRefNo={slipEvidenceRefNo}
              pharmacistName={slipPharmacistName || undefined}
            />
          ) : docType === 'employer' ? (
            <EmployerVerificationLetterPrint
              patient={docPatient}
              employerName={employerName}
              employerAttention={employerAttention}
              employerAddress={employerAddress}
              treatmentTimeWindow={treatmentTimeWindow}
              validFrom={employerValidFrom}
              validUntil={employerValidUntil}
              discloseProgramName={discloseProgramName}
              additionalNotes={employerNotes}
            />
          ) : docType === 'transfer' ? (
            <TransferLetterPrint
              patient={docPatient}
              receivingFacility={receivingFacility}
              transferReason={transferReason}
            />
          ) : (
            <TravelClearancePrint
              patient={docPatient}
              destination={travelDest}
              purpose={travelPurpose}
              startDate={travelStart}
              endDate={travelEnd}
              approvedDays={travelDays}
            />
          )
        )}
      </PrintPreviewModal>
    </div>
  );
};
