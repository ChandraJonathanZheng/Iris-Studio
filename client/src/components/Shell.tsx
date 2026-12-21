import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate, type LinkProps } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { session, useLogout, useMe, useOverview } from '../lib/queries';
import { prefetchRoute } from '../lib/prefetch';
import { initialOf } from '../lib/date';
import type { Me, Overview, Role } from '../lib/types';
import { CommandMenu, SHORTCUT_KEY } from './CommandMenu';
import { Icon, type IconName } from './Icon';
import { IrisLogo } from './IrisLogo';
import { PageSkeleton } from './ui';
import { MovingPill } from './motion';
import { cn } from '@/lib/cn';
import { IconButton } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface Item {
  to: string; label: string; short: string; icon: IconName; end?: boolean;
  /** count badge; with `dot` only an unread dot is shown */
  badge?: number; dot?: boolean;
  /** sidebar only — on phones it lives behind 更多 */
  sideOnly?: boolean;
  /** other paths that belong to this tab */
  match?: string[];
}

/** What Iris must act on: one number for the 收件匣 tab. */
export const inboxCount = (c?: Overview['counts']) =>
  c ? c.changes + (c.reports ?? 0) + c.applications + c.receipts + c.consults : 0;

function useItems(role: Role, unread: number): Item[] {
  const overview = useOverview(role === 'Teacher');
  if (role === 'Student') {
    return [
      { to: '/app', label: '首頁', short: '首頁', icon: 'home', end: true },
      { to: '/app/book', label: '預約課程', short: '預約', icon: 'book' },
      { to: '/app/calendar', label: '行事曆', short: '行事曆', icon: 'calendar' },
      { to: '/app/alerts', label: '通知', short: '通知', icon: 'bell', badge: unread, dot: true, sideOnly: true },
      { to: '/app/profile', label: '個人資料', short: '我的', icon: 'user', sideOnly: true },
    ];
  }
  return [
    { to: '/teacher', label: '首頁', short: '首頁', icon: 'home', end: true },
    { to: '/teacher/calendar', label: '行事曆', short: '行事曆', icon: 'calendar' },
    { to: '/teacher/students', label: '學生', short: '學生', icon: 'users' },
    { to: '/teacher/inbox', label: '收件匣', short: '收件匣', icon: 'inbox', badge: inboxCount(overview.data?.counts), match: ['/teacher/requests', '/teacher/payments', '/teacher/consults'] },
    { to: '/teacher/more', label: '更多', short: '更多', icon: 'more', match: ['/teacher/availability', '/teacher/profile', '/teacher/privacy-requests', '/teacher/reels'] },
  ];
}

/** NavLink, except tabs with `match` are also active on their sub-pages. */
function NavItem({ item, children, className, ...rest }: { item: Item; children: (active: boolean) => ReactNode; className?: string } & Omit<LinkProps, 'to' | 'children' | 'className'>) {
  const { pathname } = useLocation();
  if (!item.match) return <NavLink to={item.to} end={item.end} viewTransition className={className} {...rest}>{({ isActive }) => children(isActive)}</NavLink>;
  const active = [item.to, ...item.match].some((p) => pathname === p || pathname.startsWith(p + '/'));
  return <Link to={item.to} viewTransition aria-current={active ? 'page' : undefined} className={className} {...rest}>{children(active)}</Link>;
}

/* Bottom labels are forest, not muted: axe treats the full-width gold pill as the background of every label, and muted on gold is below 4.5:1. */
/** The content column: phone padding clears the floating bottom bar; from 900 px it sits beside the sidebar. */
const MAIN = cn(
  'mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-4 pt-[calc(24px+env(safe-area-inset-top,0px))] pb-[calc(68px+env(safe-area-inset-bottom)+24px)]',
  'max-nav:has-[.sticky-cta]:pb-[calc(68px+env(safe-area-inset-bottom)+112px)]',
  'nav:m-0 nav:gap-6 nav:px-0 nav:pt-6 nav:pb-12',
);
const SIDE_LINK = cn(
  'relative z-1 flex min-h-11 items-center gap-3 rounded-inner px-3 text-sm font-medium text-forest no-underline',
  'hover:bg-forest/6 aria-[current=page]:bg-transparent aria-[current=page]:font-bold aria-[current=page]:hover:bg-transparent',
);
const BOTTOM_LINK = cn(
  'relative z-1 flex min-h-13 min-w-0 flex-[0_1_60px] flex-col items-center justify-center gap-0.5 rounded-icon text-[12px]/4 font-medium whitespace-nowrap text-forest no-underline',
  'aria-[current=page]:font-bold',
);

const CurrentUserContext = createContext<Me | null>(null);
export function useCurrentUser() {
  const me = useContext(CurrentUserContext);
  if (!me) throw new Error('useCurrentUser must be used inside <Shell>');
  return me;
}

/** Auth guard + navigation: floating bottom bar on phones, sidebar from 900 px. */
export function Shell({ role }: { role: Role }) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <div className={MAIN}><PageSkeleton /></div>;
  if (!me.data) return session.loggingOut ? <Navigate to="/" replace /> : <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (me.data.role !== role) return <Navigate to={me.data.role === 'Teacher' ? '/teacher' : '/app'} replace />;
  if (role === 'Student' && me.data.status === 'Pending') return <Navigate to="/pending" replace />;
  return (
    <CurrentUserContext.Provider value={me.data}>
      <Frame role={role} name={me.data.name} unread={me.data.unreadAlerts}><Outlet /></Frame>
    </CurrentUserContext.Provider>
  );
}

function Frame({ role, name, unread, children }: { role: Role; name: string; unread: number; children: ReactNode }) {
  const qc = useQueryClient();
  const items = useItems(role, unread);
  const [searchOpen, setSearchOpen] = useState(false);
  const logout = useLogout();
  const navigate = useNavigate();
  const warm = (to: string) => () => prefetchRoute(qc, to);
  const signOut = () => { navigate('/'); logout.mutate(); };

  return (
    <div className="min-h-dvh nav:grid nav:grid-cols-[240px_1fr] nav:gap-8 nav:p-6">
      <aside data-shell="side" aria-label="側邊選單"
        className="hidden [corner-shape:squircle] [view-transition-name:side] nav:sticky nav:top-6 nav:flex nav:h-[calc(100dvh-48px)] nav:flex-col nav:gap-6 nav:rounded-card nav:bg-cream nav:p-6 nav:shadow-nav">
        <Link to={role === 'Teacher' ? '/teacher' : '/app'} className="flex flex-col gap-2 text-forest no-underline" aria-label="Iris Vocal Studio">
          <IrisLogo />
          <span className="m-0 text-over font-semibold text-muted">{role === 'Teacher' ? 'Studio' : '我的課程'}</span>
        </Link>
        <button type="button" onClick={() => setSearchOpen(true)} aria-keyshortcuts="Meta+K Control+K"
          className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-inner border-0 bg-wash px-3 text-caption text-muted hover:bg-tint">
          <span className="flex items-center gap-2"><Icon name="search" size={16} />快速搜尋</span>
          <span><Kbd>{SHORTCUT_KEY}</Kbd><Kbd>K</Kbd></span>
        </button>
        <nav aria-label="主選單" className="relative isolate flex flex-col gap-1">
          {items.map((it) => (
            <NavItem key={it.to} item={it} className={SIDE_LINK} onMouseEnter={warm(it.to)} onFocus={warm(it.to)}>
              {(active) => (
                <>
                  <Icon name={it.icon} weight={active ? 'fill' : 'regular'} />
                  {it.label}
                  {!!it.badge && (it.dot
                    ? <><span className="ml-auto size-2 rounded-full bg-forest" aria-hidden="true" /><span className="sr-only">，有未讀</span></>
                    : <span className="ml-auto rounded-inner bg-forest px-2 py-0.5 text-[12px]/4 font-semibold text-cream">{it.badge}</span>)}
                </>
              )}
            </NavItem>
          ))}
          <MovingPill selector='a[aria-current="page"]' elastic radius={16} />
        </nav>
        <div className="mt-auto flex flex-col gap-2">
          <hr className="m-0 h-px border-0 bg-line" />
          <div className="flex items-center gap-2">
            <span className="grid size-11 flex-none place-items-center rounded-full bg-tint text-sm font-semibold text-forest">{initialOf(name)}</span>
            <span className="min-w-0 grow truncate text-base/5 font-semibold">{name}</span>
            <IconButton variant="flat" label="登出" onClick={signOut}><Icon name="logout" /></IconButton>
          </div>
        </div>
      </aside>

      <main className={MAIN} id="main">{children}</main>

      <nav data-shell="bottom" aria-label="主選單"
        className="fixed inset-x-2 bottom-2 isolate z-20 flex justify-around rounded-card bg-cream px-1 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] shadow-nav [corner-shape:squircle] [view-transition-name:bottom] nav:hidden">
        {items.filter((it) => !it.sideOnly).slice(0, 5).map((it) => (
          <NavItem key={it.to} item={it} className={BOTTOM_LINK} onTouchStart={warm(it.to)} onMouseEnter={warm(it.to)}>
            {(active) => (
              <>
                <Icon name={it.icon} size={22} weight={active ? 'fill' : 'regular'} />
                <span data-label>{it.short}</span>
                {!!it.badge && (it.dot
                  ? <span className="absolute top-1.5 right-3.5 size-2 rounded-full bg-forest" aria-hidden="true" />
                  : <span className="absolute top-1 right-[calc(50%-26px)] h-[18px] min-w-[18px] rounded-full bg-forest px-[5px] text-center text-[11px]/[18px] font-semibold text-cream tabular-nums ring-2 ring-cream" aria-hidden="true">{it.badge > 99 ? '99+' : it.badge}</span>)}
                {!!it.badge && <span className="sr-only">，{it.badge} 則待處理</span>}
              </>
            )}
          </NavItem>
        ))}
        {role === 'Student' && <StudentMore onLogout={signOut} />}
        <MovingPill selector='a[aria-current="page"], [data-more][data-active]' elastic radius={16} />
      </nav>
      <CommandMenu role={role} open={searchOpen} setOpen={setSearchOpen} />
    </div>
  );
}

const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="ml-0.5 rounded-[4px] border border-line bg-paper px-1.5 py-[3px] font-sans text-[11px]/none font-medium text-forest">{children}</kbd>
);

/** Phone tab 更多: 個人資料 · 設定 · 登出 in a small pop-up menu (Radix DropdownMenu: arrows, Escape back to the button). */
function StudentMore({ onLogout }: { onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname, location.hash]);
  const onProfile = location.pathname.startsWith('/app/profile');
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button type="button" data-more data-active={onProfile ? '' : undefined}
          className={cn(
            'relative z-1 flex min-h-13 min-w-0 flex-[0_1_60px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-icon border-0 bg-transparent text-[12px]/4 font-medium whitespace-nowrap text-forest',
            'data-active:font-bold data-active:text-forest data-[state=open]:bg-tint data-[state=open]:text-forest',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest',
          )}>
          <Icon name="more" size={22} weight={open || onProfile ? 'bold' : 'regular'} />
          <span data-label>更多</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" aria-label="更多">
        <DropdownMenuItem asChild><Link to="/app/profile" viewTransition><Icon name="user" size={18} />個人資料</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link to="/app/profile#settings" viewTransition><Icon name="gear" size={18} />設定</Link></DropdownMenuItem>
        <DropdownMenuItem onSelect={onLogout} className="mt-0.5 rounded-t-none border-t border-line text-forest">
          <Icon name="logout" size={18} />登出
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
