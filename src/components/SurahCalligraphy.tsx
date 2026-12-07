import React from 'react';
import { getSurahCalligraphyChars } from '../lib/quranLib';

interface SurahCalligraphyProps {
  surahNumber: number;
  withPrefix?: boolean;
  className?: string;
  title?: string;
}

export const SurahCalligraphy: React.FC<SurahCalligraphyProps> = ({
  surahNumber,
  withPrefix = true,
  className = '',
  title,
}) => {
  const { prefix, nameChar } = getSurahCalligraphyChars(surahNumber);
  return (
    <span
      className={`font-surah-calli inline-flex items-center select-none ${className}`}
      dir="rtl"
      lang="ar"
      translate="no"
      aria-label={title}
      style={{ gap: '0.1em' }}
    >
      {withPrefix && <span>{prefix}</span>}
      <span>{nameChar}</span>
    </span>
  );
};
