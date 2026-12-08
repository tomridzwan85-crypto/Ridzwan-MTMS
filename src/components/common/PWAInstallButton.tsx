import React, { useState } from 'react';
import { Download, Laptop, CheckCircle, Smartphone, X, ShieldCheck } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'compact' | 'full' | 'outline';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') {
      return (
        <span
          title="Sistem beroperasi sebagai aplikasi kendiri luar talian"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/60 ${className}`}
        >
          <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
          <span>Mod Terpasang</span>
        </span>
      );
    }
    return (
      <div className={`flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-medium ${className}`}>
        <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>MTMS Clinic telah dipasang secara rasmi pada peranti ini. Boleh dibuka terus tanpa talian internet.</span>
      </div>
    );
  }

  const handleInstallClick = async () => {
    if (isIOS) {
      setShowIosGuide(true);
      return;
    }
    await promptInstall();
  };

  // If not installable and not iOS, don't clutter the header unless in 'full' mode for info
  if (!isInstallable && !isIOS && variant !== 'full') {
    return null;
  }

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          title="Pasang aplikasi MTMS Clinic terus ke komputer/tablet untuk kegunaan tanpa internet"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/80 transition shadow-xs ${className}`}
        >
          <Download className="w-3.5 h-3.5 text-indigo-600" />
          <span>Pasang App (PWA)</span>
        </button>
      ) : variant === 'outline' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-indigo-300 text-indigo-700 bg-white hover:bg-indigo-50 transition shadow-xs ${className}`}
        >
          <Laptop className="w-4 h-4 text-indigo-600" />
          <span>Pasang di Desktop / Kaunter</span>
        </button>
      ) : (
        <div className={`p-4 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-xl shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${className}`}>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-gray-900">Pasang MTMS Clinic ke Komputer Kaunter</h4>
              <p className="text-xs text-gray-600 mt-0.5">
                Jalankan sistem sebagai tetingkap program kendiri desktop (PWA) tanpa bergantung pada pelayar web atau internet luar.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-sm transition whitespace-nowrap self-end sm:self-auto"
          >
            <Download className="w-4 h-4" />
            <span>Pasang Sekarang</span>
          </button>
        </div>
      )}

      {/* Modal panduan iOS Safari */}
      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-5 text-gray-900">
            <div className="flex items-center justify-between border-b pb-3 mb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-indigo-600" />
                <h3 className="text-sm font-bold">Pasang di iPad / iPhone (Safari)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-xs text-gray-700 space-y-2 list-decimal list-inside leading-relaxed mb-4">
              <li>Tekan butang <strong className="text-gray-900">Kongsi (Share)</strong> di bar menu Safari.</li>
              <li>Skrol ke bawah dan pilih <strong className="text-gray-900">Tambah ke Skrin Utama (Add to Home Screen)</strong>.</li>
              <li>Tekan <strong className="text-gray-900">Tambah (Add)</strong> di bucu atas kanan.</li>
            </ol>
            <div className="flex items-center gap-2 p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
              <ShieldCheck className="w-4 h-4 shrink-0 text-blue-600" />
              <span>Sistem sedia dibuka bila-bila masa dari skrin utama walaupun ketiadaan internet.</span>
            </div>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-4 w-full py-2 bg-gray-900 text-white text-xs font-semibold rounded-lg hover:bg-gray-800"
            >
              Faham
            </button>
          </div>
        </div>
      )}
    </>
  );
};
