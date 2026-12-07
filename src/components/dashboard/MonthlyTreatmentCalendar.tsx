import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Database,
  UserPlus,
} from 'lucide-react';
import { MALAY_MONTHS } from '../../constants/sopDefaults';
import type { DispensiTabId } from '../../context/AppContext';
import type { AppPageId, MtmsDatabase } from '../../types';
import { formatMalayDate } from '../../utils/dateFormatters';
import {
  CALENDAR_CATEGORY_META,
  compileMonthlyTreatmentCalendar,
  type CalendarTreatmentCategory,
} from '../../utils/treatmentCalendar';

interface MonthlyTreatmentCalendarProps {
  db: MtmsDatabase;
  todayIso: string;
  onNavigate: (page: AppPageId) => void;
  onOpenDispensi?: (tab?: DispensiTabId, patientId?: string) => void;
  canLoadDemo?: boolean;
  onLoadDemoData?: () => void;
  canRegisterPatient?: boolean;
}

const WEEKDAY_HEADERS = [
  'Isnin',
  'Selasa',
  'Rabu',
  'Khamis',
  'Jumaat',
  'Sabtu',
  'Ahad',
];

const CATEGORY_ORDER: CalendarTreatmentCategory[] = [
  'DOT',
  'DOT_DBB',
  'SPLIT_DOSE',
  'LAIN_LAIN',
];

export const MonthlyTreatmentCalendar: React.FC<MonthlyTreatmentCalendarProps> = ({
  db,
  todayIso,
  onNavigate,
  onOpenDispensi,
  canLoadDemo = false,
  onLoadDemoData,
  canRegisterPatient = false,
}) => {
  const initialYear = Number(todayIso.slice(0, 4)) || new Date().getFullYear();
  const initialMonth = Number(todayIso.slice(5, 7)) || new Date().getMonth() + 1;

  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth);
  const [selectedDateIso, setSelectedDateIso] = useState(todayIso);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<
    'ALL' | CalendarTreatmentCategory
  >('ALL');

  const calendarData = useMemo(
    () => compileMonthlyTreatmentCalendar(db, viewYear, viewMonth, todayIso),
    [db, viewYear, viewMonth, todayIso],
  );

  const selectedDay = useMemo(() => {
    const found = calendarData.days.find((d) => d.dateIso === selectedDateIso);
    if (found) return found;
    return (
      calendarData.days.find((d) => d.isToday) || calendarData.days[0] || null
    );
  }, [calendarData.days, selectedDateIso]);

  const availableYears = useMemo(() => {
    const minY = Math.min(2024, initialYear - 1);
    const maxY = Math.max(2027, initialYear + 1);
    const list: number[] = [];
    for (let y = minY; y <= maxY; y += 1) {
      list.push(y);
    }
    return list;
  }, [initialYear]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(initialYear);
    setViewMonth(initialMonth);
    setSelectedDateIso(todayIso);
  };

  const filteredDayEntries = useMemo(() => {
    if (!selectedDay) return [];
    if (activeCategoryFilter === 'ALL') return selectedDay.entries;
    return selectedDay.entries.filter(
      (entry) => entry.category === activeCategoryFilter,
    );
  }, [selectedDay, activeCategoryFilter]);

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white">
      {/* Calendar Top Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium text-[#0F766E]">
            <CalendarDays className="h-4 w-4 shrink-0" />
            <span>Kalendar Rawatan Bulanan</span>
          </div>
          <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900">
            Jadual Rawatan Pesakit —{' '}
            <span className="text-[#0F766E]">{calendarData.monthLabel}</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Bulan sebelumnya"
            className="inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] bg-white p-2 text-slate-700 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <select
            value={viewMonth}
            onChange={(e) => setViewMonth(Number(e.target.value))}
            aria-label="Pilih bulan"
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
          >
            {MALAY_MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            aria-label="Pilih tahun"
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-mono-tabular font-semibold text-slate-800"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Bulan seterusnya"
            className="inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] bg-white p-2 text-slate-700 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleJumpToday}
            className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Hari Ini
          </button>
        </div>
      </div>

      {/* Reference Legend (Legenda Rujukan) + Category Filter */}
      <div className="border-b border-[#E2E8F0] bg-slate-50/70 px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <span className="font-semibold text-slate-800">Legenda:</span>

            <span className="inline-flex items-center gap-1.5 text-slate-800">
              <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded border border-slate-300 bg-white px-1 font-mono-tabular text-xs font-extrabold text-black">
                N
              </span>
              <span className="font-semibold text-black">
                Jumlah Kedatangan (DOT sahaja · DBB tidak dikira)
              </span>
            </span>

            {CATEGORY_ORDER.map((catKey) => {
              const meta = CALENDAR_CATEGORY_META[catKey];
              return (
                <span
                  key={catKey}
                  title={meta.description}
                  className="inline-flex items-center gap-1.5 text-slate-700"
                >
                  <span
                    className={`h-3 w-3 shrink-0 rounded-sm ${meta.swatchBgClass}`}
                    aria-hidden="true"
                  />
                  <span className={`font-semibold ${meta.textColorClass}`}>
                    {meta.label}
                  </span>
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1">
            <button
              type="button"
              onClick={() => setActiveCategoryFilter('ALL')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                activeCategoryFilter === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Semua Kategori
            </button>
            {CATEGORY_ORDER.map((catKey) => {
              const meta = CALENDAR_CATEGORY_META[catKey];
              const isSelected = activeCategoryFilter === catKey;
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setActiveCategoryFilter(catKey)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    isSelected
                      ? `${meta.swatchBgClass} text-white`
                      : `${meta.textColorClass} hover:bg-slate-100`
                  }`}
                >
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Empty Patient State Helper inside Calendar */}
      {db.patients.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#FFFBEB] px-5 py-3 text-xs text-amber-950">
          <p>
            Tiada pesakit berdaftar dalam pangkalan data lagi. Daftar pesakit atau muatkan Data Demo untuk melihat taburan rawatan pada kalendar bulanan.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {canRegisterPatient && (
              <button
                type="button"
                onClick={() => onNavigate('patients')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Daftar Pesakit Pertama</span>
              </button>
            )}
            {canLoadDemo && onLoadDemoData && (
              <button
                type="button"
                onClick={onLoadDemoData}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50"
              >
                <Database className="h-3.5 w-3.5" />
                <span>Muat Data Demo KKM</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Split: 8-Col Monthly Grid + 4-Col Selected Date Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12">
        {/* Monthly Grid */}
        <div className="xl:col-span-8 p-4 sm:p-5 border-b xl:border-b-0 xl:border-r border-[#E2E8F0]">
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1.5 pb-2">
                {WEEKDAY_HEADERS.map((dayName, idx) => (
                  <div
                    key={dayName}
                    className={`py-1.5 text-center text-xs font-semibold ${
                      idx >= 5 ? 'text-slate-500' : 'text-slate-700'
                    }`}
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {/* Calendar Day Cells */}
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: calendarData.leadingEmptyCells }).map(
                  (_, idx) => (
                    <div
                      key={`empty_${idx}`}
                      className="min-h-[106px] rounded-lg border border-dashed border-slate-200 bg-slate-50/50"
                    />
                  ),
                )}

                {calendarData.days.map((day) => {
                  const isSelected = selectedDay?.dateIso === day.dateIso;
                  const displayTotal =
                    activeCategoryFilter === 'ALL'
                      ? day.totalCount
                      : day.counts[activeCategoryFilter];

                  return (
                    <button
                      key={day.dateIso}
                      type="button"
                      onClick={() => setSelectedDateIso(day.dateIso)}
                      className={`group flex min-h-[106px] flex-col justify-between rounded-lg border p-2 text-left transition-colors ${
                        isSelected
                          ? 'border-[#0F766E] bg-teal-50/30 ring-1 ring-[#0F766E]'
                          : day.isToday
                            ? 'border-slate-400 bg-slate-50/80 hover:border-[#0F766E]'
                            : day.isWeekend
                              ? 'border-[#E2E8F0] bg-slate-50/40 hover:border-slate-300'
                              : 'border-[#E2E8F0] bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Top Row: Day Number (left) + LARGE BLACK TOTAL (right) */}
                      <div className="flex w-full items-start justify-between gap-1">
                        <div className="min-w-0">
                          <span
                            className={`inline-block font-mono-tabular text-xs font-semibold ${
                              day.isToday
                                ? 'text-[#0F766E] underline underline-offset-2'
                                : 'text-slate-600'
                            }`}
                          >
                            {day.dayNumber}
                          </span>
                          {day.isToday && (
                            <span className="block text-[9px] font-semibold uppercase tracking-wide text-[#0F766E]">
                              Hari Ini
                            </span>
                          )}
                        </div>

                        <div className="text-right">
                          <span
                            className="block font-mono-tabular text-xl sm:text-2xl font-extrabold leading-none text-black"
                            title={`Jumlah keseluruhan pesakit pada ${day.dateIso}: ${displayTotal}`}
                          >
                            {displayTotal}
                          </span>
                        </div>
                      </div>

                      {/* Bottom 2x2 Category Breakdown (Smaller & Distinctly Colored) */}
                      <div className="mt-2 space-y-1">
                        <div className="grid w-full grid-cols-2 gap-1">
                          {CATEGORY_ORDER.map((catKey) => {
                            const meta = CALENDAR_CATEGORY_META[catKey];
                            const val = day.counts[catKey];
                            const dimmed =
                              (activeCategoryFilter !== 'ALL' &&
                                activeCategoryFilter !== catKey) ||
                              val === 0;
                            return (
                              <div
                                key={catKey}
                                className={`flex items-center justify-between rounded border px-1 py-0.5 text-[10px] leading-tight transition-opacity ${
                                  meta.cellBgClass
                                } ${meta.borderClass} ${meta.textColorClass} ${
                                  dimmed ? 'opacity-35' : 'opacity-100'
                                }`}
                              >
                                <span className="truncate font-medium">
                                  {meta.shortLabel}
                                </span>
                                <span className="ml-0.5 font-mono-tabular text-[11px] font-bold">
                                  {val}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        {day.dbbTakeHomeCount > 0 && (
                          <p
                            className="truncate text-[9px] font-medium text-slate-400"
                            title={`${day.dbbTakeHomeCount} pesakit dalam tempoh DBB (tidak dikira kedatangan)`}
                          >
                            Liputan DBB: {day.dbbTakeHomeCount} (tak dikira)
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Selected Date Detail Panel (Sub-Kategori 1.2) */}
        <div className="xl:col-span-4 flex flex-col justify-between bg-slate-50/40 p-4 sm:p-5">
          {selectedDay ? (
            <div className="space-y-4">
              <div className="border-b border-[#E2E8F0] pb-3">
                <p className="text-[11px] font-semibold text-[#0F766E]">
                  {selectedDay.isPast
                    ? 'Rekod Tarikh Terdahulu'
                    : selectedDay.isToday
                      ? 'Operasi Hari Ini'
                      : 'Jadual Akan Datang'}
                </p>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {formatMalayDate(selectedDay.dateIso)}
                  </h3>
                  <div className="text-right">
                    <span className="font-mono-tabular text-2xl font-extrabold text-black">
                      {selectedDay.totalCount}
                    </span>
                    <span className="ml-1 text-xs font-medium text-slate-600">
                      kedatangan
                    </span>
                  </div>
                </div>
              </div>

              {/* 4-Category Summary Row for Selected Date */}
              <div className="grid grid-cols-2 gap-2">
                {CATEGORY_ORDER.map((catKey) => {
                  const meta = CALENDAR_CATEGORY_META[catKey];
                  const val = selectedDay.counts[catKey];
                  return (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() =>
                        setActiveCategoryFilter((prev) =>
                          prev === catKey ? 'ALL' : catKey,
                        )
                      }
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                        activeCategoryFilter === catKey
                          ? `${meta.cellBgClass} ${meta.borderClass} ring-1 ring-current ${meta.textColorClass}`
                          : 'border-[#E2E8F0] bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <span
                          className={`block truncate text-xs font-semibold ${meta.textColorClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <span
                        className={`font-mono-tabular text-sm font-bold ${meta.textColorClass}`}
                      >
                        {val}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Patient Breakdown List for Selected Date */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Senarai Kedatangan Harian ({filteredDayEntries.length})
                  </span>
                  {activeCategoryFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setActiveCategoryFilter('ALL')}
                      className="text-[11px] font-medium text-[#0F766E] hover:underline"
                    >
                      Papar Semua
                    </button>
                  )}
                </div>

                {filteredDayEntries.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-white p-6 text-center text-xs text-slate-500">
                    Tiada kedatangan dijadualkan dalam kategori ini pada{' '}
                    {formatMalayDate(selectedDay.dateIso)}.
                  </div>
                ) : (
                  <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                    {filteredDayEntries.map((entry) => {
                      const meta = CALENDAR_CATEGORY_META[entry.category];
                      return (
                        <div
                          key={`${selectedDay.dateIso}_${entry.patientId}`}
                          className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {entry.fullName}
                              </p>
                              <p className="font-mono-tabular text-[11px] text-slate-500">
                                {entry.methadoneId} · {entry.doseMg} mg ·{' '}
                                {entry.phase}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.cellBgClass} ${meta.borderClass} ${meta.textColorClass}`}
                            >
                              {meta.shortLabel}
                            </span>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5 text-[11px]">
                            <span className="truncate text-slate-600">
                              {entry.detailLabel} ·{' '}
                              <span
                                className={
                                  entry.source === 'Direkod'
                                    ? 'font-semibold text-emerald-700'
                                    : 'text-slate-500'
                                }
                              >
                                {entry.source}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (entry.targetPage === 'dispensi' && onOpenDispensi) {
                                  onOpenDispensi('kaunter', entry.patientId);
                                } else {
                                  onNavigate(entry.targetPage);
                                }
                              }}
                              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0F766E] hover:underline"
                            >
                              <span>Buka</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Separate Reference Section: DBB Take-Home (Excluded from Daily Attendance Count) */}
              {selectedDay.dbbTakeHomeEntries.length > 0 && (
                <div className="rounded-lg border border-dashed border-blue-200 bg-[#EFF6FF]/60 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#1D4ED8]">
                      Dalam Liputan DBB — Tidak Dikira Kedatangan (
                      {selectedDay.dbbTakeHomeEntries.length})
                    </span>
                  </div>
                  <div className="max-h-[150px] space-y-1.5 overflow-y-auto pr-1">
                    {selectedDay.dbbTakeHomeEntries.map((item) => (
                      <div
                        key={`dbb_${selectedDay.dateIso}_${item.patientId}`}
                        className="rounded border border-blue-100 bg-white px-2.5 py-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-slate-800">
                            {item.fullName}
                          </span>
                          <span className="shrink-0 font-mono-tabular text-[10px] font-semibold text-[#1D4ED8]">
                            {item.methadoneId}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-slate-500">
                          {item.detailLabel}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
            <button
              type="button"
              onClick={() =>
                onOpenDispensi
                  ? onOpenDispensi('kaunter')
                  : onNavigate('dispensi')
              }
              className="flex-1 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-2 text-center text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              Buka Kaunter Dispensi
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenDispensi
                  ? onOpenDispensi('kelayakan')
                  : onNavigate('dispensi')
              }
              className="flex-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-center text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Kelayakan &amp; Bypass DBB
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
