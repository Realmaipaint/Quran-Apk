import React from 'react';
import { Home, BookOpen, Compass, LayoutGrid } from 'lucide-react';
import type { Lang, TabId } from '../lib/types';
import { tt } from '../lib/i18n';

interface BottomNavProps {
  active: TabId;
  onSelect: (tab: TabId) => void;
  lang: Lang;
}

const TABS: Array<{ id: TabId; labelKey: string; Icon: React.FC<{ className?: string }> }> = [
  { id: 'home', labelKey: 'nav_home', Icon: Home },
  { id: 'index', labelKey: 'nav_index', Icon: BookOpen },
  { id: 'qibla', labelKey: 'nav_qibla', Icon: Compass },
  { id: 'more', labelKey: 'nav_more', Icon: LayoutGrid },
];

export const BottomNav: React.FC<BottomNavProps> = ({ active, onSelect, lang }) => {
  return (
    <nav
      aria-label={tt(lang, 'main_menu')}
      className="fixed bottom-0 left-0 right-0 z-20 flex justify-center border-t border-[var(--line)] bg-[var(--nav)] backdrop-blur-md rounded-t-2xl"
      style={{ paddingBottom: 'var(--safe-b)' }}
    >
      <div className="w-full max-w-3xl grid grid-cols-4 h-[60px]">
        {TABS.map(({ id, labelKey, Icon }) => {
          const isOn = active === id;
          return (
            <button
              key={id}
              onClick={() => onSelect(id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors whitespace-nowrap ${
                isOn ? 'text-[var(--green)] font-semibold' : 'text-[var(--mute)] hover:text-[var(--ink)]'
              }`}
            >
              <span
                className={`flex items-center justify-center w-10 h-7 rounded-full transition-colors ${
                  isOn ? 'bg-[var(--mint)] text-[var(--green)]' : ''
                }`}
              >
                <Icon className="w-[20px] h-[20px]" />
              </span>
              <span>{tt(lang, labelKey)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
