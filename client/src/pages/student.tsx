import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError, newIdempotencyKey } from '../lib/api';
import {
  addDays, compareSlot, dayNum, endTime, fmtDate, fmtDayLine, fmtDuration, fmtFixedSlot, fmtMoney, fmtRelative, fmtSlot, fmtSlotSpaced, fmtWeekdayTime,
  initialOf, LESSON_TYPE_LABEL, monthGrid, studioToday,
} from '../lib/date';
import { CONSENT_TEXT, CONSENT_VERSION } from '../lib/legal';
import { monthRange } from '../lib/prefetch';
import { canReport, reportFee } from '../lib/report';
import {
  useAlerts, useAnswerProposal, useAskMove, useBook, useCancelLesson, useDays, useLessonReport, useLessons, useLogout, useMarkAllRead,
  useMyConsents, useMyFees, useMyPayments, useSaveConsents, useStudio, useUpdateProfile, useUploadReceipt, useWithdrawMove,
} from '../lib/queries';
import type { ConsentKind, Lesson, Me } from '../lib/types';
import { EmailSettings } from '../components/EmailSettings';
import { FixedSchedule } from './student-fixed';
import { MovingPill, SaveButton } from '../components/motion';
import { Icon, type IconName } from '../components/Icon';
import { RouteSheet, useSheetClose } from '../components/Sheet';
import { useCurrentUser } from '../components/Shell';
import { SlotPicker } from '../components/SlotPicker';
import { TeacherStatusCard } from '../components/TeacherStatus';
import { useToast } from '../components/Toast';
import { DateBox, Empty, ErrorCard, ListSkeleton, PageHead, PageSkeleton, Quota, Tag } from '../components/ui';

/* ---------- shared ---------- */

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: 'numeric', hour12: false }).format(new Date()));
  return h < 11 ? '早安' : h < 18 ? '午安' : '晚安';
};
/** 王小明 → 小明 (given name), short names stay whole */
const givenName = (name: string) => (name.length >= 3 ? name.slice(1) : name);

function useMyLessons() {
  const [from, to] = monthRange();
  return useLessons('student', from, to);
}

function LessonTag({ l }: { l: Lesson }) {
  if (l.report?.status === 'Approved') return <Tag tone="bad">已取消（回報）</Tag>;
  if (l.report?.status === 'Open') return <Tag tone="warn">待審核</Tag>;
  if (l.status === 'Attended') return <Tag tone="grey">已上課</Tag>;
  if (l.status === 'Cancelled') return <Tag tone="bad">已取消</Tag>;
  if (l.change) return <Tag tone="warn">{l.change.by === 'teacher' ? '等你回覆' : '等待老師回覆'}</Tag>;
  return <Tag tone="ok">已確認</Tag>;
}

const startsAt = (l: Lesson) => new Date(`${l.date}T${l.time}:00+08:00`).getTime();
/** 改時間 is only allowed ≥ moveHours (12) before the lesson. */
function useCanMove(l: Lesson | undefined) {
  const hours = useStudio().data?.moveHours ?? 12;
  return { canMove: !!l && startsAt(l) - Date.now() >= hours * 3_600_000, hours };
}

/** ••• menu on a row in 其他預約: 改時間 (or why not) · 取消預約 */
function LessonMenu({ l }: { l: Lesson }) {
  const [open, setOpen] = useState(false);
  const { canMove, hours } = useCanMove(l);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);
  const id = `lm-${l.id}`;
  return (
    <div className="sh-menu" ref={ref}>
      <button className="icon-btn flat hit" aria-label={`${fmtSlot(l.date, l.time)} 的更多動作`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Icon name="more" />
      </button>
      {open && (
        <div className="sh-pop" id={id}>
          {!l.change && (canMove
            ? <Link to={`/app/lessons/${l.id}/move`} viewTransition onClick={() => setOpen(false)}>改時間</Link>
            : <span className="sh-pop-off" aria-disabled="true">改時間<small>上課前 {hours} 小時內不能改</small></span>)}
          <Link to={`lessons/${l.id}/cancel`} className="danger" onClick={() => setOpen(false)}>取消預約</Link>
        </div>
      )}
    </div>
  );
}

/** Iris proposed a new time: the only card on home that waits for the student. Nothing moves without 可以. */
/** Scrolls to and focuses #id when the URL hash names it (the element may mount after data loads). */
function useHashFocus(id: string) {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash !== `#${id}`) return;
    let tries = 0;
    let timer = 0;
    const go = () => {
      const el = document.getElementById(id);
      if (!el) { if (++tries < 20) timer = window.setTimeout(go, 100); return; }
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    };
    timer = window.setTimeout(go, 250);
    return () => window.clearTimeout(timer);
  }, [hash, id]);
}

function ProposalCard({ l, teacher }: { l: Lesson; teacher: string }) {
  const answer = useAnswerProposal();
  const toast = useToast();
  const c = l.change!;
  const reply = (accept: boolean) => answer.mutateAsync({ id: c.id, accept })
    .then(() => toast({ text: accept ? `已改到 ${fmtSlot(c.toDate, c.toTime)}` : '已回覆老師：保留原時間。' }))
    .catch((e: Error) => toast({ text: e.message, kind: 'error' }));
  return (
    <section className="pp" aria-labelledby={`prop-${l.id}`}>
      <div className="pp-head">
        <p className="pp-kind">改時間申請</p>
        <p className="pp-status">等待你回覆</p>
      </div>
      <h3 className="pp-title" id={`prop-${l.id}`}>{teacher} 想調整上課時間</h3>
      <ol className="pp-steps">
        <li className="pp-step is-from">
          <span className="pp-n" aria-hidden="true">1</span>
          <div><p className="pp-l">目前的上課時間</p><p className="pp-d">{fmtSlot(l.date, l.time)}</p></div>
        </li>
        <li className="pp-arrow" aria-hidden="true">↓</li>
        <li className="pp-step is-to">
          <span className="pp-n" aria-hidden="true">2</span>
          <div><p className="pp-l">建議的新時間</p><p className="pp-d">{fmtSlot(c.toDate, c.toTime)}</p></div>
        </li>
      </ol>
      {c.reason && <p className="pp-msg">{teacher}：「{c.reason}」</p>}
      <p className="pp-note">你同意後，課程時間才會更新。</p>
      <div className="pp-actions">
        <button className="btn secondary" disabled={answer.isPending} onClick={() => reply(false)}>保留原時間</button>
        <button className="btn primary" disabled={answer.isPending} onClick={() => reply(true)}>{answer.isPending ? '處理中…' : '接受新時間'}</button>
      </div>
    </section>
  );
}

type MenuItem = { to: string; label: string; icon: IconName; main?: boolean; hint?: string; badge?: string; tone?: 'gold' | 'count'; ext?: boolean };

/** 選單: the student's shortcuts, 4 per row on a phone and one row on desktop. */
function StudentMenu({ me, moveTo, lineId }: { me: Me; moveTo: string | null; lineId: string | null }) {
  const items: MenuItem[] = [
    { to: '/app/book', label: '預約課程', icon: 'book', main: true },
    { to: moveTo ?? '/app/calendar', label: '改時間', icon: 'reschedule', hint: moveTo ? '下一堂課改時間' : '在行事曆選一堂課改時間' },
    { to: '/app/calendar', label: '行事曆', icon: 'calendar' },
    { to: '/app/quota', label: '我的堂數', icon: 'receipt', ...(me.credits <= 1 ? { badge: me.credits === 0 ? '用完' : '剩 1', tone: 'gold' as const } : {}) },
    { to: '/app/quota#pay', label: '上傳收據', icon: 'upload' },
    { to: '/app/alerts', label: '通知', icon: 'bell', ...(me.unreadAlerts > 0 ? { badge: String(Math.min(me.unreadAlerts, 99)), tone: 'count' as const } : {}) },
    { to: '/app/profile', label: '個人資料', icon: 'user' },
    lineId
      ? { to: `https://line.me/ti/p/~${encodeURIComponent(lineId)}`, label: '聯絡 Iris', icon: 'msg', ext: true }
      : { to: '/app/profile#settings', label: '隱私設定', icon: 'lock' },
  ];
  return (
    <nav className="sm" aria-labelledby="sm-t">
      <h2 className="sm-t" id="sm-t">選單</h2>
      <ul className="sm-grid">
        {items.map((it) => {
          const body = (
            <>
              <span className="sm-ic" aria-hidden="true"><Icon name={it.icon} size={26} weight={it.main ? 'fill' : 'duotone'} /></span>
              <span className="sm-l">{it.label}</span>
              {it.badge && <span className={`sm-badge ${it.tone}`}>{it.badge}{it.tone === 'count' && <span className="sr-only"> 則未讀</span>}</span>}
            </>
          );
          return (
            <li key={it.label}>
              {it.ext
                ? <a href={it.to} target="_blank" rel="noreferrer" className="sm-tile" aria-label={`${it.label}（另開新視窗）`}>{body}</a>
                : <Link to={it.to} className={`sm-tile${it.main ? ' is-main' : ''}`} title={it.hint} viewTransition>{body}</Link>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 待你處理: what the student has to act on: Iris's 改時間 proposals, buying the next package, unpaid 取消費. */
function TodoSection({ me, proposals, teacher }: { me: Me; proposals: Lesson[]; teacher: string }) {
  const payments = useMyPayments();
  const unpaid = (useMyFees().data ?? []).filter((f) => f.status === 'Unpaid');
  const feeTotal = unpaid.reduce((s, f) => s + f.amount, 0);
  const reviewing = (payments.data ?? []).some((p) => p.status === 'Pending');
  const buy = me.credits <= 1 && !reviewing && !!payments.data;
  const count = proposals.length + (buy ? 1 : 0) + (unpaid.length ? 1 : 0);
  const waiting = reviewing && me.credits <= 1;
  return (
    <section className="sh-todo" aria-labelledby="todo-t">
      <h2 className="sh-todo-t" id="todo-t">待你處理{count > 0 && <span className="sh-todo-n">{count}</span>}</h2>
      {proposals.map((l) => <ProposalCard key={l.id} l={l} teacher={teacher} />)}
      {buy && (
        <div className="sh-todo-card buy">
          <span className="sh-todo-ic" aria-hidden="true"><Icon name="receipt" size={22} /></span>
          <div>
            <p className="sh-todo-h">{me.credits === 0 ? '堂數已經用完了' : '只剩最後 1 堂'}</p>
            <p className="sh-todo-p">{me.credits === 0 ? '購買下一期方案，就能繼續預約上課。' : '先續購下一期，之後預約不用等。'}</p>
          </div>
          <Link to="/app/quota#pay" className="btn primary sh-todo-btn" viewTransition>購買下一期</Link>
        </div>
      )}
      {waiting && (
        <div className="sh-todo-card" role="status">
          <span className="sh-todo-ic" aria-hidden="true"><Icon name="clock" size={22} /></span>
          <div>
            <p className="sh-todo-h">收據審核中</p>
            <p className="sh-todo-p">{teacher} 確認後，堂數會自動加上，不用再上傳。</p>
          </div>
        </div>
      )}
      {unpaid.length > 0 && (
        <div className="sh-todo-card fee">
          <span className="sh-todo-ic" aria-hidden="true"><Icon name="warning" size={22} /></span>
          <div>
            <p className="sh-todo-h">有 {unpaid.length} 筆取消費用待付</p>
            <p className="sh-todo-p">共 {fmtMoney(feeTotal)}，可以和下一期一起付。</p>
          </div>
          <Link to="/app/quota#pay" className="btn secondary sh-todo-btn" viewTransition>查看</Link>
        </div>
      )}
      {count === 0 && !waiting && <p className="sh-todo-empty"><Icon name="check" size={18} weight="bold" />目前沒有需要你處理的事</p>}
    </section>
  );
}

/* ---------- 首頁 ---------- */

export function StudentHome() {
  const me = useCurrentUser();
  const lessons = useMyLessons();
  const today = studioToday();
  const upcoming = useMemo(() => (lessons.data ?? []).filter((l) => l.status === 'Booked' && l.date >= today).sort(compareSlot), [lessons.data, today]);
  const next = upcoming[0];
  const others = upcoming.slice(1);
  const proposals = upcoming.filter((l) => l.change?.by === 'teacher');
  const studio = useStudio();
  const { canMove } = useCanMove(next);
  const teacher = studio.data?.teacher;
  const teacherName = (teacher?.name ?? 'Iris').split(' ')[0];

  return (
    <>
      <PageHead title={`${greeting()}，${givenName(me.name)}`} under={fmtDayLine(today)}
        right={(
          <Link to="/app/alerts" className="icon-btn mobile-only sh-bell" aria-label={`通知${me.unreadAlerts ? '，有未讀' : ''}`} viewTransition>
            <Icon name="bell" />{me.unreadAlerts > 0 && <span className="sh-dot" aria-hidden="true" />}
          </Link>
        )} />
      {me.praise && (
        <figure className="sh-praise" aria-label={`${teacherName} 老師給你的鼓勵`}>
          <blockquote>{me.praise}</blockquote>
          <figcaption>{teacherName} 老師{me.praiseAt ? ` · ${fmtRelative(me.praiseAt)}` : ''}</figcaption>
        </figure>
      )}
      <StudentMenu me={me} moveTo={next && !next.change && canMove ? `/app/lessons/${next.id}/move` : null} lineId={teacher?.lineId ?? null} />
      {lessons.isPending ? <PageSkeleton blocks={[160, 200]} /> : lessons.isError ? <ErrorCard error={lessons.error} retry={lessons.refetch} /> : (
        <div className="sh">
          <TodoSection me={me} proposals={proposals} teacher={teacherName} />
          {teacher && (teacher.status !== 'normal' || teacher.statusMessage) && <TeacherStatusCard t={teacher} />}
          <section className="sh-card sh-next" aria-labelledby="next-t">
            <div className="sh-next-head">
              <p className="overline" id="next-t">下一堂課</p>
              {next && !next.change && <span className="sh-chip ok">已確認</span>}
            </div>
            {next ? (
              <>
                <div className="sh-when">
                  <DateBox date={next.date} />
                  <div className="sh-when-text">
                    <p className="sh-time">{fmtWeekdayTime(next.date, next.time)}</p>
                    <p className="sh-meta">{fmtDuration(next.minutes)} · {LESSON_TYPE_LABEL[next.type]}</p>
                    <p className="sh-tip">記得上課前暖暖聲，多喝溫水</p>
                  </div>
                </div>
                {next.change && (
                  <p className="sh-status wait">
                    {next.change.by === 'teacher'
                      ? `老師提議改到 ${fmtSlot(next.change.toDate, next.change.toTime)} · 請在上方回覆`
                      : `申請改到 ${fmtSlot(next.change.toDate, next.change.toTime)} · 等待老師回覆`}
                  </p>
                )}
                <div className="sh-actions">
                  {!next.change && canMove && <Link to={`/app/lessons/${next.id}/move`} className="btn secondary sh-move" viewTransition><Icon name="reschedule" size={18} />改時間</Link>}
                  <Link to={`lessons/${next.id}/cancel`} className="sh-cancel" aria-label={`取消預約：${fmtSlot(next.date, next.time)}`}>取消預約</Link>
                </div>
              </>
            ) : <Empty text="還沒有預約的課。" action={<Link to="/app/book" className="btn primary" viewTransition>預約課程</Link>} />}
          </section>
          <QuotaCard me={me} withBook />
          {others.length > 0 && (
            <section className="sh-card" aria-labelledby="others-t">
              <p className="sh-sec-t" id="others-t">其他預約 · {others.length}</p>
              <ul className="sh-list">
                {others.map((l) => (
                  <li key={l.id}>
                    <div className="sh-li-text">
                      <p className="sh-li-time">{fmtSlotSpaced(l.date, l.time)}</p>
                      {l.change ? (
                        <>
                          <p className="sh-li-sub">{l.change.by === 'teacher' ? '老師建議改到' : '申請改到'} {fmtSlotSpaced(l.change.toDate, l.change.toTime)}</p>
                          <span className="sh-chip wait">{l.change.by === 'teacher' ? '等你回覆' : '等待老師回覆'}</span>
                        </>
                      ) : <p className="sh-li-sub">{fmtDuration(l.minutes)} · {LESSON_TYPE_LABEL[l.type]}</p>}
                    </div>
                    <LessonMenu l={l} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      <Outlet />
    </>
  );
}

/** 我的額度: remaining credits + one box per lesson of the current package. */
function QuotaCard({ me, withBook }: { me: Me; withBook?: boolean }) {
  const late = me.cancelled ?? 0;
  const reported = me.reported ?? 0;
  const size = Math.max(me.packageSize, me.attended + me.booked + me.credits);
  const used = Math.max(0, Math.min(me.attended, size - me.booked - me.credits));
  const lateShown = Math.min(late, used);
  const chips = [
    { k: 'a', label: '已上課', n: used - lateShown },
    ...(lateShown > 0 ? [{ k: 'x', label: '逾時取消', n: lateShown }] : []),
    { k: 'b', label: '已預約', n: me.booked },
    { k: 'f', label: '可預約', n: me.credits },
    { k: 'r', label: '已取消', n: reported },
  ];
  return (
    <section className="card quota-card qc2" aria-labelledby="quota-t">
      <div className="qc2-main">
        <div className="qc2-left">
          <p className="qc2-title" id="quota-t">我的額度</p>
          <p className="qc-remaining"><span>剩餘</span><b>{me.credits}</b><span>堂</span></p>
          {me.fixedSlot && (
            <Link to="/app/book?mode=fixed" className="qc2-fixed" viewTransition><Icon name="repeat" size={15} />{fmtFixedSlot(me.fixedSlot)} · 自動排課</Link>
          )}
          <ul className="qc2-chips" aria-label="堂數狀態">
            {chips.map((c) => <li key={c.k} className={`qc2-chip ${c.k}${c.n === 0 ? ' zero' : ''}`}>{c.k === 'x' && <Icon name="x" size={14} weight="bold" />}{c.label}<b>{c.n}</b></li>)}
          </ul>
        </div>
        <div className="qc2-boxes">
          <Quota attended={used - lateShown} cancelled={lateShown} reported={reported} booked={me.booked} free={me.credits} plain />
        </div>
      </div>
      {withBook && (
        <div className="qc2-foot">
          {me.credits > 0 ? (
            <Link to="/app/book" className="btn primary qc-book" viewTransition><Icon name="book" size={20} />預約課程</Link>
          ) : (
            <div className="stack g2 qc-book-wrap">
              <button className="btn primary qc-book" disabled>預約課程</button>
              <p className="caption">
                {me.trialAvailable
                  ? <>先購買單堂課，就可以預約。<Link to="/app/quota">購買單堂課</Link></>
                  : <>堂數已用完。<Link to="/app/quota">上傳匯款證明購買新方案</Link></>}
              </p>
            </div>
          )}
          <Link to="/app/quota" className="qc-history" viewTransition>歷程記錄</Link>
        </div>
      )}
    </section>
  );
}

/** /app/lessons/:id/cancel — says whether the credit comes back BEFORE the student confirms. */
export function CancelSheet() {
  const { id } = useParams();
  const lessons = useMyLessons();
  const studio = useStudio();
  const { cancel, undo } = useCancelLesson();
  const toast = useToast();
  const navigate = useNavigate();
  const close = useSheetClose("/app");
  const l = lessons.data?.find((x) => x.id === id);
  if (!l) return null;
  const refund = startsAt(l) - Date.now() >= (studio.data?.cancelHours ?? 24) * 3_600_000;
  return (
    <RouteSheet title="取消這堂課？" parent="/app" dismissible={!cancel.isPending}>
      <div className="inner stack g1">
        <p className="t">{fmtSlot(l.date, l.time)}</p>
        <p className="caption">{fmtDuration(l.minutes)} · {LESSON_TYPE_LABEL[l.type]} · {l.room}</p>
      </div>
      <div className={`notice${refund ? '' : ' quiet'}`}>
        <Icon name={refund ? 'check' : 'info'} />
        <span>{refund ? <><b>堂數會退回。</b>距離上課超過 24 小時。</> : <><b>堂數不會退回。</b>距離上課不到 24 小時。</>}</span>
      </div>
      {cancel.isError && <div className="notice error" role="alert"><Icon name="info" /><span>{cancel.error.message}</span></div>}
      <button className="btn danger block" disabled={cancel.isPending} onClick={() => cancel.mutate(l.id, {
        onSuccess: (r) => {
          navigate('/app', { replace: true });
          toast({ text: `已取消 ${fmtDate(l.date)}${r.refunded ? '，堂數已退回 1 堂' : ''}`, undo: async () => { await undo(l.id); } });
        },
      })}>
        {cancel.isPending ? '取消中…' : `取消 ${fmtDate(l.date)} 的課`}
      </button>
      <button className="btn secondary block" disabled={cancel.isPending} onClick={() => close()}>保留這堂課</button>
    </RouteSheet>
  );
}

/* ---------- 預約 ---------- */

export function Book() {
  const me = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [onlyFree, setOnlyFree] = useState(false);
  const firstOpen = useDays(addDays(studioToday(), -1)).data?.find((d) => d.state === 'open')?.date ?? null;
  const date = params.get('date') ?? firstOpen;
  const time = params.get('time');
  // keep ?mode when the student picks a date
  const setDate = (d: string) => setParams((prev) => {
    const p = new URLSearchParams({ date: d });
    const mode = prev.get('mode');
    if (mode) p.set('mode', mode);
    return p;
  }, { replace: true });
  const setTime = useCallback((t: string | null) => setParams((prev) => {
    const p = new URLSearchParams(prev);
    if (t) p.set('time', t); else p.delete('time');
    if (!p.get('date') && date) p.set('date', date);
    return p;
  }, { replace: true }), [setParams, date]);
  const ready = !!date && !!time && me.credits > 0;
  const minutes = useStudio().data?.lessonMinutes ?? 60;
  const mode = params.get('mode') ?? (me.fixedSlot ? 'fixed' : 'free');
  const setMode = (m: 'free' | 'fixed') => setParams({ mode: m }, { replace: true });

  return (
    <>
      <PageHead title="預約課程" over={`剩餘 ${me.credits} 堂`} back />
      {me.credits <= 0 && (
        <div className="sh-todo-card buy bk-empty" role="alert">
          <span className="sh-todo-ic" aria-hidden="true"><Icon name="receipt" size={22} /></span>
          <div>
            <p className="sh-todo-h">堂數已經用完了</p>
            <p className="sh-todo-p">購買新方案，老師確認收據後就可以預約。</p>
          </div>
          <Link to="/app/quota#pay" className="btn primary sh-todo-btn" viewTransition>購買新方案</Link>
        </div>
      )}
      <div className="bk-mode" role="tablist" aria-label="預約方式">
        <button role="tab" aria-selected={mode === 'free'} aria-controls="bk-panel" onClick={() => setMode('free')}>
          <Icon name="calendar" size={18} /><span><b>自由預約</b></span>
        </button>
        <button role="tab" aria-selected={mode === 'fixed'} aria-controls="bk-panel" onClick={() => setMode('fixed')}>
          <Icon name="repeat" size={18} /><span><b>固定時間</b><small>{me.fixedSlot ? fmtFixedSlot(me.fixedSlot) : '每週同一時間，自動排課'}</small></span>
        </button>
      </div>
      <div id="bk-panel" role="tabpanel">
      {mode === 'fixed' ? <FixedSchedule me={me} /> : (
      <div className="split bk-split">
        <section className="card">
          <SlotPicker date={date} time={time} onDate={setDate} onTime={setTime} onlyFree={onlyFree} setOnlyFree={setOnlyFree} />
        </section>
        <div className="stack g4">
          {/* nothing picked yet: the button below already says 請選擇時段 */}
          {date && time && (
            <section className="card bk-sum is-ready" aria-live="polite">
              <p className="overline">預約明細</p>
              <p className="bk-when">{fmtSlot(date, time)}</p>
              <p className="bk-meta">{fmtDuration(minutes)} · {LESSON_TYPE_LABEL.private}</p>
              {me.credits > 0 && <p className="bk-left">預約後剩餘 <b>{me.credits - 1}</b> 堂</p>}
            </section>
          )}
          <div className="notice quiet bk-warn"><Icon name="warning" /><span>上課前 24 小時以上取消，使用的堂數將退回。</span></div>
          <div className="sticky-cta">
            {me.credits <= 0
              ? <Link to="/app/quota#pay" className="btn primary block" viewTransition><Icon name="receipt" size={18} />購買新方案</Link>
              : (
                <button className="btn primary block" disabled={!ready} onClick={() => navigate(`confirm?date=${date}&time=${time}`)}>
                  <Icon name="book" size={18} />{ready ? '確認預約' : '請選擇時段'}
                </button>
              )}
          </div>
        </div>
      </div>
      )}
      </div>
      <Outlet />
    </>
  );
}

/** /app/book/confirm — booking waits for the server (the slot can be taken by someone else). */
export function BookConfirm() {
  const [params] = useSearchParams();
  const [{ date, time }] = useState(() => ({ date: params.get('date') ?? '', time: params.get('time') ?? '' }));
  const me = useCurrentUser();
  const minutes = useStudio().data?.lessonMinutes ?? 60;
  const [key] = useState(newIdempotencyKey);
  const book = useBook();
  const navigate = useNavigate();
  const close = useSheetClose("/app/book");
  const toast = useToast();

  if (book.isSuccess) {
    const { lesson, creditsLeft } = book.data;
    return (
      <RouteSheet title="預約成功" parent="/app/book" onClose={() => navigate('/app', { replace: true })}>
        <div className="stack g3" style={{ alignItems: 'center', textAlign: 'center' }}>
          <span className="ico" style={{ width: 56, height: 56, background: 'var(--sage-700)', color: 'var(--surface)' }}><Icon name="check" size={28} /></span>
          <div className="stack g1">
            <p className="t" style={{ fontSize: 17, lineHeight: '24px' }}>{fmtSlot(lesson.date, lesson.time)}</p>
            <p style={{ margin: 0 }}>{fmtDuration(lesson.minutes)} · {LESSON_TYPE_LABEL[lesson.type]}</p>
            <p className="caption" style={{ marginTop: 4 }}>剩餘 {creditsLeft} 堂</p>
          </div>
        </div>
        <button className="btn primary block" onClick={() => { navigate('/app', { replace: true }); toast({ text: '已預約，課程已加到行事曆' }); }}>回到首頁</button>
      </RouteSheet>
    );
  }
  const taken = book.error instanceof ApiError && book.error.code === 'slot_taken';
  return (
    <RouteSheet title="確認預約" parent="/app/book" dismissible={!book.isPending}>
      <dl className="dl" style={{ fontSize: 'var(--fs-body)', lineHeight: '24px' }}>
        <dt>日期時間</dt><dd>{fmtSlot(date, time)}</dd>
        <dt>課程</dt><dd>{fmtDuration(minutes)} · {LESSON_TYPE_LABEL.private}</dd>
        <dt>使用課堂</dt><dd>1 堂</dd>
        <dt>預約後剩餘</dt><dd>{Math.max(me.credits - 1, 0)} 堂</dd>
      </dl>
      {book.isError && <div className="notice error" role="alert"><Icon name="info" /><span>{book.error.message}</span></div>}
      {!taken && (
        <button className="btn primary block" disabled={book.isPending} onClick={() => book.mutate({ date, time, key })}>
          {book.isPending ? '預約中…' : book.isError ? '再試一次' : '確認預約'}
        </button>
      )}
      <button className="btn secondary block" disabled={book.isPending} onClick={() => (taken ? navigate(`/app/book?date=${date}`, { replace: true }) : close())}>
        {taken ? '選擇其他時段' : '再想想'}
      </button>
    </RouteSheet>
  );
}

/* ---------- 改時間 ---------- */

export function Move() {
  const { id } = useParams();
  const lessons = useMyLessons();
  const ask = useAskMove();
  const navigate = useNavigate();
  const toast = useToast();
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [onlyFree, setOnlyFree] = useState(false);
  const [reason, setReason] = useState('');
  const l = lessons.data?.find((x) => x.id === id);
  const { canMove, hours } = useCanMove(l);

  if (lessons.isPending) return <PageSkeleton />;
  if (!l) return <ErrorCard error={new Error('找不到這堂課。')} />;
  if (!canMove) {
    return (
      <>
        <PageHead title="申請改時間" back />
        <div className="notice" role="alert">
          <Icon name="info" />
          <span>上課前 {hours} 小時內不能改時間。如果無法上課，請<Link to={`/app/lessons/${l.id}/cancel`}>取消預約</Link>。</span>
        </div>
      </>
    );
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!date || !time) return;
    ask.mutate({ lessonId: l.id, date, time, reason }, {
      onSuccess: () => { navigate('/app', { replace: true, viewTransition: true }); toast({ text: '已送出申請，等待老師回覆' }); },
    });
  };
  return (
    <>
      <PageHead title="申請改時間" back />
      <div className="inner">
        <p className="overline" style={{ marginBottom: 8 }}>目前時段</p>
        <div className="row">
          <div className="grow stack g1"><p className="t">{fmtSlot(l.date, l.time)}</p><p className="caption">{l.room}</p></div>
          <Tag tone="ok">已確認</Tag>
        </div>
      </div>
      <form className="stack g4" onSubmit={submit}>
        <section className="card">
          <SlotPicker date={date} time={time} onDate={(d) => { setDate(d); setTime(null); }} onTime={setTime}
            onlyFree={onlyFree} setOnlyFree={setOnlyFree} exclude={{ date: l.date, time: l.time }} />
          <div className="field">
            <label htmlFor="why">原因（老師會看到）</label>
            <textarea id="why" placeholder="例如：那天要加班，想改到週末" className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          </div>
        </section>
        <div className="notice"><Icon name="info" /><span>老師確認前，原本的時段會幫你保留。改時間不會扣堂數。</span></div>
        {ask.isError && <div className="notice error" role="alert"><Icon name="info" /><span>{ask.error.message}</span></div>}
        <button className="btn primary block" disabled={!date || !time || ask.isPending}>
          {ask.isPending ? '送出中…' : date && time ? `申請改到 ${fmtSlot(date, time)}` : '請選擇新時段'}
        </button>
      </form>
    </>
  );
}

/* ---------- 行事曆 (+ 回報) ---------- */

/** Cancelled lessons disappear from the calendar, except ones cancelled by an approved 回報 (they explain the +1 堂). */
const shownOnCalendar = (l: Lesson) => l.status !== 'Cancelled' || l.cancelledByReport;

function reportLine(l: Lesson): string | null {
  const r = l.report;
  if (!r) return null;
  if (r.status === 'Open') return '已回報，等老師確認';
  if (r.status === 'Approved') return reportFee(l) ? `已退回 1 堂 · 取消費 ${fmtMoney(reportFee(l))} 加在下次繳費` : '已退回 1 堂 · 這次不收取消費';
  return `老師無法取消：${r.declineReason ?? ''}`;
}

type ListFilter = 'past' | 'today' | 'up';

export function StudentCalendar() {
  const lessons = useMyLessons();
  const reportDays = useStudio().data?.reportDays ?? 7;
  const withdrawMove = useWithdrawMove();
  const { withdraw } = useLessonReport();
  const [reporting, setReporting] = useState<Lesson | null>(null);
  const toast = useToast();
  const today = studioToday();
  const [view, setView] = useState<'month' | 'list'>('month');
  const [filter, setFilter] = useState<ListFilter>('up');
  const [[year, month], setMonth] = useState<[number, number]>(() => [Number(today.slice(0, 4)), Number(today.slice(5, 7))]);
  const [picked, setPicked] = useState(today);

  const byDate = useMemo(() => {
    const m = new Map<string, Lesson[]>();
    (lessons.data ?? []).filter(shownOnCalendar).forEach((l) => m.set(l.date, [...(m.get(l.date) ?? []), l]));
    return m;
  }, [lessons.data]);
  const grid = monthGrid(year, month);
  const shiftMonth = (d: number) => setMonth(([y, m]) => { const n = m + d; return n < 1 ? [y - 1, 12] : n > 12 ? [y + 1, 1] : [y, n]; });
  const listed = (lessons.data ?? []).filter((l) => shownOnCalendar(l) && (filter === 'past' ? l.date < today : filter === 'today' ? l.date === today : l.date > today));
  if (filter === 'past') listed.reverse();

  const row = (l: Lesson) => (
    <div className="li" key={l.id}>
      <DateBox date={l.date} />
      <div className="grow stack g1">
        <p className="t">{l.time} – {endTime(l.time, l.minutes)}</p>
        <p className="caption">{l.change ? `${l.change.by === 'teacher' ? '老師提議改到' : '申請改到'} ${fmtSlot(l.change.toDate, l.change.toTime)}` : reportLine(l) ?? l.room}</p>
      </div>
      <LessonTag l={l} />
      {l.change?.by === 'student' && (
        <button className="btn sm secondary" disabled={withdrawMove.isPending}
          onClick={() => withdrawMove.mutate(l.change!.id, { onSuccess: () => toast({ text: '已撤回改時間申請' }) })}>撤回</button>
      )}
      {canReport(l, reportDays) && <button className="btn sm secondary" aria-label={`回報 ${fmtSlot(l.date, l.time)} 的課`} onClick={() => setReporting(l)}>回報</button>}
      {l.report?.status === 'Open' && (
        <button className="btn sm secondary" disabled={withdraw.isPending} onClick={() => withdraw.mutate(l.report!.id, {
          onSuccess: () => toast({ text: '已撤回回報' }),
          onError: (e) => toast({ text: e.message, kind: 'error' }),
        })}>撤回</button>
      )}
    </div>
  );

  return (
    <>
      <PageHead title="行事曆" />
      <div className="seg" role="tablist" aria-label="檢視方式">
        <button role="tab" aria-selected={view === 'month'} onClick={() => setView('month')}>月</button>
        <button role="tab" aria-selected={view === 'list'} onClick={() => setView('list')}>列表</button>
        <MovingPill selector='[aria-selected="true"]' inset={4} />
      </div>
      {lessons.isPending ? <PageSkeleton blocks={[320]} /> : view === 'month' ? (
        <div className="split">
          <section className="card" style={{ padding: 16 }}>
            <div className="row between">
              <button className="icon-btn flat" aria-label="上個月" onClick={() => shiftMonth(-1)}><Icon name="back" /></button>
              <p className="t">{year} 年 {month} 月</p>
              <button className="icon-btn flat" aria-label="下個月" onClick={() => shiftMonth(1)}><Icon name="chev" /></button>
            </div>
            <div className="cal">
              {['一', '二', '三', '四', '五', '六', '日'].map((d) => <span className="wd" key={d}>{d}</span>)}
              {grid.map((d) => {
                const ls = byDate.get(d) ?? [];
                const mark = ls.some((l) => l.change) ? 'warn' : ls.length ? (d < today ? 'past' : 'up') : '';
                return (
                  <button key={d} className={`${d.slice(5, 7) !== String(month).padStart(2, '0') ? 'out' : ''}${d === today ? ' today' : ''}`}
                    aria-pressed={picked === d} aria-label={`${fmtDate(d)}${ls.length ? `，${ls.length} 堂課` : ''}`} onClick={() => setPicked(d)}>
                    <span>{dayNum(d)}</span><i className={mark} />
                  </button>
                );
              })}
            </div>
            <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
              <Tag tone="accent">即將上課</Tag><Tag tone="grey">已上課</Tag><Tag tone="warn">改時間中</Tag>
            </div>
          </section>
          <section className="card">
            <p className="overline">{fmtDate(picked)}</p>
            {(byDate.get(picked) ?? []).length
              ? <div className="list">{byDate.get(picked)!.map(row)}</div>
              : <Empty text="這天沒有課。" action={picked >= today ? <Link className="btn secondary sm" to={`/app/book?date=${picked}`}>預約這天</Link> : undefined} />}
          </section>
        </div>
      ) : (
        <>
          <div className="fchips" role="group" aria-label="篩選">
            {(['past', 'today', 'up'] as const).map((f) => (
              <button key={f} className="fchip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{{ past: '過去', today: '今天', up: '即將' }[f]}</button>
            ))}
          </div>
          <section className="card tight">
            {listed.length ? <div className="list">{listed.map(row)}</div> : <p className="caption" style={{ padding: '16px 0' }}>沒有課程。</p>}
          </section>
          {filter === 'past' && <p className="caption" style={{ padding: '0 4px' }}>沒有上到的課，可以在上課後 7 天內按「回報」，請老師取消。</p>}
        </>
      )}
      {reporting && <ReportDialog lesson={reporting} onClose={() => setReporting(null)} />}
    </>
  );
}

/** 回報 dialog: states the outcome (+1 堂, 取消費) before the student commits. 返回 sends nothing. */
function ReportDialog({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const studio = useStudio();
  const { report } = useLessonReport();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [key] = useState(newIdempotencyKey);
  const fee = studio.data?.cancelFee ?? 500;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);
  const close = () => ref.current?.close();
  const send = () => report.mutate({ lessonId: lesson.id, reason, key }, {
    onSuccess: () => { toast({ text: '已送出回報，老師確認後會通知你' }); close(); },
  });
  return (
    <dialog ref={ref} className="rcpt rpt" aria-labelledby="rpt-t" aria-describedby="rpt-d" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget && !report.isPending) close(); }}
      onCancel={(e) => { if (report.isPending) e.preventDefault(); }}>
      <div className="rcpt-box">
        <h2 id="rpt-t" className="rpt-h">要申請取消這堂課嗎？</h2>
        <p className="rpt-when">{fmtSlot(lesson.date, lesson.time)} · {LESSON_TYPE_LABEL[lesson.type]}</p>
        <div id="rpt-d" className="rpt-result">
          <p>老師會先確認。如果老師同意：</p>
          <ul><li>退回 <b>1 堂</b></li><li>下次繳費加收取消費 <b>{fmtMoney(fee)}</b></li></ul>
        </div>
        <div className="field">
          <label htmlFor="rpt-r">原因（選填，老師會看到）</label>
          <textarea id="rpt-r" className="input" maxLength={200} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：那天生病沒有去上課" />
        </div>
        {report.isError && <div className="notice error" role="alert"><Icon name="info" /><span>{report.error.message}</span></div>}
        <div className="rpt-actions">
          <button type="button" className="btn secondary" disabled={report.isPending} onClick={close}>返回</button>
          <button type="button" className="btn primary" disabled={report.isPending} onClick={send}>{report.isPending ? '送出中…' : '確定'}</button>
        </div>
      </div>
    </dialog>
  );
}

/* ---------- 堂數與付款 (+ 未付取消費) ---------- */

export function QuotaPage() {
  const me = useCurrentUser();
  const studio = useStudio();
  const payments = useMyPayments();
  const unpaid = (useMyFees().data ?? []).filter((f) => f.status === 'Unpaid');
  const lessonById = new Map((useMyLessons().data ?? []).map((l) => [l.id, l]));
  const feeTotal = unpaid.reduce((s, f) => s + f.amount, 0);
  const upload = useUploadReceipt();
  const toast = useToast();
  const packages = studio.data?.packages.filter((p) => !p.trial || me.trialAvailable) ?? [];
  const [chosen, setChosen] = useState<number | null>(null);
  const size = chosen ?? packages[0]?.size ?? 4;
  const price = packages.find((p) => p.size === size)?.price ?? 0;
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [key, setKey] = useState(newIdempotencyKey);
  const canBuy = !payments.data?.some((p) => p.status === 'Pending');
  useHashFocus('pay');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.set('packageSize', String(size));
    form.set('receipt', file);
    if (note) form.set('note', note);
    upload.mutate({ form, key }, {
      onSuccess: () => { toast({ text: '已送出，老師確認後會通知你' }); setFile(null); setNote(''); setKey(newIdempotencyKey()); },
    });
  };

  return (
    <>
      <PageHead title="堂數與付款" back />
      <div className="stack g4 qp">
        <QuotaCard me={me} />
        <form className="card" id="pay" tabIndex={-1} onSubmit={submit}>
          <p className="overline">{me.trialAvailable ? '購買單堂課' : '購買新方案'}</p>
          <p className="caption">{me.trialAvailable ? '第一次上課：1 堂單堂課，老師確認收據後就可以預約。' : '隨時都可以購買，老師確認後，堂數會加在目前剩餘的堂數上。'}</p>
          <div className="list">
            {packages.map((p) => (
              <label className="li" key={p.size} style={{ cursor: canBuy ? 'pointer' : 'default' }}>
                <input type="radio" name="pkg" value={p.size} checked={size === p.size} disabled={!canBuy} onChange={() => setChosen(p.size)}
                  style={{ width: 22, height: 22, accentColor: 'var(--sage-700)' }} />
                <span className="grow t">{p.trial ? `單堂課 · ${p.size} 堂` : `${p.size} 堂`}</span>
                <span className="t">{fmtMoney(p.price)}</span>
              </label>
            ))}
          </div>
          {feeTotal > 0 && (
            <div className="fee-due" role="note">
              <p className="t">未付取消費 {fmtMoney(feeTotal)}</p>
              <ul>{unpaid.map((f) => { const l = lessonById.get(f.lessonId); return <li key={f.id}>{l ? `${fmtSlot(l.date, l.time)} 的課` : '一堂課'}（回報取消）· {fmtMoney(f.amount)}</li>; })}</ul>
              <p className="caption">這次請一起匯款：{fmtMoney(price)} + {fmtMoney(feeTotal)} = <b>{fmtMoney(price + feeTotal)}</b></p>
            </div>
          )}
          {studio.data && (
            <div className="inner stack g1">
              <p className="caption">匯款帳號</p>
              <p className="t">{studio.data.bank.name} · {studio.data.bank.account}</p>
              <p className="caption">戶名 {studio.data.bank.holder}</p>
            </div>
          )}
          <div className="field">
            <label htmlFor="rc">匯款證明（JPG、PNG、WEBP，5 MB 以內）</label>
            {/* the native picker reads "Choose File / No file chosen" in English; key resets it after an upload */}
            <input id="rc" key={key} className="sr-only rc-input" type="file" accept="image/jpeg,image/png,image/webp" disabled={!canBuy}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {file ? (
              <p className="rc-file"><span>{file.name}</span><label htmlFor="rc" className="ln-link">換一張</label></p>
            ) : (
              <label htmlFor="rc" className={`ln-drop rc-drop${canBuy ? '' : ' is-off'}`}><Icon name="upload" size={22} /><span className="ln-drop-t">選擇檔案</span></label>
            )}
          </div>
          <div className="field">
            <label htmlFor="nt">備註（選填）</label>
            <input id="nt" className="input" value={note} disabled={!canBuy} onChange={(e) => setNote(e.target.value)} placeholder="例如：帳號末五碼" />
          </div>
          {upload.isError && <div className="notice error" role="alert"><Icon name="info" /><span>{upload.error.message}</span></div>}
          <button className="btn primary block" disabled={!canBuy || !file || upload.isPending}>
            <Icon name="upload" size={18} />{upload.isPending ? '上傳中…' : '上傳匯款證明'}
          </button>
          {!canBuy && <p className="caption">已經有一張收據在等老師確認，確認後就可以再購買。</p>}
        </form>
        <section className="card">
          <p className="overline">付款紀錄</p>
          {payments.isPending ? <ListSkeleton rows={2} /> : payments.data?.length ? (
            <div className="list">
              {payments.data.map((p) => (
                <div className="li" key={p.id}>
                  <div className="grow stack g1">
                    <p className="t">{p.trial ? '單堂課 · ' : ''}{p.packageSize} 堂 · {fmtMoney(p.amount)}</p>
                    {p.feeAmount > 0 && <p className="caption">含取消費 {fmtMoney(p.feeAmount)}</p>}
                    <p className="caption">{fmtRelative(p.uploadedAt)} 上傳{p.rejectReason ? ` · 退回原因：${p.rejectReason}` : ''}</p>
                  </div>
                  <Tag tone={p.status === 'Confirmed' ? 'ok' : p.status === 'Rejected' ? 'bad' : 'warn'}>{{ Confirmed: '已確認', Rejected: '已退回', Pending: '確認中' }[p.status]}</Tag>
                </div>
              ))}
            </div>
          ) : <p className="caption">還沒有付款紀錄。</p>}
        </section>
      </div>
    </>
  );
}

/* ---------- 通知 ---------- */

export function Alerts() {
  const alerts = useAlerts();
  const { mutation, undo } = useMarkAllRead();
  const toast = useToast();
  const unread = (alerts.data ?? []).filter((a) => !a.read).map((a) => a.id);
  return (
    <>
      <PageHead title="通知" right={(
        <button className="btn secondary sm" disabled={!unread.length} onClick={() => mutation.mutate(unread, {
          onSuccess: () => toast({ text: '已全部標為已讀', undo: () => undo(unread) }),
          onError: () => toast({ text: '沒有成功，請再試一次。', kind: 'error' }),
        })}>全部標為已讀</button>
      )} />
      {alerts.isPending ? <ListSkeleton /> : alerts.isError ? <ErrorCard error={alerts.error} retry={alerts.refetch} /> : (
        <section className="card tight">
          {alerts.data.length === 0 ? <p className="caption" style={{ padding: '16px 0' }}>目前沒有通知。</p> : (
            <div className="list">
              {alerts.data.map((a) => (
                <div className="li" key={a.id} style={{ alignItems: 'flex-start' }}>
                  {a.read ? <span style={{ width: 8 }} aria-hidden="true" /> : <span className="dot-unread" style={{ marginTop: 16 }} role="img" aria-label="未讀" />}
                  <div className="grow stack g1">
                    <p className="t" style={{ fontWeight: a.read ? 400 : 600, color: a.read ? 'var(--muted)' : undefined }}>{a.title}</p>
                    <p className="caption" style={{ whiteSpace: 'pre-line' }}>{a.body}</p>
                    {a.kind === 'proposal' && <Link to="/app" className="sd-link" viewTransition>到首頁回覆</Link>}
                    <p className="caption">{fmtRelative(a.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}

/* ---------- 個人資料 ---------- */

export function Profile() {
  const me = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const save = useUpdateProfile();
  const toast = useToast();
  useHashFocus('settings');
  const [f, setF] = useState({ name: me.name, phone: me.phone ?? '', email: me.email ?? '', lineId: me.lineId ?? '', voiceType: me.voiceType ?? '', goal: me.goal ?? '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHead title="個人資料" />
      <div className="inner row" style={{ gap: 16 }}>
        <span className="avatar lg">{initialOf(me.name)}</span>
        <div className="grow stack g1">
          <p className="h3">{me.name}</p>
          <p className="caption">{me.lineLinked ? '透過 LINE 登入' : 'Email 登入'} · 程度 {me.grade ?? '未設定'}（老師設定）</p>
        </div>
      </div>
      <Link to="/app/quota" className="inner row between" style={{ textDecoration: 'none', color: 'inherit' }} viewTransition>
        <span className="stack g1"><span className="t">堂數與付款</span><span className="caption">剩餘 {me.credits} 堂 · 上傳匯款證明</span></span>
        <Icon name="chev" />
      </Link>
      <form className="card" onSubmit={(e) => { e.preventDefault(); save.mutate(f, { onSuccess: () => toast({ text: '已儲存' }), onError: (err) => toast({ text: err.message, kind: 'error' }) }); }}>
        <div className="field"><label htmlFor="p-name">姓名</label><input id="p-name" className="input" autoComplete="name" required value={f.name} onChange={set('name')} /></div>
        <div className="field"><label htmlFor="p-tel">電話</label><input id="p-tel" placeholder="例如：0912 345 678" className="input" type="tel" autoComplete="tel" inputMode="tel" value={f.phone} onChange={set('phone')} /></div>
        <div className="field"><label htmlFor="p-mail">Email</label><input id="p-mail" placeholder="name@example.com" className="input" type="email" autoComplete="email" value={f.email} onChange={set('email')} /></div>
        <div className="field"><label htmlFor="p-line">LINE ID</label><input id="p-line" className="input" autoComplete="off" value={f.lineId} onChange={set('lineId')} /></div>
        <div className="field">
          <label htmlFor="p-voice">聲部</label>
          <select id="p-voice" className="input" value={f.voiceType} onChange={set('voiceType')}>
            <option value="">還不確定</option>
            {['女高音', '女中音', '女低音', '男高音', '男中音', '男低音'].map((v) => <option key={v}>{v}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="p-goal">學習目標</label><textarea id="p-goal" placeholder="例如：想把高音唱穩、準備婚禮獻唱" className="input" value={f.goal} onChange={set('goal')} maxLength={300} /></div>
        <SaveButton className="block" status={save.status} />
      </form>
      <EmailSettings />
      <ConsentSettings />
      <button className="btn ghost block mobile-only" onClick={() => { navigate('/'); logout.mutate(); }}><Icon name="logout" size={18} />登出</button>
    </>
  );
}

const CONSENT_LABEL: Record<ConsentKind, string> = { terms: '服務條款', privacy: '隱私權政策（告知）', media: '肖像影音宣傳', marketing: '行銷訊息', guardian: '法定代理人同意' };

/** 同意設定: optional consents can be turned on or withdrawn any time; every change is a new record. */
function ConsentSettings() {
  const consents = useMyConsents();
  const save = useSaveConsents();
  const toast = useToast();
  const [guardianOk, setGuardianOk] = useState(false);
  if (!consents.data) return null;
  const c = consents.data;
  const change = (kind: 'media' | 'marketing', on: boolean) => {
    if (on && c.minor && !guardianOk) { toast({ text: '未滿 18 歲，請先由法定代理人勾選確認。', kind: 'error' }); return; }
    save.mutateAsync({
      version: CONSENT_VERSION, terms: true,
      media: kind === 'media' ? on : c.media.granted, marketing: kind === 'marketing' ? on : c.marketing.granted,
      minor: false, guardian: c.minor && on ? { name: c.guardianName ?? '', relation: '法定代理人', contact: '-', agreed: true } : null,
    })
      .then(() => toast({ text: on ? '已同意，可隨時在這裡撤回' : kind === 'media' ? '已撤回。IRIS 不會再使用你的照片、影片或聲音，已公開的內容會盡快移除。' : '已取消，不會再收到行銷訊息' }))
      .catch((e: Error) => toast({ text: e.message, kind: 'error' }));
  };
  const row = (kind: 'media' | 'marketing', title: string, text: string) => (
    <div className="cn-row">
      <div>
        <p className="t" id={`cn-${kind}`}>{title}</p>
        <p className="caption" id={`cn-${kind}-d`}>{text}</p>
        <p className={`cn-state ${c[kind].granted ? 'on' : ''}`}>
          {c[kind].granted ? '● 已同意' : '○ 未同意'}{c[kind].at ? ` · ${new Date(c[kind].at!).toLocaleDateString('zh-TW')}` : ''}
        </p>
      </div>
      <button className="switch" role="switch" aria-checked={c[kind].granted} aria-labelledby={`cn-${kind}`} aria-describedby={`cn-${kind}-d`}
        disabled={save.isPending} onClick={() => change(kind, !c[kind].granted)} />
    </div>
  );
  return (
    <section className="card cn-card" id="settings" aria-labelledby="cn-h" tabIndex={-1}>
      <h2 className="h3" id="cn-h">同意設定</h2>
      <p className="caption">以下都是選擇性同意，不同意也能正常上課。</p>
      {row('media', '肖像影音宣傳', CONSENT_TEXT.media)}
      {row('marketing', '行銷訊息', CONSENT_TEXT.marketing)}
      {c.minor && (
        <label className="au-ck cn-guardian">
          <input type="checkbox" checked={guardianOk} onChange={(e) => setGuardianOk(e.target.checked)} />
          <span>我是法定代理人{c.guardianName ? `（${c.guardianName}）` : ''}，同意開啟上方項目。<em>撤回不需要確認。</em></span>
        </label>
      )}
      <details className="cn-hist">
        <summary>同意紀錄 · {c.history.length}</summary>
        <ul>
          {c.history.map((h, i) => (
            <li key={i}>
              <span>{CONSENT_LABEL[h.kind]}：{h.granted ? '同意' : '撤回／不同意'}</span>
              <span>{new Date(h.at).toLocaleString('zh-TW')} · 版本 {h.version}</span>
            </li>
          ))}
        </ul>
      </details>
      <p className="caption">要查詢、更正或刪除你的資料，請到<Link to="/legal/privacy-request">個人資料權利申請</Link>。</p>
    </section>
  );
}
