import React from 'react';
import { Printer } from 'lucide-react';

interface PrintWrapperProps {
  title: string;
  children: React.ReactNode;
  onAfterPrint?: () => void;
}

export const PrintWrapper: React.FC<PrintWrapperProps> = ({
  title,
  children,
  onAfterPrint,
}) => {
  const handlePrint = () => {
    window.print();
    if (onAfterPrint) onAfterPrint();
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-slate-50 px-4 py-2.5">
        <span className="text-xs font-medium text-slate-700">{title}</span>
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#115E59]"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Cetak / Simpan PDF</span>
        </button>
      </div>
      <div className="print-area">{children}</div>
    </div>
  );
};
