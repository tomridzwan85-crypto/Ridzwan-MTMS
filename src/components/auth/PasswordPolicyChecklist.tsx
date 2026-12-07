import React from 'react';
import { Check, Circle } from 'lucide-react';
import { evaluatePasswordPolicy } from '../../utils/passwordPolicy';

interface PasswordPolicyChecklistProps {
  password: string;
}

export const PasswordPolicyChecklist: React.FC<PasswordPolicyChecklistProps> = ({
  password,
}) => {
  const policy = evaluatePasswordPolicy(password);
  const started = password.length > 0;

  const rules = [
    {
      label: 'Panjang 6 hingga 12 aksara (Min. 6, Maks. 12)',
      met: policy.lengthMet,
    },
    {
      label: 'Sekurang-kurangnya 1 huruf besar (A–Z)',
      met: policy.hasUppercase,
    },
    {
      label: 'Sekurang-kurangnya 1 aksara khas (cth: @, #, !, $, %)',
      met: policy.hasSpecialChar,
    },
    {
      label: 'Tiada ruang kosong',
      met: started && policy.hasNoSpaces,
    },
  ];

  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2.5">
      <p className="text-[11px] font-semibold text-slate-700">
        Syarat Keselamatan Kata Laluan
      </p>
      <ul className="mt-1.5 space-y-1">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={`flex items-center gap-2 text-[11px] ${
              rule.met
                ? 'font-medium text-[#16A34A]'
                : started
                  ? 'text-slate-600'
                  : 'text-slate-500'
            }`}
          >
            {rule.met ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
            ) : (
              <Circle className="h-3 w-3 shrink-0 text-slate-400" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
