import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Kbd } from '@/components/ui/kbd';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { qk } from '../lib/queries';
import type { Role, StudentSummary } from '../lib/types';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const SHORTCUT_KEY = isMac ? '⌘' : 'Ctrl';

const SCREENS: Record<Role, { to: string; label: string; keywords: string[] }[]> = {
  Student: [
    { to: '/app', label: '首頁', keywords: ['home'] },
    { to: '/app/book', label: '預約課程', keywords: ['book'] },
    { to: '/app/calendar', label: '行事曆', keywords: ['calendar'] },
    { to: '/app/quota', label: '堂數與付款', keywords: ['quota', 'pay'] },
    { to: '/app/alerts', label: '通知', keywords: ['alerts'] },
    { to: '/app/profile', label: '個人資料', keywords: ['profile'] },
  ],
  Teacher: [
    { to: '/teacher', label: '首頁', keywords: ['home'] },
    { to: '/teacher/calendar', label: '行事曆', keywords: ['calendar'] },
    { to: '/teacher/availability', label: '可預約時段（每週時段、特殊日期）', keywords: ['availability', 'hours', 'schedule', '休息'] },
    { to: '/teacher/students', label: '學生', keywords: ['students'] },
    { to: '/teacher/requests', label: '申請（改時間、回報、新學生）', keywords: ['requests', 'reports'] },
    { to: '/teacher/payments', label: '付款（收據確認）', keywords: ['payments', 'receipts'] },
    { to: '/teacher/consults', label: '諮詢', keywords: ['consults'] },
    { to: '/teacher/reels', label: '網站精彩片段', keywords: ['reels', 'instagram'] },
  ],
};

/** ⌘K / Ctrl+K: jump to any page or common action; Iris can also jump to a student from the cached list. */
export function CommandMenu({ role, open, setOpen }: { role: Role; open: boolean; setOpen: (open: boolean) => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(!open); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);
  // cmdk's dialog has no Trigger, so Radix has nothing to return focus to: remember the opener and give focus back on close.
  // Read while rendering (before Radix moves focus into the dialog); skipped when the opener is gone or was never focused.
  const opener = useRef<Element | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) opener.current = document.activeElement;
  useEffect(() => {
    wasOpen.current = open;
    if (open) return;
    setSearch('');
    const el = opener.current;
    opener.current = null;
    if (!(el instanceof HTMLElement) || el === document.body) return;
    const t = window.setTimeout(() => { if (el.isConnected) el.focus({ preventScroll: true }); }, 0);
    return () => window.clearTimeout(t);
  }, [open]);

  const students = role === 'Teacher' ? qc.getQueryData<StudentSummary[]>(qk.students) ?? [] : [];
  const go = (to: string) => { setOpen(false); navigate(to, { viewTransition: true }); };

  return (
    <CommandDialog open={open} onOpenChange={setOpen} label="快速搜尋">
      <CommandInput value={search} onValueChange={setSearch} placeholder="搜尋畫面、學生或動作…" />
      <CommandList>
        <CommandEmpty>找不到結果</CommandEmpty>
        <CommandGroup heading="畫面">
          {SCREENS[role].map((s) => <CommandItem key={s.to} value={s.label} keywords={s.keywords} onSelect={() => go(s.to)}>{s.label}</CommandItem>)}
        </CommandGroup>
        <CommandGroup heading="動作">
          {role === 'Student' ? (
            <CommandItem value="預約課程 book a class" onSelect={() => go('/app/book')}>預約一堂課<span className="text-caption text-muted">B</span></CommandItem>
          ) : (
            <>
              <CommandItem value="確認收據 confirm receipts" onSelect={() => go('/teacher/payments')}>確認收據</CommandItem>
              <CommandItem value="處理改時間 approve requests" onSelect={() => go('/teacher/requests')}>處理改時間申請</CommandItem>
              <CommandItem value="審核回報 reports" onSelect={() => go('/teacher/requests?tab=reports')}>審核回報</CommandItem>
            </>
          )}
        </CommandGroup>
        {students.length > 0 && (
          <CommandGroup heading="學生">
            {students.map((s) => (
              <CommandItem key={s.id} value={`${s.name} ${s.lineId ?? ''}`} onSelect={() => go(`/teacher/students/${s.id}`)}>
                {s.name}<span className="text-caption text-muted">剩 {s.credits} 堂</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
      <div className="flex gap-4 border-t border-line px-4 py-3 text-over tracking-normal text-muted" aria-hidden="true">
        <span><Kbd>↑</Kbd><Kbd>↓</Kbd> 選擇</span>
        <span><Kbd>Enter</Kbd> 開啟</span>
        <span><Kbd>Esc</Kbd> 關閉</span>
        <span><Kbd>{SHORTCUT_KEY}</Kbd><Kbd>K</Kbd> 開關</span>
      </div>
    </CommandDialog>
  );
}
