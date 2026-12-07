import React, { useEffect } from 'react';

interface ActionSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  titleRtl?: boolean;
  children: React.ReactNode;
}

export const ActionSheet: React.FC<ActionSheetProps> = ({
  open,
  onClose,
  title,
  titleRtl,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-[71] w-full max-w-xl bg-[var(--bg)] border border-[var(--line)] border-b-0 rounded-t-3xl px-5 pt-2 max-h-[86vh] overflow-y-auto clean-scroll shadow-2xl"
        style={{ paddingBottom: 'calc(22px + var(--safe-b))' }}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--line)] mx-auto mt-1 mb-3.5" />
        {title && (
          <h3
            className={`font-semibold text-[15px] text-[var(--ink)] mb-3 ${
              titleRtl ? 'font-quran text-xl text-right' : ''
            }`}
            dir={titleRtl ? 'rtl' : undefined}
          >
            {title}
          </h3>
        )}
        {children}
      </div>
    </div>
  );
};
