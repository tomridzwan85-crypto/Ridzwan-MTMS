import React from 'react';
import { Pill, ShieldCheck, Stethoscope, UserCheck } from 'lucide-react';
import type { ClinicalUserRole, UserRole } from '../../types/auth';
import { getRegistrationFieldSpec } from '../../utils/passwordPolicy';

export type RoleRegistrationNumbers = Record<ClinicalUserRole, string> & {
  Admin?: string;
};

interface ProfessionalRegistrationFieldProps {
  role: UserRole | ClinicalUserRole;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  compact?: boolean;
  showHelperText?: boolean;
}

export const ProfessionalRegistrationField: React.FC<
  ProfessionalRegistrationFieldProps
> = ({
  role,
  value,
  onChange,
  required = true,
  compact = false,
  showHelperText = true,
}) => {
  const spec = getRegistrationFieldSpec(role);

  const renderRoleMeta = () => {
    switch (role) {
      case 'Pegawai Perubatan':
        return {
          inputId: 'reg-no-mo',
          inputName: 'medicalOfficerRegNo',
          authority: 'Majlis Perubatan Malaysia (MMC)',
          icon: <Stethoscope className="h-4 w-4 text-[#0F766E]" />,
        };
      case 'Pegawai Farmasi':
        return {
          inputId: 'reg-no-pharmacist',
          inputName: 'pharmacistRegNo',
          authority: 'Lembaga Farmasi Malaysia (LFM)',
          icon: <Pill className="h-4 w-4 text-[#0F766E]" />,
        };
      case 'PPP / Jururawat':
        return {
          inputId: 'reg-no-ppp',
          inputName: 'assistantMedicalOfficerRegNo',
          authority: 'Lembaga Pembantu Perubatan / LJM',
          icon: <UserCheck className="h-4 w-4 text-[#0F766E]" />,
        };
      default:
        return {
          inputId: 'reg-no-admin',
          inputName: 'adminRegNo',
          authority: 'Pentadbiran Klinik KKM',
          icon: <ShieldCheck className="h-4 w-4 text-[#0F766E]" />,
        };
    }
  };

  const meta = renderRoleMeta();

  return (
    <div data-active-reg-role={role}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor={meta.inputId}
          className="block text-xs font-medium text-slate-700"
        >
          {compact ? spec.shortLabel : spec.label}
          {required ? ' *' : ''}
        </label>
        {!compact && (
          <span className="text-[11px] font-medium text-[#0F766E]">
            {meta.authority}
          </span>
        )}
      </div>

      <div className="relative mt-1">
        <span className="pointer-events-none absolute left-3 top-2.5">
          {meta.icon}
        </span>
        <input
          id={meta.inputId}
          name={meta.inputName}
          type="text"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={spec.placeholder}
          className="w-full rounded-lg border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-sm font-mono-tabular text-slate-900 focus:border-[#0F766E] focus:outline-none"
        />
      </div>

      {showHelperText && !compact && (
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          {spec.helperText}
        </p>
      )}
    </div>
  );
};
