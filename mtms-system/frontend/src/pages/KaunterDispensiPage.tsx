import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  PackageCheck,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  Split,
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { BottleReturnConsentSlipPrint } from '../components/dbb/BottleReturnConsentSlipPrint';
import {
  DbbBypassApprovalPanel,
  type SlipPreviewPayload,
} from '../components/dbb/DbbBypassApprovalPanel';
import { DbbContractModal } from '../components/dbb/DbbContractModal';
import { DbbStabilityChecklist } from '../components/dbb/DbbStabilityChecklist';
import { PoisonActLabelPreview } from '../components/dbb/PoisonActLabelPreview';
import { DoctorOverrideModal } from '../components/dispensing/DoctorOverrideModal';
import { MissedDoseGuardrailBanner } from '../components/dispensing/MissedDoseGuardrailBanner';
import { PrintPreviewModal } from '../components/documents/PrintPreviewModal';
import { DBB_MAX_BOTTLES, DBB_MIN_BOTTLES } from '../constants/sopDefaults';
import { useAppContext, type DispensiTabId } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import { useKeyboardShortcut } from '../hooks/useKeyboardShortcut';
import { useToast } from '../hooks/useToast';
import { dispenseDbbSupply, saveDbbAssessment } from '../services/dbbService';
import { dispenseRegimen } from '../services/dispensingService';
import { getCurrentLedgerBalanceMl } from '../services/ledgerService';
import {
  resolvePatientFileNo,
  resolvePrescriptionSerialNo,
} from '../services/patientService';
import { recordOfficialDocumentIssued } from '../services/reportsService';
import type {
  DbbAssessment,
  DbbMode,
  DispensingRecord,
  RegimenCategory,
} from '../types';
import {
  addDaysToIsoDate,
  formatShortDate,
  getTodayIsoDate,
  isPrescriptionExpired,
} from '../utils/dateFormatters';
import { calculateDbbDispensing } from '../utils/dbbCalculator';
import { evaluatePatientDbbEligibility } from '../utils/dbbEligibility';
import {
  calculateMissedDays,
  evaluateMissedDoseGuardrail,
  hasDispensedDotToday,
} from '../utils/sopGuardrails';
import {
  getDailyAttendanceOverview,
  resolvePatientDbbCycleBottles,
} from '../utils/treatmentCalendar';

const REGIMEN_OPTIONS: {
  id: RegimenCategory;
  shortTitle: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'DOT',
    shortTitle: '1. DOT',
    subtitle: 'Dos kaunter harian',
    icon: CheckCircle2,
  },
  {
    id: 'DOT & DBB (1-6 Botol)',
    shortTitle: '2. DOT & DBB',
    subtitle: 'Min 1 – Maks 6 botol',
    icon: PackageCheck,
  },
  {
    id: 'Split Dose',
    shortTitle: '3. Split Dose',
    subtitle: 'Pagi & Petang',
    icon: Split,
  },
  {
    id: 'Request Due to TCA other agency',
    shortTitle: '4. TCA Agensi Lain',
    subtitle: 'Bekalan temujanji luar',
    icon: Building2,
  },
];

const WORKSPACE_TABS: { id: DispensiTabId; label: string }[] = [
  { id: 'kaunter', label: '1. Pendispensan Harian' },
  { id: 'dbb_khas', label: '2. Bekalan DBB & Label' },
  { id: 'kelayakan', label: '3. Kelayakan (Lamp. 12 & 13)' },
  { id: 'bypass', label: '4. Bypass Farmasi' },
];

export const KaunterDispensiPage: React.FC = () => {
  const {
    db,
    updateDb,
    setActivePage,
    dispensiTab,
    setDispensiTab,
    dispensiPatientId,
    setDispensiPatientId,
  } = useAppContext();
  const { session, permissions } = useAuth();
  const { facility, sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [queueFilter, setQueueFilter] = useState<'all' | 'pending' | 'missed'>(
    'all',
  );
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');

  // State Tab 1: Pendispensan Harian (DOT / DOT+DBB / Split / TCA)
  const [regimen, setRegimen] = useState<RegimenCategory>('DOT');
  const [doseMg, setDoseMg] = useState<number>(0);
  const [dilutionMl, setDilutionMl] = useState<number>(
    sopConfig.minDotDilutionMl || 30,
  );
  const [dbbBottles, setDbbBottles] = useState<number>(1);
  const [dbbDilutionMl, setDbbDilutionMl] = useState<number>(50);
  const [splitMorningMg, setSplitMorningMg] = useState<number>(15);
  const [splitEveningMg, setSplitEveningMg] = useState<number>(15);
  const [tcaAgencyName, setTcaAgencyName] = useState('');
  const [tcaAppointmentDate, setTcaAppointmentDate] = useState(
    addDaysToIsoDate(getTodayIsoDate(), 1),
  );
  const [tcaReferenceNo, setTcaReferenceNo] = useState('');
  const [tcaBottlesCount, setTcaBottlesCount] = useState<number>(2);
  const [includeDotToday, setIncludeDotToday] = useState<boolean>(true);
  const [verifiedBy, setVerifiedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);

  // State Tab 2/3/4: Bekalan Khas DBB, Label Akta Racun 1952, Slip & Kontrak Lamp. 13
  const [standaloneDays, setStandaloneDays] = useState(1);
  const [standaloneMode, setStandaloneMode] = useState<DbbMode>('Standard');
  const [standaloneDilutionMl, setStandaloneDilutionMl] = useState(50);
  const [standaloneStartDate, setStandaloneStartDate] = useState(
    addDaysToIsoDate(getTodayIsoDate(), 1),
  );
  const [standaloneNotes, setStandaloneNotes] = useState('');
  const [lastDbbRecord, setLastDbbRecord] = useState<DispensingRecord | null>(
    null,
  );
  const [contractOpen, setContractOpen] = useState(false);
  const [slipPreview, setSlipPreview] = useState<SlipPreviewPayload | null>(
    null,
  );

  const today = getTodayIsoDate();
  const strength = sopConfig.methadoneStrengthMgPerMl || 5;
  const currentLedgerMl = getCurrentLedgerBalanceMl(db.psychotropicLedger);

  useKeyboardShortcut('/', () => {
    searchInputRef.current?.focus();
  });

  const allActivePatients = useMemo(
    () => db.patients.filter((p) => p.status === 'Aktif'),
    [db.patients],
  );

  const dailyOverview = useMemo(
    () => getDailyAttendanceOverview(db, today, today),
    [db, today],
  );

  // Deep-link sync from Calendar / Dashboard when targeting a specific patient
  useEffect(() => {
    if (
      dispensiPatientId &&
      allActivePatients.some((p) => p.id === dispensiPatientId)
    ) {
      setQueueFilter('all');
      setSearchQuery('');
      setSelectedPatientId(dispensiPatientId);
      setDispensiPatientId(null);
    }
  }, [dispensiPatientId, allActivePatients, setDispensiPatientId]);

  const activePatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qCompact = q.replace(/[-\s]/g, '');
    return allActivePatients.filter((p) => {
      const matchesSearch =
        !q ||
        p.methadoneId.toLowerCase().includes(q) ||
        resolvePatientFileNo(p).toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.icNumber.toLowerCase().includes(q) ||
        (qCompact.length > 0 &&
          p.icNumber.toLowerCase().replace(/[-\s]/g, '').includes(qCompact));
      if (!matchesSearch) return false;
      if (queueFilter === 'pending') {
        return (
          dailyOverview.expectedPatientIds.has(p.id) &&
          !dailyOverview.attendedPatientIds.has(p.id) &&
          !hasDispensedDotToday(p.id, db.dispensingRecords, today)
        );
      }
      if (queueFilter === 'missed') {
        return calculateMissedDays(p.id, db.dispensingRecords, today) >= 3;
      }
      return true;
    });
  }, [
    allActivePatients,
    db.dispensingRecords,
    searchQuery,
    queueFilter,
    today,
    dailyOverview,
  ]);

  useEffect(() => {
    if (
      activePatients.length > 0 &&
      !activePatients.some((p) => p.id === selectedPatientId)
    ) {
      setSelectedPatientId(activePatients[0].id);
    }
  }, [activePatients, selectedPatientId]);

  const selectedPatient =
    activePatients.find((p) => p.id === selectedPatientId) ||
    allActivePatients.find((p) => p.id === selectedPatientId) ||
    null;

  const missedDays = selectedPatient
    ? calculateMissedDays(selectedPatient.id, db.dispensingRecords, today)
    : 0;

  const evaluation = selectedPatient
    ? evaluateMissedDoseGuardrail(
        missedDays,
        selectedPatient.activePrescription.doseMg,
        session?.role,
      )
    : null;

  const alreadyDispensedToday = selectedPatient
    ? hasDispensedDotToday(selectedPatient.id, db.dispensingRecords, today)
    : false;

  const prescriptionExpired = selectedPatient
    ? isPrescriptionExpired(
        selectedPatient.activePrescription.expiryDate,
        today,
      )
    : false;

  const dbbEval = useMemo(() => {
    if (!selectedPatient) return null;
    return evaluatePatientDbbEligibility(
      selectedPatient,
      db.dispensingRecords,
      db.urineTests,
      today,
    );
  }, [selectedPatient, db.dispensingRecords, db.urineTests, today]);

  const standardDbbAllowed =
    selectedPatient && dbbEval
      ? Math.min(
          DBB_MAX_BOTTLES,
          selectedPatient.dbbAssessment?.maxDaysAllowed || 0,
          dbbEval.maxEligibleBottles || 0,
        )
      : 0;
  const standardDbbEligible =
    Boolean(selectedPatient?.dbbAssessment?.eligible) &&
    !prescriptionExpired &&
    Boolean(dbbEval?.isEligibleByLaw) &&
    standardDbbAllowed >= DBB_MIN_BOTTLES;

  const activeBypass = !prescriptionExpired
    ? dbbEval?.activeBypass ?? null
    : null;
  const usingBypass = !standardDbbEligible && Boolean(activeBypass);

  const dbbAllowedMax =
    usingBypass && activeBypass
      ? Math.min(DBB_MAX_BOTTLES, activeBypass.requestedBottles)
      : standardDbbEligible
        ? standardDbbAllowed
        : 0;
  const dbbEligible =
    !prescriptionExpired &&
    (standardDbbEligible || usingBypass) &&
    dbbAllowedMax >= DBB_MIN_BOTTLES;

  // Reset form defaults cleanly when switching patient
  useEffect(() => {
    if (selectedPatient && evaluation) {
      const targetDose = evaluation.suggestedDoseMg;
      setRegimen(selectedPatient.defaultRegimen || 'DOT');
      setDoseMg(targetDose);
      setDilutionMl(sopConfig.minDotDilutionMl || 30);

      const morning =
        selectedPatient.splitMorningMg &&
        selectedPatient.splitMorningMg < targetDose
          ? selectedPatient.splitMorningMg
          : Math.round(targetDose / 2 / 5) * 5 || Math.round(targetDose / 2);
      setSplitMorningMg(morning);
      setSplitEveningMg(Math.max(0, targetDose - morning));

      const defaultDilution =
        selectedPatient.activePrescription.doseMg <= 25 ? 30 : 50;
      setDbbDilutionMl(defaultDilution);
      setDbbBottles(
        Math.min(
          DBB_MAX_BOTTLES,
          Math.max(
            DBB_MIN_BOTTLES,
            selectedPatient.dbbAssessment?.maxDaysAllowed || 1,
          ),
        ),
      );
      setIncludeDotToday(
        !hasDispensedDotToday(selectedPatient.id, db.dispensingRecords, today),
      );
      setTcaAgencyName('');
      setTcaReferenceNo('');
      setTcaBottlesCount(2);
      setTcaAppointmentDate(addDaysToIsoDate(today, 1));
      setVerifiedBy(selectedPatient.activePrescription.prescribedBy || '');
      setNotes('');
      setStandaloneNotes('');
      setLastDbbRecord((prev) =>
        prev?.patientId === selectedPatient.id ? prev : null,
      );
    }
  }, [
    selectedPatient?.id,
    evaluation?.suggestedDoseMg,
    sopConfig.minDotDilutionMl,
  ]);

  useEffect(() => {
    if (usingBypass && activeBypass) {
      setDbbBottles(
        Math.min(DBB_MAX_BOTTLES, Math.max(1, activeBypass.requestedBottles)),
      );
    }
  }, [selectedPatient?.id, usingBypass, activeBypass?.approvedAt]);

  // Standalone DBB mode day limits
  const maxDaysForStandaloneMode =
    standaloneMode === 'Split-Dose'
      ? Math.max(1, Math.floor(Math.max(1, dbbAllowedMax) / 2))
      : Math.max(1, Math.min(DBB_MAX_BOTTLES, dbbAllowedMax || 1));

  useEffect(() => {
    if (usingBypass && activeBypass) {
      setStandaloneStartDate(activeBypass.startDate);
      setStandaloneDays(
        Math.min(
          maxDaysForStandaloneMode,
          Math.max(DBB_MIN_BOTTLES, activeBypass.requestedBottles),
        ),
      );
      return;
    }
    setStandaloneStartDate(addDaysToIsoDate(today, 1));
    setStandaloneDays((prev) =>
      Math.min(maxDaysForStandaloneMode, Math.max(DBB_MIN_BOTTLES, prev)),
    );
  }, [
    selectedPatient?.id,
    standaloneMode,
    maxDaysForStandaloneMode,
    usingBypass,
    activeBypass?.approvedAt,
    today,
  ]);

  const standaloneCalc = selectedPatient
    ? calculateDbbDispensing(
        selectedPatient.activePrescription.doseMg,
        standaloneDays,
        standaloneMode,
        strength,
      )
    : null;

  useEffect(() => {
    if (standaloneCalc) {
      setStandaloneDilutionMl(standaloneCalc.recommendedDilutionPerBottleMl);
    }
  }, [standaloneCalc?.recommendedDilutionPerBottleMl, selectedPatient?.id]);

  // Latest DBB/TCA record today for quick Label & Slip printing from Tab 1
  const latestPatientDbbRecord = useMemo(() => {
    if (!selectedPatient) return null;
    if (lastDbbRecord && lastDbbRecord.patientId === selectedPatient.id) {
      return lastDbbRecord;
    }
    return (
      db.dispensingRecords.find(
        (r) =>
          r.patientId === selectedPatient.id &&
          r.dispensedDate === today &&
          r.dispensingType === 'DBB',
      ) || null
    );
  }, [selectedPatient, lastDbbRecord, db.dispensingRecords, today]);

  const previewCalc = useMemo(() => {
    if (!selectedPatient) {
      return { totalSyrupMl: 0, totalBottles: 0, coverageLabel: '—' };
    }
    const dotSyrup = Number((doseMg / strength).toFixed(2));
    if (regimen === 'DOT') {
      return {
        totalSyrupMl: dotSyrup,
        totalBottles: 1,
        coverageLabel: `Hari ini (${formatShortDate(today)})`,
      };
    }
    if (regimen === 'DOT & DBB (1-6 Botol)') {
      const dbbCalc = calculateDbbDispensing(
        selectedPatient.activePrescription.doseMg,
        dbbBottles,
        'Standard',
        strength,
      );
      const start =
        usingBypass && activeBypass
          ? activeBypass.startDate
          : addDaysToIsoDate(today, 1);
      const end = addDaysToIsoDate(start, dbbBottles - 1);
      return {
        totalSyrupMl: Number((dotSyrup + dbbCalc.totalSyrupMl).toFixed(2)),
        totalBottles: 1 + dbbBottles,
        coverageLabel: `DOT hari ini + ${usingBypass ? 'Bypass DBB' : 'DBB'} ${formatShortDate(start)}–${formatShortDate(end)}`,
      };
    }
    if (regimen === 'Split Dose') {
      return {
        totalSyrupMl: dotSyrup,
        totalBottles: 2,
        coverageLabel: `Hari ini (2 bahagian: ${splitMorningMg}mg + ${splitEveningMg}mg)`,
      };
    }
    const tcaCalc = calculateDbbDispensing(
      selectedPatient.activePrescription.doseMg,
      tcaBottlesCount,
      'Standard',
      strength,
    );
    const total = includeDotToday
      ? Number((dotSyrup + tcaCalc.totalSyrupMl).toFixed(2))
      : tcaCalc.totalSyrupMl;
    const tcaStart = includeDotToday
      ? addDaysToIsoDate(today, 1)
      : tcaAppointmentDate;
    const tcaEnd = addDaysToIsoDate(
      tcaStart,
      Math.max(1, tcaBottlesCount) - 1,
    );
    return {
      totalSyrupMl: total,
      totalBottles: (includeDotToday ? 1 : 0) + tcaBottlesCount,
      coverageLabel: `${includeDotToday ? 'DOT + ' : ''}TCA ${formatShortDate(tcaStart)}–${formatShortDate(tcaEnd)}`,
    };
  }, [
    selectedPatient,
    regimen,
    doseMg,
    strength,
    today,
    dbbBottles,
    splitMorningMg,
    splitEveningMg,
    tcaBottlesCount,
    includeDotToday,
    tcaAppointmentDate,
    usingBypass,
    activeBypass,
  ]);

  const executeDispense = (finalDoseMg: number, overrideReason?: string) => {
    if (!selectedPatient) return;
    try {
      const adjustedEvening =
        regimen === 'Split Dose'
          ? Math.max(5, finalDoseMg - splitMorningMg)
          : splitEveningMg;
      const adjustedMorning =
        regimen === 'Split Dose' && finalDoseMg !== doseMg
          ? Math.max(5, finalDoseMg - adjustedEvening)
          : splitMorningMg;

      const result = dispenseRegimen(db, session, {
        patientId: selectedPatient.id,
        regimenCategory: regimen,
        doseMg: finalDoseMg,
        dilutionMl,
        verifiedBy,
        notes,
        overrideReason,
        dbbBottles,
        dbbDilutionMl,
        splitMorningDoseMg: adjustedMorning,
        splitEveningDoseMg: adjustedEvening,
        tcaAgencyName,
        tcaAppointmentDate,
        tcaReferenceNo,
        tcaBottlesCount,
        includeDotToday,
      });

      updateDb(() => result.db);
      setOverrideModalOpen(false);
      const createdDbb = result.records.find((r) => r.dispensingType === 'DBB');
      if (createdDbb) {
        setLastDbbRecord(createdDbb);
      }

      showToast(
        'success',
        `Pendispensan ${regimen} Berjaya`,
        `${selectedPatient.fullName}: ${result.totalVolumeMl} ml sirap telah direkodkan dan ditolak daripada Lejar Psikotropik.`,
      );
      setNotes('');
    } catch (err) {
      showToast(
        'error',
        'Pendispensan Disekat',
        err instanceof Error ? err.message : 'Gagal merekod pendispensan.',
      );
    }
  };

  const handleSubmitCounter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient || !evaluation) return;

    const needsTodayDot =
      regimen !== 'Request Due to TCA other agency' || includeDotToday;

    if (
      needsTodayDot &&
      (evaluation.severity === 'blocked_non_doctor' ||
        evaluation.severity === 'blocked_full')
    ) {
      if (
        evaluation.blockedForCurrentRole &&
        session?.role !== 'Pegawai Perubatan' &&
        session?.role !== 'Admin'
      ) {
        showToast(
          'error',
          'Memerlukan Pengesahan Doktor',
          'Hanya Pegawai Perubatan atau Admin boleh memberi kelulusan override bagi dos tertinggal ≥ 4 hari.',
        );
        return;
      }
      setOverrideModalOpen(true);
      return;
    }

    executeDispense(doseMg);
  };

  const handleSaveAssessment = (assessment: DbbAssessment) => {
    if (!selectedPatient) return;
    try {
      updateDb((prev) =>
        saveDbbAssessment(prev, session, selectedPatient.id, assessment),
      );
      showToast(
        'success',
        'Penilaian Lampiran 12 Disimpan',
        assessment.eligible
          ? `Kelayakan DBB diluluskan sehingga ${assessment.maxDaysAllowed} botol (${assessment.category}).`
          : 'Kelayakan DBB disimpan sebagai tidak layak / ditangguhkan.',
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menyimpan Kelayakan DBB',
        err instanceof Error ? err.message : 'Ralat.',
      );
    }
  };

  const handleDispenseStandaloneDbb = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient || !standaloneCalc) return;
    try {
      const res = dispenseDbbSupply(db, session, {
        patientId: selectedPatient.id,
        days: standaloneDays,
        mode: standaloneMode,
        dilutionPerBottleMl: standaloneCalc.isDilutionExempt
          ? 0
          : standaloneDilutionMl,
        startDate: standaloneStartDate,
        notes: standaloneNotes,
        useBypass: usingBypass,
        bottleReturnAgreed: true,
      });
      updateDb(() => res.db);
      setLastDbbRecord(res.record);
      showToast(
        'success',
        usingBypass
          ? 'Pendispensan Bypass DBB Berjaya'
          : 'Pendispensan DBB Berjaya',
        `${selectedPatient.fullName}: ${res.record.bottleCount} botol (${res.record.daysSupply} hari) · ${res.record.volumeMl} ml ditolak daripada Lejar.`,
      );
      setStandaloneNotes('');
    } catch (err) {
      showToast(
        'error',
        'Pendispensan DBB Disekat',
        err instanceof Error ? err.message : 'Ralat pendispensan DBB.',
      );
    }
  };

  const handleOpenSlipFromRecordOrDraft = (sourceRecord?: DispensingRecord | null) => {
    if (!selectedPatient) return;
    if (sourceRecord && sourceRecord.patientId === selectedPatient.id) {
      const recStart = sourceRecord.coverageStartDate || today;
      const recEnd =
        sourceRecord.coverageEndDate ||
        addDaysToIsoDate(recStart, Math.max(1, sourceRecord.daysSupply) - 1);
      setSlipPreview({
        bottleCount: Math.min(
          DBB_MAX_BOTTLES,
          Math.max(1, sourceRecord.bottleCount),
        ),
        startDate: recStart,
        endDate: recEnd,
        returnDueDate:
          sourceRecord.bottleReturnDueDate || addDaysToIsoDate(recEnd, 1),
        isBypass: Boolean(sourceRecord.isBypassDbb),
        bypassReasonType: sourceRecord.bypassReasonType,
        amalanReason: sourceRecord.bypassAmalanReason,
        evidenceSummary: sourceRecord.bypassEvidenceSummary,
        evidenceRefNo: sourceRecord.bypassEvidenceRefNo,
        pharmacistName:
          sourceRecord.bypassApprovedByPharmacist || sourceRecord.dispensedBy,
      });
      return;
    }

    const activeDays =
      dispensiTab === 'kaunter' && regimen === 'DOT & DBB (1-6 Botol)'
        ? dbbBottles
        : standaloneDays;
    const activeStart =
      usingBypass && activeBypass
        ? activeBypass.startDate
        : dispensiTab === 'kaunter'
          ? addDaysToIsoDate(today, 1)
          : standaloneStartDate;
    const activeBottles =
      dispensiTab === 'kaunter' && regimen === 'DOT & DBB (1-6 Botol)'
        ? dbbBottles
        : standaloneCalc?.bottleCount || 1;
    const previewEnd = addDaysToIsoDate(
      activeStart,
      Math.max(1, activeDays) - 1,
    );

    if (usingBypass && activeBypass) {
      setSlipPreview({
        bottleCount: Math.min(DBB_MAX_BOTTLES, Math.max(1, activeBottles)),
        startDate: activeStart,
        endDate: previewEnd,
        returnDueDate: addDaysToIsoDate(previewEnd, 1),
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

    setSlipPreview({
      bottleCount: Math.min(DBB_MAX_BOTTLES, Math.max(1, activeBottles)),
      startDate: activeStart,
      endDate: previewEnd,
      returnDueDate: addDaysToIsoDate(previewEnd, 1),
      isBypass: false,
      pharmacistName:
        session?.role === 'Pegawai Farmasi' ? session.fullName : undefined,
    });
  };

  const handleConfirmSlipPrint = () => {
    if (slipPreview && selectedPatient) {
      updateDb((prev) =>
        recordOfficialDocumentIssued(prev, session, {
          docType: 'Slip Pemulangan Botol DBB',
          patientId: selectedPatient.id,
          details: `${slipPreview.isBypass ? `Bypass DBB (${slipPreview.bypassReasonType || 'TCA / Peribadi'}) · ` : ''}${slipPreview.bottleCount} botol (${slipPreview.startDate}–${slipPreview.endDate}) · Wajib pulang botol pada ${slipPreview.returnDueDate}.`,
        }),
      );
    }
    setTimeout(() => {
      window.print();
    }, 80);
  };

  if (allActivePatients.length === 0) {
    return (
      <EmptyState
        title="Tiada Pesakit Aktif di Kaunter Dispensi"
        description="Daftar pesakit baru atau muatkan Data Demo di Tetapan Sistem untuk menggunakan Kaunter Dispensi (DOT, DOT & DBB 1–6 Botol, Split Dose, TCA & Label Akta Racun 1952)."
        actionLabel="Pergi ke Daftar Pesakit"
        onAction={() => setActivePage('patients')}
      />
    );
  }

  const allActiveCount = allActivePatients.length;
  const doneTodayCount = dailyOverview.attendedCount;
  const expectedTodayCount = dailyOverview.expectedCount;

  const dotStepBlockedByAlreadyDispensed =
    alreadyDispensedToday &&
    (regimen !== 'Request Due to TCA other agency' || includeDotToday);

  const dbbStepBlocked =
    regimen === 'DOT & DBB (1-6 Botol)' &&
    (!dbbEligible || !permissions.canDispenseDbb);

  const standaloneBottleExceedsLimit = Boolean(
    standaloneCalc &&
      (standaloneCalc.bottleCount > DBB_MAX_BOTTLES ||
        (dbbEligible && standaloneCalc.bottleCount > dbbAllowedMax)),
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* PANEL KIRI: GILIRAN PESAKIT BERSAMA (SEMUA MOD KAUNTER DISPENSI) */}
      <div className="no-print lg:col-span-4 rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-col max-h-[calc(100vh-140px)]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ID, No. KP atau Nama (/)"
            className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-[11px]">
            {[
              { id: 'all', label: `Semua (${allActiveCount})` },
              {
                id: 'pending',
                label: `Menunggu (${dailyOverview.pendingCount})`,
              },
              { id: 'missed', label: 'Tercicir ≥3h' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setQueueFilter(item.id as 'all' | 'pending' | 'missed')
                }
                className={`whitespace-nowrap rounded-md px-2 py-1 font-medium transition-colors ${
                  queueFilter === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span
            className="font-mono-tabular text-[11px] font-medium text-emerald-700"
            title={`Hadir: ${doneTodayCount} daripada ${expectedTodayCount} dijadualkan (${dailyOverview.dbbTakeHomeCount} dalam liputan DBB)`}
          >
            {doneTodayCount}/{expectedTodayCount}
          </span>
        </div>

        <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {activePatients.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Tiada pesakit sepadan dengan penapis giliran semasa.
            </p>
          ) : (
            activePatients.map((p) => {
              const doneToday =
                dailyOverview.attendedPatientIds.has(p.id) ||
                hasDispensedDotToday(p.id, db.dispensingRecords, today);
              const onDbbTakeHome =
                !doneToday && dailyOverview.dbbTakeHomePatientIds.has(p.id);
              const missed = calculateMissedDays(
                p.id,
                db.dispensingRecords,
                today,
              );
              const isSelected = p.id === selectedPatient?.id;

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPatientId(p.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#0F766E] bg-teal-50/50'
                      : 'border-[#E2E8F0] bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {p.fullName}
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-xs text-slate-500">
                        {p.methadoneId} · {p.icNumber}
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-[#0F766E]">
                        {p.defaultRegimen === 'DOT & DBB (1-6 Botol)'
                          ? `DOT & DBB (${resolvePatientDbbCycleBottles(p)} btl)`
                          : p.defaultRegimen || 'DOT'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="font-mono-tabular text-xs font-bold text-slate-900">
                        {p.activePrescription.doseMg} mg
                      </span>
                      {doneToday ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Selesai</span>
                        </span>
                      ) : onDbbTakeHome ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8]">
                          <PackageCheck className="h-3.5 w-3.5" />
                          <span>Liputan DBB</span>
                        </span>
                      ) : missed >= 3 ? (
                        <span className="text-[11px] font-semibold text-rose-700">
                          Tercicir {missed}h
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          <span>Menunggu</span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* PANEL KANAN: RUANG KERJA TERSEPADU KAUNTER DISPENSI */}
      <div className="lg:col-span-8 space-y-5">
        {selectedPatient && evaluation && dbbEval ? (
          <>
            {/* Kad Ringkasan Pesakit + Penukar Tab Bersepadu */}
            <div className="no-print rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono-tabular">
                    <span className="font-semibold text-[#0F766E]">
                      Fail: {resolvePatientFileNo(selectedPatient)}
                    </span>
                    <span>·</span>
                    <span>
                      Rx: {resolvePrescriptionSerialNo(selectedPatient)}
                    </span>
                    <span>·</span>
                    <span>{selectedPatient.icNumber}</span>
                    <span>·</span>
                    <span>Fasa {selectedPatient.phase}</span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                    {selectedPatient.fullName}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Alamat: {selectedPatient.address || '—'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <StatusBadge
                    tone={
                      missedDays >= 4
                        ? 'danger'
                        : missedDays === 3
                          ? 'warning'
                          : 'success'
                    }
                    label={`Tertinggal: ${missedDays} hari`}
                  />
                  {prescriptionExpired ? (
                    <StatusBadge tone="danger" label="Preskripsi Tamat" />
                  ) : usingBypass && activeBypass ? (
                    <StatusBadge
                      tone="info"
                      label={`Bypass DBB (${activeBypass.reasonType} · Maks ${dbbAllowedMax} Botol)`}
                    />
                  ) : dbbEligible ? (
                    <StatusBadge
                      tone="success"
                      label={`Layak DBB (Maks ${dbbAllowedMax} Botol)`}
                    />
                  ) : selectedPatient.dbbAssessment?.revokedReason ||
                    dbbEval.latestPositiveUrineDate ? (
                    <StatusBadge
                      tone="danger"
                      label={`DBB Ditarik Balik (${dbbEval.streakDays}/90h)`}
                    />
                  ) : (
                    <StatusBadge
                      tone="warning"
                      label={`Kitaran DBB: ${dbbEval.streakDays}/90h · ${dbbEval.totalCleanUrineInCycle}/3 Urin`}
                    />
                  )}
                  {selectedPatient.activePrescription.doseMg >
                    sopConfig.ekgThresholdMg && (
                    <StatusBadge tone="info" label="Wajib EKG Tahunan" />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-slate-500">Dos Preskripsi Asal</span>
                  <p className="mt-1 font-mono-tabular text-base font-bold text-slate-900">
                    {selectedPatient.activePrescription.doseMg} mg
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Baki Lejar Semasa</span>
                  <p className="mt-1 font-mono-tabular text-base font-bold text-[#0F766E]">
                    {currentLedgerMl} ml
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Regimen Lalai</span>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedPatient.defaultRegimen || 'DOT'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Tamat Preskripsi</span>
                  <p
                    className={`mt-1 font-mono-tabular text-sm font-semibold ${
                      prescriptionExpired ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {formatShortDate(
                      selectedPatient.activePrescription.expiryDate,
                    )}
                  </p>
                </div>
              </div>

              {/* Penukar Submodul Terpadu Kaunter Dispensi */}
              <div className="border-t border-[#E2E8F0] pt-3">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {WORKSPACE_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDispensiTab(tab.id)}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        dispensiTab === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* =================================================================
                TAB 1: PENDISPENSAN HARIAN TERPADU (DOT / DOT+DBB / SPLIT / TCA)
            ================================================================= */}
            {dispensiTab === 'kaunter' && (
              <div className="no-print space-y-5">
                <MissedDoseGuardrailBanner
                  evaluation={evaluation}
                  alreadyDispensedToday={alreadyDispensedToday}
                  prescriptionExpired={prescriptionExpired}
                />

                {latestPatientDbbRecord && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#0F766E]">
                        Bekalan DBB / TCA Direkodkan Hari Ini (
                        {latestPatientDbbRecord.bottleCount} botol ·{' '}
                        {formatShortDate(latestPatientDbbRecord.coverageStartDate)}
                        –{formatShortDate(latestPatientDbbRecord.coverageEndDate)})
                      </p>
                      <p className="text-slate-700">
                        Jana Label Akta Racun 1952 atau cetak Slip Persetujuan Pemulangan Botol terus daripada kaunter ini.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setLastDbbRecord(latestPatientDbbRecord);
                          setDispensiTab('dbb_khas');
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 font-semibold text-white hover:bg-[#115E59]"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Label Akta Racun 1952</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenSlipFromRecordOrDraft(latestPatientDbbRecord)
                        }
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-300 bg-white px-3 py-1.5 font-semibold text-[#0F766E] hover:bg-teal-50"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        <span>Slip Pemulangan Botol</span>
                      </button>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleSubmitCounter}
                  className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5"
                >
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      1. Kategori Regimen
                    </p>
                    <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                      {REGIMEN_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const active = regimen === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setRegimen(opt.id)}
                            className={`rounded-lg border p-3 text-left transition-colors ${
                              active
                                ? 'border-[#0F766E] bg-teal-50/70'
                                : 'border-[#E2E8F0] bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  active ? 'text-[#0F766E]' : 'text-slate-400'
                                }`}
                              />
                              <span
                                className={`text-xs font-semibold ${
                                  active ? 'text-[#0F766E]' : 'text-slate-900'
                                }`}
                              >
                                {opt.shortTitle}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-500">
                              {opt.subtitle}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-[#E2E8F0] pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      2. Dos &amp; Pencairan ({regimen})
                    </p>

                    {regimen === 'DOT & DBB (1-6 Botol)' && !dbbEligible && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-[#FFFBEB] p-3 text-xs text-amber-950">
                        <span className="flex-1 min-w-[200px]">
                          {selectedPatient.dbbAssessment?.revokedReason ||
                            dbbEval.blockingReasons[0] ||
                            'Pesakit belum diluluskan DBB (Lampiran 12) atau tiada Bypass Farmasi aktif.'}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDispensiTab('bypass')}
                            className="whitespace-nowrap rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-50"
                          >
                            Bypass Farmasi
                          </button>
                          <button
                            type="button"
                            onClick={() => setDispensiTab('kelayakan')}
                            className="whitespace-nowrap rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700"
                          >
                            Semak Lamp. 12
                          </button>
                        </div>
                      </div>
                    )}

                    {regimen === 'DOT & DBB (1-6 Botol)' &&
                      usingBypass &&
                      activeBypass && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs text-slate-800">
                          <div className="space-y-1 flex-1 min-w-[220px]">
                            <p className="font-semibold text-[#0F766E]">
                              Kelulusan Bypass DBB Aktif (
                              {activeBypass.reasonType} · Maks {dbbAllowedMax}{' '}
                              Botol)
                            </p>
                            <p>
                              Bukti:{' '}
                              <strong>{activeBypass.evidenceSummary}</strong> ·
                              Pegawai Farmasi:{' '}
                              <strong>
                                {activeBypass.approvedByPharmacistName}
                              </strong>{' '}
                              · Pulang botol pada{' '}
                              <span className="font-mono-tabular font-semibold">
                                {formatShortDate(
                                  activeBypass.bottleReturnDueDate,
                                )}
                              </span>
                              .
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenSlipFromRecordOrDraft(null)}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-300 bg-white px-3 py-1.5 font-medium text-[#0F766E] hover:bg-teal-50"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Slip Botol</span>
                          </button>
                        </div>
                      )}

                    {regimen === 'DOT & DBB (1-6 Botol)' &&
                      dbbEligible &&
                      !permissions.canDispenseDbb && (
                        <div className="rounded-lg border border-amber-200 bg-[#FFFBEB] p-3 text-xs text-amber-950">
                          Peranan anda ({session?.role}) tidak mempunyai
                          kebenaran untuk mendispens Dos Bawa Balik (DBB). Sila
                          serahkan kepada Pegawai Farmasi / PPP / Admin.
                        </div>
                      )}

                    {regimen === 'DOT' && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Dos DOT Diberi (mg) *
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={300}
                            step={5}
                            required
                            disabled={
                              dotStepBlockedByAlreadyDispensed ||
                              prescriptionExpired
                            }
                            value={doseMg}
                            onChange={(e) => setDoseMg(Number(e.target.value))}
                            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-base font-mono-tabular font-bold text-slate-900 disabled:bg-slate-50"
                          />
                          <p className="mt-1 font-mono-tabular text-[11px] text-slate-500">
                            Cadangan SOP: {evaluation.suggestedDoseMg} mg (
                            {Number((doseMg / strength).toFixed(2))} ml sirap
                            pekat)
                          </p>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Isipadu Pencairan (ml) · Min{' '}
                            {sopConfig.minDotDilutionMl} ml *
                          </label>
                          <input
                            type="number"
                            min={sopConfig.minDotDilutionMl}
                            max={150}
                            required
                            disabled={
                              dotStepBlockedByAlreadyDispensed ||
                              prescriptionExpired
                            }
                            value={dilutionMl}
                            onChange={(e) =>
                              setDilutionMl(Number(e.target.value))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-base font-mono-tabular font-semibold text-slate-900 disabled:bg-slate-50"
                          />
                        </div>
                      </div>
                    )}

                    {regimen === 'DOT & DBB (1-6 Botol)' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Dos DOT Hari Ini (mg) *
                            </label>
                            <input
                              type="number"
                              min={5}
                              max={300}
                              step={5}
                              required
                              disabled={
                                dotStepBlockedByAlreadyDispensed ||
                                prescriptionExpired
                              }
                              value={doseMg}
                              onChange={(e) =>
                                setDoseMg(Number(e.target.value))
                              }
                              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular font-bold text-slate-900 disabled:bg-slate-50"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Pencairan DOT (ml) *
                            </label>
                            <input
                              type="number"
                              min={sopConfig.minDotDilutionMl}
                              max={150}
                              required
                              disabled={
                                dotStepBlockedByAlreadyDispensed ||
                                prescriptionExpired
                              }
                              value={dilutionMl}
                              onChange={(e) =>
                                setDilutionMl(Number(e.target.value))
                              }
                              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular font-semibold text-slate-900 disabled:bg-slate-50"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Pencairan / Botol DBB (ml) *
                            </label>
                            <input
                              type="number"
                              min={
                                selectedPatient.activePrescription.doseMg <= 25
                                  ? 30
                                  : 50
                              }
                              max={150}
                              required
                              disabled={dbbStepBlocked || prescriptionExpired}
                              value={dbbDilutionMl}
                              onChange={(e) =>
                                setDbbDilutionMl(Number(e.target.value))
                              }
                              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular font-semibold text-slate-900 disabled:bg-slate-50"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-end justify-between gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Bilangan Botol DBB (Min 1 botol &amp; Maks{' '}
                              {dbbAllowedMax} botol) *
                            </label>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              {[1, 2, 3, 4, 5, 6].map((cnt) => {
                                const overCap = cnt > dbbAllowedMax;
                                return (
                                  <button
                                    key={cnt}
                                    type="button"
                                    disabled={overCap || dbbStepBlocked}
                                    onClick={() => setDbbBottles(cnt)}
                                    className={`whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-mono-tabular font-semibold transition-colors ${
                                      dbbBottles === cnt
                                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                                        : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                                    } disabled:cursor-not-allowed disabled:opacity-40`}
                                  >
                                    {cnt} Botol
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setContractOpen(true)}
                              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <FileCheck2 className="h-3.5 w-3.5 text-[#0F766E]" />
                              <span>Kontrak (Lamp. 13)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenSlipFromRecordOrDraft(null)
                              }
                              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5 text-[#0F766E]" />
                              <span>Slip Pemulangan Botol</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {regimen === 'Split Dose' && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Dos Pagi — DOT Kaunter (mg) *
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={Math.max(5, doseMg - 5)}
                            step={5}
                            required
                            disabled={
                              dotStepBlockedByAlreadyDispensed ||
                              prescriptionExpired
                            }
                            value={splitMorningMg}
                            onChange={(e) => {
                              const morning = Number(e.target.value);
                              setSplitMorningMg(morning);
                              setSplitEveningMg(Math.max(5, doseMg - morning));
                            }}
                            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular font-bold text-slate-900 disabled:bg-slate-50"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Dos Petang/Malam (mg) *
                          </label>
                          <input
                            type="number"
                            min={5}
                            max={Math.max(5, doseMg - 5)}
                            step={5}
                            required
                            disabled={
                              dotStepBlockedByAlreadyDispensed ||
                              prescriptionExpired
                            }
                            value={splitEveningMg}
                            onChange={(e) => {
                              const evening = Number(e.target.value);
                              setSplitEveningMg(evening);
                              setSplitMorningMg(Math.max(5, doseMg - evening));
                            }}
                            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular font-bold text-slate-900 disabled:bg-slate-50"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Pencairan / Bahagian (ml) *
                          </label>
                          <input
                            type="number"
                            min={sopConfig.minDotDilutionMl}
                            max={150}
                            required
                            disabled={
                              dotStepBlockedByAlreadyDispensed ||
                              prescriptionExpired
                            }
                            value={dilutionMl}
                            onChange={(e) =>
                              setDilutionMl(Number(e.target.value))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular font-semibold text-slate-900 disabled:bg-slate-50"
                          />
                        </div>
                      </div>
                    )}

                    {regimen === 'Request Due to TCA other agency' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700">
                              Nama Agensi / Hospital / Klinik TCA *
                            </label>
                            <input
                              type="text"
                              required
                              disabled={prescriptionExpired}
                              value={tcaAgencyName}
                              onChange={(e) => setTcaAgencyName(e.target.value)}
                              placeholder="cth: Klinik Pakar Perubatan Hospital Melaka / AADK"
                              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Tarikh Temujanji TCA *
                            </label>
                            <input
                              type="date"
                              required
                              disabled={prescriptionExpired}
                              value={tcaAppointmentDate}
                              onChange={(e) =>
                                setTcaAppointmentDate(e.target.value)
                              }
                              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              No. Rujukan Surat / Kad TCA *
                            </label>
                            <input
                              type="text"
                              required
                              disabled={prescriptionExpired}
                              value={tcaReferenceNo}
                              onChange={(e) =>
                                setTcaReferenceNo(e.target.value)
                              }
                              placeholder="cth: HM/TCA/2026-441"
                              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Bilangan Botol Bekalan TCA (1–14) *
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={14}
                              required
                              disabled={prescriptionExpired}
                              value={tcaBottlesCount}
                              onChange={(e) =>
                                setTcaBottlesCount(Number(e.target.value))
                              }
                              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Pencairan / Botol (ml)
                            </label>
                            <input
                              type="number"
                              min={
                                tcaBottlesCount > 6
                                  ? 0
                                  : selectedPatient.activePrescription.doseMg <=
                                      25
                                    ? 30
                                    : 50
                              }
                              max={150}
                              disabled={
                                prescriptionExpired || tcaBottlesCount > 6
                              }
                              value={tcaBottlesCount > 6 ? 0 : dbbDilutionMl}
                              onChange={(e) =>
                                setDbbDilutionMl(Number(e.target.value))
                              }
                              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular disabled:bg-slate-50"
                            />
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                          <input
                            type="checkbox"
                            disabled={
                              alreadyDispensedToday || prescriptionExpired
                            }
                            checked={!alreadyDispensedToday && includeDotToday}
                            onChange={(e) =>
                              setIncludeDotToday(e.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                          />
                          <span>
                            Sertakan pendispensan DOT hari ini ({doseMg} mg) di
                            kaunter sebelum pesakit menghadiri TCA.
                          </span>
                        </label>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Disahkan Oleh (Pegawai Mempreskrib / Pengesah) *
                        </label>
                        <input
                          type="text"
                          required
                          disabled={prescriptionExpired}
                          value={verifiedBy}
                          onChange={(e) => setVerifiedBy(e.target.value)}
                          placeholder="cth: Dr. Farah Nadia binti Razak"
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-slate-50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Catatan Pendispensan (Pilihan)
                        </label>
                        <input
                          type="text"
                          disabled={prescriptionExpired}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="cth: Pesakit minum di hadapan petugas dan berkumur air kosong."
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-slate-50"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 text-xs">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <span className="text-slate-500">
                          Jumlah Botol / Bahagian
                        </span>
                        <p className="font-mono-tabular text-sm font-bold text-slate-900">
                          {previewCalc.totalBottles} unit
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">
                          Jumlah Ditolak Lejar
                        </span>
                        <p className="font-mono-tabular text-sm font-bold text-[#0F766E]">
                          {previewCalc.totalSyrupMl.toFixed(2)} ml
                        </p>
                        {regimen === 'DOT & DBB (1-6 Botol)' && (
                          <p className="font-mono-tabular text-[11px] text-slate-500">
                            DOT {Number((doseMg / strength).toFixed(2)).toFixed(2)}{' '}
                            + DBB{' '}
                            {Number(
                              (
                                previewCalc.totalSyrupMl -
                                doseMg / strength
                              ).toFixed(2),
                            ).toFixed(2)}{' '}
                            ml
                          </p>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500">
                          Baki Lejar Live Selepas Dos
                        </span>
                        <p
                          className={`font-mono-tabular text-sm font-bold ${
                            currentLedgerMl - previewCalc.totalSyrupMl < 0
                              ? 'text-[#E11D48]'
                              : 'text-slate-900'
                          }`}
                        >
                          {currentLedgerMl.toFixed(2)} →{' '}
                          {Number(
                            (
                              currentLedgerMl - previewCalc.totalSyrupMl
                            ).toFixed(2),
                          ).toFixed(2)}{' '}
                          ml
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">
                          Liputan Tarikh Bekalan
                        </span>
                        <p className="font-medium text-slate-800">
                          {previewCalc.coverageLabel}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
                    <button
                      type="button"
                      onClick={() => setActivePage('reference')}
                      className="text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      Rujukan SOP &amp; Aliran Kerja
                    </button>

                    {(!alreadyDispensedToday &&
                      (regimen !== 'Request Due to TCA other agency' ||
                        includeDotToday)) &&
                    (evaluation.severity === 'blocked_non_doctor' ||
                      evaluation.severity === 'blocked_full') ? (
                      session?.role === 'Pegawai Perubatan' ||
                      session?.role === 'Admin' ? (
                        <button
                          type="submit"
                          disabled={
                            dotStepBlockedByAlreadyDispensed ||
                            prescriptionExpired ||
                            dbbStepBlocked
                          }
                          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#E11D48] px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ShieldAlert className="h-4 w-4" />
                          <span>Override Doktor &amp; Dispens</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-500 cursor-not-allowed"
                        >
                          <ShieldAlert className="h-4 w-4" />
                          <span>Perlu Pengesahan MO</span>
                        </button>
                      )
                    ) : (
                      <button
                        type="submit"
                        disabled={
                          dotStepBlockedByAlreadyDispensed ||
                          prescriptionExpired ||
                          dbbStepBlocked
                        }
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Sahkan &amp; Dispens</span>
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}

            {/* =================================================================
                TAB 2: BEKALAN KHAS DBB (RAMADAN / SPLIT) & LABEL AKTA RACUN 1952
            ================================================================= */}
            {dispensiTab === 'dbb_khas' && standaloneCalc && (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="no-print xl:col-span-7 space-y-4">
                  {prescriptionExpired && (
                    <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] p-4 text-rose-950">
                      <div className="flex items-start gap-3">
                        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
                        <div>
                          <p className="text-sm font-semibold">
                            Pemberian DBB terbatal secara automatik — Preskripsi
                            telah tamat tempoh.
                          </p>
                          <p className="mt-1 text-xs text-rose-800">
                            Preskripsi tamat pada{' '}
                            <span className="font-mono-tabular font-semibold">
                              {formatShortDate(
                                selectedPatient.activePrescription.expiryDate,
                              )}
                            </span>
                            .
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {!prescriptionExpired && usingBypass && activeBypass && (
                    <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-slate-900 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-[200px]">
                        <div className="flex items-center gap-2 font-semibold text-[#0F766E]">
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                          <span>
                            Bypass Kelulusan DBB Aktif (
                            {activeBypass.reasonType} · Maks{' '}
                            {activeBypass.requestedBottles} Botol)
                          </span>
                        </div>
                        <p className="text-slate-700">
                          Bukti disahkan oleh{' '}
                          {activeBypass.evidenceVerifiedByStaff}:{' '}
                          <strong>{activeBypass.evidenceSummary}</strong> ·
                          Pegawai Farmasi:{' '}
                          <strong>
                            {activeBypass.approvedByPharmacistName}
                          </strong>{' '}
                          · Wajib pulang botol pada{' '}
                          <span className="font-mono-tabular font-semibold">
                            {formatShortDate(activeBypass.bottleReturnDueDate)}
                          </span>
                          .
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDispensiTab('bypass')}
                        className="whitespace-nowrap rounded-lg border border-teal-300 bg-white px-3 py-1.5 font-medium text-[#0F766E] hover:bg-teal-50"
                      >
                        Butiran Bypass
                      </button>
                    </div>
                  )}

                  {!prescriptionExpired && !dbbEligible && (
                    <div
                      className={`rounded-xl border p-4 text-xs flex flex-wrap items-center justify-between gap-3 ${
                        selectedPatient.dbbAssessment?.revokedReason ||
                        dbbEval.latestPositiveUrineDate
                          ? 'border-rose-200 bg-[#FFF1F2] text-rose-950'
                          : 'border-amber-200 bg-[#FFFBEB] text-amber-950'
                      }`}
                    >
                      <div className="space-y-1 flex-1 min-w-[200px]">
                        <p className="font-semibold">
                          {selectedPatient.dbbAssessment?.revokedReason
                            ? 'Kelayakan DBB Ditarik Balik — Kitaran 90 Hari Ditetap Semula'
                            : !dbbEval.isEligibleByLaw
                              ? 'Belum Memenuhi Syarat DBB (90 Hari & 3 Urin Negatif)'
                              : 'Sahkan Kelulusan Lampiran 12'}
                        </p>
                        <p>
                          {selectedPatient.dbbAssessment?.revokedReason ||
                            dbbEval.blockingReasons[0] ||
                            `Layak sehingga ${dbbEval.maxEligibleBottles} botol. Lengkapkan Lampiran 12.`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDispensiTab('bypass')}
                          className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          Bypass Farmasi
                        </button>
                        <button
                          type="button"
                          onClick={() => setDispensiTab('kelayakan')}
                          className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium text-white ${
                            selectedPatient.dbbAssessment?.revokedReason ||
                            dbbEval.latestPositiveUrineDate
                              ? 'bg-[#E11D48] hover:bg-rose-700'
                              : 'bg-amber-600 hover:bg-amber-700'
                          }`}
                        >
                          Lampiran 12
                        </button>
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleDispenseStandaloneDbb}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                      <div className="flex items-center gap-2">
                        <PackageCheck className="h-5 w-5 text-[#0F766E]" />
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          Bekalan Khas DBB (Standard / Ramadan / Split-Dose)
                        </h3>
                      </div>
                      <span className="font-mono-tabular text-[11px] font-medium text-slate-500">
                        Min {DBB_MIN_BOTTLES} · Maks {DBB_MAX_BOTTLES} Botol
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Bilangan Hari / Bekalan (Maks {dbbAllowedMax || 1}{' '}
                          Botol)
                        </label>
                        <input
                          type="number"
                          min={DBB_MIN_BOTTLES}
                          max={maxDaysForStandaloneMode}
                          disabled={!dbbEligible || !permissions.canDispenseDbb}
                          value={standaloneDays}
                          onChange={(e) =>
                            setStandaloneDays(Number(e.target.value))
                          }
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular disabled:bg-slate-50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Mod Pendispensan
                        </label>
                        <select
                          disabled={!dbbEligible || !permissions.canDispenseDbb}
                          value={standaloneMode}
                          onChange={(e) =>
                            setStandaloneMode(e.target.value as DbbMode)
                          }
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm disabled:bg-slate-50"
                        >
                          <option value="Standard">
                            Standard DBB (1 botol/hari)
                          </option>
                          <option value="Mod Ramadan">
                            Mod Ramadan (Sahur · 1 botol/hari)
                          </option>
                          <option value="Split-Dose">
                            Split-Dose (2 botol/hari)
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Tarikh Mula Bekalan
                        </label>
                        <input
                          type="date"
                          disabled={!dbbEligible || !permissions.canDispenseDbb}
                          value={standaloneStartDate}
                          onChange={(e) =>
                            setStandaloneStartDate(e.target.value)
                          }
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular disabled:bg-slate-50"
                        />
                      </div>
                    </div>

                    <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-4 text-xs space-y-2">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                        <div>
                          <span className="text-slate-500">
                            Bilangan Botol DBB
                          </span>
                          <p
                            className={`font-mono-tabular text-sm font-bold ${
                              standaloneBottleExceedsLimit
                                ? 'text-[#E11D48]'
                                : 'text-slate-900'
                            }`}
                          >
                            {standaloneCalc.bottleCount} botol
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">Sirap / Botol</span>
                          <p className="font-mono-tabular text-sm font-bold text-slate-900">
                            {standaloneCalc.syrupPerUnitMl} ml
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">
                            Jumlah Sirap (Lejar)
                          </span>
                          <p className="font-mono-tabular text-sm font-bold text-[#0F766E]">
                            {standaloneCalc.totalSyrupMl} ml
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">
                            Baki Lejar Live
                          </span>
                          <p
                            className={`font-mono-tabular text-sm font-bold ${
                              currentLedgerMl - standaloneCalc.totalSyrupMl < 0
                                ? 'text-[#E11D48]'
                                : 'text-slate-900'
                            }`}
                          >
                            {currentLedgerMl.toFixed(2)} →{' '}
                            {Number(
                              (
                                currentLedgerMl - standaloneCalc.totalSyrupMl
                              ).toFixed(2),
                            ).toFixed(2)}{' '}
                            ml
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">
                            Pencairan / Botol
                          </span>
                          <p className="font-mono-tabular text-sm font-bold text-slate-900">
                            {standaloneCalc.isDilutionExempt
                              ? 'Dikecualikan (>6h)'
                              : `${standaloneDilutionMl} ml`}
                          </p>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {standaloneCalc.ruleExplanation}
                      </p>
                    </div>

                    {!standaloneCalc.isDilutionExempt && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Isipadu Pencairan Setiap Botol (ml · Min{' '}
                          {standaloneCalc.recommendedDilutionPerBottleMl} ml)
                        </label>
                        <input
                          type="number"
                          min={standaloneCalc.recommendedDilutionPerBottleMl}
                          max={150}
                          disabled={!dbbEligible || !permissions.canDispenseDbb}
                          value={standaloneDilutionMl}
                          onChange={(e) =>
                            setStandaloneDilutionMl(Number(e.target.value))
                          }
                          className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Catatan Farmasi
                      </label>
                      <input
                        type="text"
                        disabled={!dbbEligible || !permissions.canDispenseDbb}
                        value={standaloneNotes}
                        onChange={(e) => setStandaloneNotes(e.target.value)}
                        placeholder="cth: Botol kosong terdahulu telah dipulangkan."
                        className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenSlipFromRecordOrDraft(latestPatientDbbRecord)
                        }
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#0F766E]" />
                        <span>Slip Pemulangan Botol</span>
                      </button>
                      <button
                        type="submit"
                        disabled={
                          !dbbEligible ||
                          !permissions.canDispenseDbb ||
                          standaloneBottleExceedsLimit
                        }
                        className="whitespace-nowrap rounded-lg bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Dispens DBB &amp; Tolak Lejar
                      </button>
                    </div>
                  </form>
                </div>

                <div className="xl:col-span-5">
                  <PoisonActLabelPreview
                    patient={selectedPatient}
                    record={latestPatientDbbRecord}
                    previewDoseMg={standaloneCalc.doseMg}
                    previewSyrupMl={standaloneCalc.syrupPerUnitMl}
                    previewDilutionMl={standaloneDilutionMl}
                    previewIsExempt={standaloneCalc.isDilutionExempt}
                    previewMode={standaloneMode}
                    previewDays={standaloneDays}
                    previewBottleCount={standaloneCalc.bottleCount}
                  />
                </div>
              </div>
            )}

            {/* =================================================================
                TAB 3: KELAYAKAN PROGRESIF DBB (LAMPIRAN 12 & 13)
            ================================================================= */}
            {dispensiTab === 'kelayakan' && (
              <div className="no-print">
                <DbbStabilityChecklist
                  patient={selectedPatient}
                  onSaveAssessment={handleSaveAssessment}
                  onOpenContractModal={() => setContractOpen(true)}
                />
              </div>
            )}

            {/* =================================================================
                TAB 4: BYPASS DBB FARMASI (1-6 BOTOL)
            ================================================================= */}
            {dispensiTab === 'bypass' && (
              <div className="no-print">
                <DbbBypassApprovalPanel
                  patient={selectedPatient}
                  dbbEval={dbbEval}
                  onGoToDispense={() => {
                    setRegimen('DOT & DBB (1-6 Botol)');
                    setDispensiTab('kaunter');
                  }}
                  onOpenSlipPreview={(payload) => setSlipPreview(payload)}
                />
              </div>
            )}
          </>
        ) : (
          <EmptyState
            title="Pilih Pesakit"
            description="Sila pilih pesakit aktif daripada senarai di sebelah kiri."
          />
        )}
      </div>

      {/* Modal Override Doktor (Dos Tertinggal >= 4 Hari) */}
      <DoctorOverrideModal
        open={overrideModalOpen}
        patient={selectedPatient}
        evaluation={evaluation}
        proposedDoseMg={doseMg}
        onConfirm={(approvedDose, reason) =>
          executeDispense(approvedDose, reason)
        }
        onCancel={() => setOverrideModalOpen(false)}
      />

      {/* Modal Kontrak DBB (Lampiran 13) */}
      {selectedPatient && (
        <DbbContractModal
          open={contractOpen}
          patient={selectedPatient}
          onClose={() => setContractOpen(false)}
        />
      )}

      {/* Modal Cetak Slip Persetujuan Pemulangan Botol DBB */}
      {selectedPatient && (
        <PrintPreviewModal
          isOpen={slipPreview !== null}
          onClose={() => setSlipPreview(null)}
          onConfirmPrint={handleConfirmSlipPrint}
          title="SLIP PERSETUJUAN MENGEMBALIKAN BOTOL DOS BAWA BALIK (DBB) YANG TELAH DIBEKALKAN"
          documentCode="SLIP PEMULANGAN BOTOL DBB"
          referenceNumber={`${facility.facilityCode || 'KKM'}/DBB-SLIP/${today.slice(0, 7).replace('-', '')}/${selectedPatient.methadoneId}`}
          includeLetterhead
          confirmLabel="Sahkan & Cetak / Simpan PDF"
        >
          {slipPreview && (
            <BottleReturnConsentSlipPrint
              hideHeader
              patient={selectedPatient}
              bottleCount={slipPreview.bottleCount}
              doseMg={selectedPatient.activePrescription.doseMg}
              syrupPerBottleMl={
                standaloneCalc?.syrupPerUnitMl ||
                Number(
                  (
                    selectedPatient.activePrescription.doseMg / strength
                  ).toFixed(2),
                )
              }
              dilutionPerBottleMl={
                standaloneCalc?.isDilutionExempt
                  ? 0
                  : dispensiTab === 'kaunter'
                    ? dbbDilutionMl
                    : standaloneDilutionMl
              }
              startDate={slipPreview.startDate}
              endDate={slipPreview.endDate}
              returnDueDate={slipPreview.returnDueDate}
              isBypass={slipPreview.isBypass}
              bypassReasonType={slipPreview.bypassReasonType}
              amalanReason={slipPreview.amalanReason}
              evidenceSummary={slipPreview.evidenceSummary}
              evidenceRefNo={slipPreview.evidenceRefNo}
              pharmacistName={slipPreview.pharmacistName}
              pharmacistRegNo={slipPreview.pharmacistRegNo}
              verifiedByStaff={slipPreview.verifiedByStaff}
            />
          )}
        </PrintPreviewModal>
      )}
    </div>
  );
};
