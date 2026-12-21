import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { newIdempotencyKey } from '../lib/api';
import { compareSlot, CONSULT_TIME_LABEL, fmtMoney, fmtRelative, fmtSlot, fmtStamp, initialOf, studioNowTime, studioToday } from '../lib/date';
import { recentDecisions, useRecentDecisions, type Decision } from '../lib/recentDecisions';
import {
  useConsults, useDecideApplication, useDecideChange, useDecidePayment, useDecideReport, useMarkContacted, useOverview, usePayments, useProposals,
  useRequests, useResendConsultConfirmation, useScheduleConsult, useStudio,
} from '../lib/queries';
import type { ChangeRequest, Consult, Payment, PaymentStatus, Proposal } from '../lib/types';
import { MovingPill } from '../components/motion';
import { SaveButton } from '@/components/ui/save-button';
import { Icon, type IconName } from '../components/Icon';
import { RescheduleCard, SlotCompare, StatusRow, type RescheduleStatus } from '../components/RescheduleCard';
import { RouteSheet, useSheetClose } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { BlurImage, ErrorCard, ListSkeleton, PageHead, PageSkeleton, Tag } from '../components/ui';

const errText = (e: unknown) => (e instanceof Error ? e.message : '發生錯誤，請稍後再試。');

/** 收件匣 header + 申請 · 付款 · 諮詢 tabs, each with the number Iris must act on. */
export function InboxTabs() {
  const counts = useOverview().data?.counts;
  const { pathname } = useLocation();
  const tabs = [
    { to: '/teacher/requests', label: '申請', n: counts ? counts.changes + (counts.reports ?? 0) + counts.applications : 0 },
    { to: '/teacher/payments', label: '付款', n: counts?.receipts ?? 0 },
    { to: '/teacher/consults', label: '諮詢', n: counts?.consults ?? 0 },
  ];
  return (
    <>
      <PageHead title="收件匣" />
      <nav className="ibx-tabs" aria-label="收件匣">
        {tabs.map((t) => {
          const on = pathname.startsWith(t.to);
          return (
            <Link key={t.to} to={t.to} replace viewTransition aria-current={on ? 'page' : undefined} className={on ? 'on' : undefined}>
              {t.label}{t.n > 0 && <span className="ibx-n" aria-label={`${t.n} 件待處理`}>{t.n}</span>}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

/** /teacher/inbox: open the tab that has work waiting (申請 → 付款 → 諮詢), else 申請. */
export function InboxIndex() {
  const overview = useOverview();
  const c = overview.data?.counts;
  if (overview.isPending) return <PageSkeleton />;
  const to = !c || c.changes + (c.reports ?? 0) + c.applications ? '/teacher/requests' : c.receipts ? '/teacher/payments' : c.consults ? '/teacher/consults' : '/teacher/requests';
  return <Navigate to={to} replace />;
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="ibx-empty">
      <span className="ibx-empty-ic" aria-hidden="true"><Icon name="check" size={18} weight="bold" /></span>
      <div><p className="ibx-empty-t">{title}</p><p className="ibx-empty-s">{text}</p></div>
    </div>
  );
}

/* ---------- 申請: 改時間 · 回報 · 新學生 · 等學生回覆 ---------- */

type RequestTab = 'changes' | 'reports' | 'apps' | 'waiting';
const TAB_LABEL: Record<RequestTab, string> = { changes: '改時間', reports: '回報', apps: '新學生', waiting: '等待學生回覆' };

export function RequestsPage() {
  const requests = useRequests();
  const decideChange = useDecideChange();
  const decideApp = useDecideApplication();
  const decideReport = useDecideReport();
  const { withdraw } = useProposals();
  const toast = useToast();
  const cancelFee = useStudio().data?.cancelFee ?? 500;
  const [params, setParams] = useSearchParams();
  const [waived, setWaived] = useState<Record<string, boolean>>({});
  const changes = requests.data?.changes ?? [];
  const apps = requests.data?.applications ?? [];
  const reports = requests.data?.reports ?? [];
  const proposals = requests.data?.proposals ?? [];
  const openProposals = proposals.filter((p) => p.status === 'open');
  const answered = proposals.filter((p) => p.status !== 'open');
  const q = params.get('tab');
  const tab: RequestTab = q === 'apps' || q === 'waiting' || q === 'reports' ? q : 'changes';
  const setTab = (t: RequestTab) => setParams(t === 'changes' ? {} : { tab: t }, { replace: true });
  const fail = (e: unknown) => toast({ text: errText(e), kind: 'error' });

  // Open requests + the ones Iris just decided: those stay in place as 已同意 / 已婉拒 (no buttons) for 10 min.
  const recent = useRecentDecisions();
  const changeItems = useMemo(() => {
    const byId = new Map<string, { c: ChangeRequest; d?: Decision }>(changes.map((c) => [c.id, { c }]));
    for (const d of recent) byId.set(d.c.id, { c: d.c, d });
    return [...byId.values()].sort((x, y) => x.c.createdAt.localeCompare(y.c.createdAt));
  }, [changes, recent]);
  const anySaving = recent.some((d) => d.status === 'saving');

  // The server re-checks the slot inside the transaction (409 slot_taken → the refetch shows 時段衝突).
  // The store entry is set synchronously, so a double tap can't send two approvals.
  const approve = (c: ChangeRequest) => {
    if (recentDecisions.has(c.id)) return;
    recentDecisions.set(c.id, { c, status: 'saving' });
    decideChange.mutation.mutateAsync({ id: c.id, approve: true }).then(() => {
      recentDecisions.set(c.id, { c, status: 'approved' });
      toast({ text: `已同意改期，10 秒後通知${c.studentName}`, undo: () => decideChange.undo(c.id).then(() => recentDecisions.set(c.id, null)) });
    }, (e) => { recentDecisions.set(c.id, null); fail(e); });
  };

  const changeCard = ({ c, d }: { c: ChangeRequest; d?: Decision }) => {
    const saving = d?.status === 'saving';
    const decided = d && d.status !== 'saving' ? d.status : null;
    const status: RescheduleStatus = decided ?? (c.slotFree ? 'available' : 'conflict');
    const sub = decided === 'approved' ? '已改到新時段 · 會通知學生' : decided === 'declined' ? '維持原時段 · 會通知學生' : `${fmtRelative(c.createdAt)} 申請`;
    return (
      <RescheduleCard key={c.id} id={c.id} name={c.studentName} sub={sub} status={status} busy={saving}
        from={{ date: c.fromDate, time: c.fromTime }} to={{ date: c.toDate, time: c.toTime }} reason={c.reason || undefined}
        statusInfo={status === 'conflict' ? '新時段已有其他預約，請學生重新選擇時段。' : undefined}
        actions={!decided && <>
          <Link to={`${c.id}/decline`} className={`rq-btn rq-decline${saving ? ' is-off' : ''}`} aria-disabled={saving || undefined}
            onClick={(e) => { if (saving) e.preventDefault(); }} aria-describedby={status === 'conflict' ? `rs-tip-${c.id}` : undefined}>婉拒</Link>
          {status === 'available' && <SaveButton type="button" label="同意改期" className="rq-btn rq-approve" status={saving ? 'pending' : 'idle'}
            disabled={anySaving && !saving} onClick={() => approve(c)} />}
        </>} />
    );
  };

  const PROP_STATUS = { open: 'pending', approved: 'approved', declined: 'declined' } as const;
  const proposalCard = (p: Proposal) => (
    <li key={p.id} className="rs-li">
      <RescheduleCard id={`p-${p.id}`} name={p.studentName} status={PROP_STATUS[p.status]}
        sub={p.status === 'open' ? `${fmtRelative(p.createdAt)} 傳送提議` : p.status === 'approved' ? '學生已同意，已改時間' : '學生不方便，維持原時間'}
        from={{ date: p.fromDate, time: p.fromTime }} to={{ date: p.toDate, time: p.toTime }} toLabel="提議改至"
        reasonLabel="你的說明" reason={p.message || undefined}
        actions={p.status === 'open'
          ? <button className="rq-btn rq-decline" disabled={withdraw.isPending} onClick={() => withdraw.mutateAsync(p.id).then(() => toast({ text: '已收回提議' })).catch(fail)}>收回提議</button>
          : p.status === 'declined' ? <Link to={`/teacher/students/${p.studentId}/propose/${p.lessonId}`} className="rq-link">再提議</Link> : undefined} />
    </li>
  );

  // the same solid count badge on all four sub-tabs
  const count = (n: number, label?: string) => n > 0 && <span className="ibx-n" aria-label={label ?? `${n} 件待處理`}>{n}</span>;

  return (
    <>
      <InboxTabs />
      {requests.isPending ? <ListSkeleton rows={2} /> : requests.isError ? <ErrorCard error={requests.error} retry={requests.refetch} /> : (
        <>
          <div className="seg rq-seg rq-sub3" role="tablist" aria-label="申請類型">
            <button role="tab" aria-selected={tab === 'changes'} onClick={() => setTab('changes')}>改時間{count(changes.length)}</button>
            <button role="tab" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>回報{count(reports.length)}</button>
            <button role="tab" aria-selected={tab === 'apps'} onClick={() => setTab('apps')}>新學生{count(apps.length)}</button>
            <button role="tab" aria-selected={tab === 'waiting'} onClick={() => setTab('waiting')}>等學生回覆{count(openProposals.length, `${openProposals.length} 件等學生回覆`)}</button>
            <MovingPill selector='[aria-selected="true"]' inset={4} />
          </div>
          <section className="rq-sec" role="tabpanel" aria-label={TAB_LABEL[tab]}>
            {tab === 'changes' && (changeItems.length
              ? <div className="rq-group rs-list">{changeItems.map(changeCard)}</div>
              : <EmptyState title="沒有待處理的改時間申請" text="學生申請改時間時，會出現在這裡。" />)}

            {tab === 'reports' && (reports.length ? (
              <div className="rq-group"><div className="rq-list">
                {reports.map((r) => {
                  const waive = !!waived[r.id];
                  return (
                    <article key={r.id} className="rq" aria-labelledby={`rp-${r.id}`}>
                      <header className="rq-who">
                        <span className="avatar rq-avatar" aria-hidden="true">{initialOf(r.studentName)}</span>
                        <div className="rq-who-text">
                          <h4 className="rq-name" id={`rp-${r.id}`}>{r.studentName}</h4>
                          <p className="rq-sub">{fmtRelative(r.createdAt)} 回報 · 想取消已上過的課</p>
                        </div>
                      </header>
                      <p className="rq-time"><span className="rq-new"><span className="sr-only">課程 </span>{fmtSlot(r.date, r.time)}</span><span className="rq-sub">（已記為已上課）</span></p>
                      {r.reason && <p className="rq-reason">「{r.reason}」</p>}
                      <p className="rp-effect">同意：<b>退回 1 堂</b>{waive ? '，不收取消費' : <>，下次繳費加收取消費 <b>{fmtMoney(cancelFee)}</b></>}</p>
                      <label className="rp-waive">
                        <input type="checkbox" checked={waive} onChange={(e) => setWaived((w) => ({ ...w, [r.id]: e.target.checked }))} />這次免收取消費
                      </label>
                      <div className="rq-foot">
                        <p className="rq-status wait"><Icon name="clock" size={14} /><span className="sr-only">狀態：</span>待審核</p>
                        <div className="rq-actions">
                          <Link to={`reports/${r.id}/decline`} className="rq-btn rq-decline">婉拒</Link>
                          <button className="rq-btn rq-approve" disabled={decideReport.mutation.isPending}
                            onClick={() => decideReport.mutation.mutate({ id: r.id, approve: true, waiveFee: waive, key: newIdempotencyKey() }, {
                              onSuccess: () => toast({ text: `已同意，退回 1 堂${waive ? '' : `，取消費 ${fmtMoney(cancelFee)}`} · 10 秒後通知${r.studentName}`, undo: () => decideReport.undo(r.id) }),
                              onError: fail,
                            })}>同意</button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div></div>
            ) : <EmptyState title="沒有待審核的回報" text="學生回報沒上到的課時，會在這裡等你確認。" />)}

            {tab === 'apps' && (apps.length ? (
              <div className="rq-group" id="rq-apps"><div className="rq-list">
                {apps.map((a) => (
                  <article key={a.id} className="rq" aria-labelledby={`ap-${a.id}`}>
                    {/* name → email → 申請 time (smaller than the email) */}
                    <header className="rq-who">
                      <span className="avatar rq-avatar" aria-hidden="true">{initialOf(a.name)}</span>
                      <div className="rq-who-text">
                        <h4 className="rq-name" id={`ap-${a.id}`}>{a.name}</h4>
                        <p className="rq-sub ap-email">{a.email ? a.email : '使用 LINE 註冊'}</p>
                        <p className="rq-sub ap-when">{fmtRelative(a.createdAt)} 申請</p>
                      </div>
                    </header>
                    <div className="rq-foot ap-foot">
                      <StatusRow label="帳號狀態" tone="pending" text="待確認" pulse />
                      <div className="rq-actions">
                        <button className="rq-btn rq-decline" disabled={decideApp.mutation.isPending} onClick={() => decideApp.mutation.mutate({ id: a.id, approve: false }, {
                          onSuccess: () => toast({ text: `已婉拒${a.name}`, undo: () => decideApp.undo(a.id) }), onError: fail,
                        })}>婉拒</button>
                        <button className="rq-btn rq-approve" disabled={decideApp.mutation.isPending} onClick={() => decideApp.mutation.mutate({ id: a.id, approve: true }, {
                          onSuccess: () => toast({ text: `已確認${a.name}的帳號`, undo: () => decideApp.undo(a.id) }), onError: fail,
                        })}>確認</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div></div>
            ) : <EmptyState title="沒有新的學生申請" text="有人註冊帳號後，會在這裡等你確認。" />)}

            {tab === 'waiting' && (
              <div className="rq-props">
                {openProposals.length ? <ul className="rs-list">{openProposals.map(proposalCard)}</ul>
                  : <EmptyState title="目前沒有等待學生回覆的提議" text="你提議新時間後，會在這裡等學生回覆。" />}
                {answered.length > 0 && (
                  <details className="rq-recent"><summary>最近 7 天的回覆 · {answered.length}</summary><ul className="rs-list">{answered.map(proposalCard)}</ul></details>
                )}
              </div>
            )}
          </section>
        </>
      )}
      <Outlet />
    </>
  );
}

/** 婉拒 a 改時間 request (optional message), or turn it into a counter-proposal. The card stays as 已婉拒. */
export function DeclineSheet() {
  const { id } = useParams();
  const requests = useRequests();
  const { mutation, undo } = useDecideChange();
  const toast = useToast();
  const navigate = useNavigate();
  const close = useSheetClose("/teacher/requests");
  const [message, setMessage] = useState('');
  const c = requests.data?.changes.find((x) => x.id === id);
  if (!c) return null;
  return (
    <RouteSheet title={`婉拒${c.studentName}的申請`} parent="/teacher/requests" dismissible={!mutation.isPending}>
      <SlotCompare from={{ date: c.fromDate, time: c.fromTime }} fromLabel="原定時段" fromHint="婉拒後維持這個時段"
        to={{ date: c.toDate, time: c.toTime }} toLabel="希望改至" tone={c.slotFree ? 'ok' : 'bad'} toHint={c.slotFree ? undefined : '此時段已有其他預約'} />
      <div className="field">
        <label htmlFor="dm">給學生的訊息（選填）</label>
        <textarea id="dm" className="input" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="例如：那天的 16:30 可以嗎？" />
      </div>
      <button className="btn danger block" disabled={mutation.isPending} onClick={() => {
        if (recentDecisions.has(c.id)) return; // one decision only
        const name = c.studentName;
        recentDecisions.set(c.id, { c, status: 'declined' });
        // mutateAsync: this sheet unmounts right away, the promise still settles
        mutation.mutateAsync({ id: c.id, approve: false, message }).then(
          () => toast({ text: `已婉拒，10 秒後通知${name}`, undo: () => undo(c.id).then(() => recentDecisions.set(c.id, null)) }),
          (e) => { recentDecisions.set(c.id, null); toast({ text: errText(e), kind: 'error' }); });
        navigate('/teacher/requests', { replace: true });
      }}>婉拒並通知學生</button>
      <Link to={`/teacher/students/${c.studentId}/propose/${c.lessonId}`} replace className="btn secondary block"><Icon name="reschedule" size={18} />婉拒並提議其他時間</Link>
      <button className="btn secondary block" onClick={() => close()}>返回</button>
    </RouteSheet>
  );
}

/** 婉拒 a 回報: the reason is required (the student sees it); the lesson stays 已上課. */
export function ReportDeclineSheet() {
  const { id } = useParams();
  const requests = useRequests();
  const { mutation, undo } = useDecideReport();
  const toast = useToast();
  const navigate = useNavigate();
  const close = useSheetClose("/teacher/requests?tab=reports");
  const [message, setMessage] = useState('');
  const [key] = useState(newIdempotencyKey);
  const r = requests.data?.reports.find((x) => x.id === id);
  if (!r) return null;
  return (
    <RouteSheet title={`婉拒${r.studentName}的回報`} parent="/teacher/requests?tab=reports" dismissible={!mutation.isPending}>
      <div className="inner stack g1">
        <p className="caption">課程（維持已上課，不退堂數）</p>
        <p className="t">{fmtSlot(r.date, r.time)}</p>
        {r.reason && <p className="caption"><span className="cm-label">學生</span>：「{r.reason}」</p>}
      </div>
      <div className="field">
        <label htmlFor="rpm">婉拒原因（學生會看到）</label>
        <textarea id="rpm" className="input" required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="例如：那天你有來上課喔，有問題再跟我說。" />
      </div>
      <button className="btn danger block" disabled={!message.trim() || mutation.isPending} onClick={() => {
        const name = r.studentName;
        mutation.mutate({ id: r.id, approve: false, message, key });
        navigate('/teacher/requests?tab=reports', { replace: true });
        toast({ text: `已婉拒，10 秒後通知${name}`, undo: () => undo(r.id) });
      }}>婉拒並通知學生</button>
      <button className="btn secondary block" onClick={() => close()}>返回</button>
    </RouteSheet>
  );
}

/* ---------- 付款 · 收據審核 ---------- */

const PAY_EMPTY: Record<PaymentStatus, { title: string; text: string }> = {
  Pending: { title: '沒有等待確認的收據', text: '學生上傳匯款證明後，會出現在這裡。' },
  Confirmed: { title: '還沒有已確認的收據', text: '確認過的收據會留在這裡，方便之後查帳。' },
  Rejected: { title: '沒有退回的收據', text: '退回的收據和原因會出現在這裡。' },
};
/** Status pill: icon + text, never colour alone. (已婉拒 is reserved: no backend status yet.) */
const RECEIPT_STATUS: Record<PaymentStatus, { text: string; icon: IconName; tone: string }> = {
  Pending: { text: '待審核', icon: 'clock', tone: 'pending' },
  Confirmed: { text: '已確認', icon: 'check', tone: 'ok' },
  Rejected: { text: '需補件', icon: 'warning', tone: 'resubmit' },
};

export function PaymentsPage() {
  const [status, setStatus] = useState<PaymentStatus>('Pending');
  const payments = usePayments(status);
  return (
    <>
      <InboxTabs />
      <div className="seg rq-seg" role="tablist" aria-label="收據狀態">
        {(['Pending', 'Confirmed', 'Rejected'] as const).map((s) => (
          <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}>{RECEIPT_STATUS[s].text}</button>
        ))}
        <MovingPill selector='[aria-selected="true"]' inset={4} />
      </div>
      {payments.isPending ? <ListSkeleton rows={2} /> : payments.isError ? <ErrorCard error={payments.error} retry={payments.refetch} />
        : payments.data.length === 0 ? <EmptyState {...PAY_EMPTY[status]} />
        : <div className="pc-list">{payments.data.map((p) => <PaymentCard key={p.id} p={p} />)}</div>}
      <Outlet />
    </>
  );
}

/** 收據審核 card: 購買課堂 and 付款金額 in two highlight panels — the numbers Iris checks against her bank. */
function PaymentCard({ p }: { p: Payment }) {
  const { mutation, undo } = useDecidePayment();
  const toast = useToast();
  const [key] = useState(newIdempotencyKey); // one key per receipt: a retried or doubled confirm runs once
  const [viewing, setViewing] = useState(false);
  const [sent, setSent] = useState(false); // second guard next to the key: the button can't fire twice
  const [err, setErr] = useState<string | null>(null);
  const pending = p.status === 'Pending';
  const st = RECEIPT_STATUS[p.status];
  // Not optimistic: the modal stays open (確認中…) until the server answers.
  const confirm = () => {
    if (sent) return;
    setSent(true); setErr(null);
    mutation.mutateAsync({ id: p.id, confirm: true, key })
      .then(() => { setViewing(false); toast({ text: `已確認收據，${p.studentName} +${p.packageSize} 堂`, undo: () => undo(p.id) }); })
      .catch((e: unknown) => { setSent(false); setErr(errText(e)); });
  };
  const tid = `pay-${p.id}`;
  return (
    <article className={`pc is-${st.tone}`} aria-labelledby={tid}>
      <header className="pc-head">
        <button className="pc-thumb" aria-label={`查看 ${p.studentName} 的收據`} aria-haspopup="dialog" onClick={() => setViewing(true)}><Icon name="receipt" size={24} /></button>
        <div className="pc-who">
          <h2 className="pc-name" id={tid}>{p.studentName}</h2>
          <p className="pc-time"><time dateTime={p.uploadedAt}>{fmtStamp(p.uploadedAt)}</time> 上傳</p>
        </div>
        <p className="pc-badge"><Icon name={st.icon} size={16} /><span className="sr-only">狀態：</span>{st.text}</p>
      </header>
      <dl className="pc-fin">
        <div className="pc-panel"><dt>購買課堂</dt><dd>{p.trial ? '單堂課' : <>{p.packageSize}<span className="pc-unit"> 堂</span></>}</dd></div>
        <div className="pc-panel"><dt>付款金額</dt><dd><span className="pc-cur">NT$ </span>{p.amount.toLocaleString('en-US')}</dd>
          {p.feeAmount > 0 && <p className="pc-fee">含取消費 {fmtMoney(p.feeAmount)}</p>}</div>
      </dl>
      {p.note && <p className="pc-note"><span className="pc-note-ic" aria-hidden="true"><Icon name="msg" size={15} /></span><span><span className="sr-only">學生備註：</span>「{p.note}」</span></p>}
      {p.status === 'Rejected' && (
        <p className="pc-reject" role="note"><Icon name="warning" size={18} />
          <span><b className="cm-label">退回原因</b><b>：</b>{p.rejectReason || '未填寫'}<br /><span className="pc-reject-s">等待學生重新上傳收據</span></span></p>
      )}
      <footer className="pc-foot">
        {pending ? <>
          <Link to={`${p.id}/reject`} className="rq-btn rq-decline">退回</Link>
          <button className="rq-btn rq-approve" aria-haspopup="dialog" onClick={() => setViewing(true)}>審核收據</button>
        </> : <button className="rq-link" aria-haspopup="dialog" onClick={() => setViewing(true)}>查看收據</button>}
      </footer>
      {viewing && <ReceiptModal p={p} onClose={() => { setViewing(false); setErr(null); }} onConfirm={pending ? confirm : undefined} busy={sent} error={err} />}
    </article>
  );
}

/** Receipt + expected amount (方案 + 取消費). Credits only after ticking 我已核對; confirm waits for the server. */
function ReceiptModal({ p, onClose, onConfirm, busy, error }: { p: Payment; onClose: () => void; onConfirm?: () => void; busy: boolean; error: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    const y = window.scrollY;
    document.documentElement.classList.add('modal-open');
    return () => { document.documentElement.classList.remove('modal-open'); window.scrollTo(0, y); };
  }, []);
  // while the server is confirming, the modal stays open (no Esc / backdrop / ✕)
  const close = () => { if (!busy) ref.current?.close(); };
  return (
    <dialog ref={ref} className="rcpt" aria-labelledby={`rcpt-t-${p.id}`} onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="rcpt-box">
        <header className="rcpt-head">
          <div>
            <h2 id={`rcpt-t-${p.id}`}>{p.studentName} 的收據</h2>
            <p>{p.packageSize} 堂 · {fmtMoney(p.amount)} · {fmtStamp(p.uploadedAt)} 上傳</p>
            {p.feeAmount > 0 && <p className="rcpt-fees">= 方案 {fmtMoney(p.packageAmount)} + 取消費 {fmtMoney(p.feeAmount)}</p>}
          </div>
          <button className="rcpt-x" aria-label="關閉" disabled={busy} onClick={close}><Icon name="x" size={20} /></button>
        </header>
        <div className="rcpt-img">
          {p.receiptUrl
            ? <BlurImage src={p.receiptUrl} lqip={p.lqip} alt={`${p.studentName} 上傳的轉帳截圖`} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            : <div className="rcpt-none"><Icon name="image" size={40} /><span>（示範資料沒有圖片）</span></div>}
        </div>
        {p.note && <p className="rcpt-note">「{p.note}」</p>}
        {onConfirm && (
          <>
            <label className="rcpt-check">
              <input type="checkbox" checked={checked} disabled={busy} onChange={(e) => setChecked(e.target.checked)} />
              <span>我已核對：金額 <b>{fmtMoney(p.amount)}</b>，和收到的匯款一致</span>
            </label>
            <div className="rcpt-actions">
              <Link to={`${p.id}/reject`} className={`rq-btn rq-decline${busy ? ' is-off' : ''}`} aria-disabled={busy || undefined}
                onClick={(e) => { if (busy) e.preventDefault(); else ref.current?.close(); }}>退回</Link>
              <button className={`rq-btn rq-approve pc-confirm${busy ? ' is-busy' : ''}`} disabled={!checked || busy} aria-busy={busy || undefined}
                aria-describedby={error ? `rcpt-err-${p.id}` : checked ? undefined : `rcpt-hint-${p.id}`} onClick={onConfirm}>
                {busy && <span className="pc-spin" aria-hidden="true" />}{busy ? '確認中…' : `確認，加 ${p.packageSize} 堂`}
              </button>
            </div>
            {error && <p className="rcpt-err" id={`rcpt-err-${p.id}`} role="alert"><Icon name="warning" size={18} />確認失敗：{error}</p>}
            {!checked && !error && <p className="rcpt-hint" id={`rcpt-hint-${p.id}`}>請先勾選核對，再加堂數給{p.studentName}。</p>}
          </>
        )}
      </div>
    </dialog>
  );
}

export function RejectSheet() {
  const { id } = useParams();
  const payments = usePayments('Pending');
  const { mutation, undo } = useDecidePayment();
  const toast = useToast();
  const navigate = useNavigate();
  const close = useSheetClose("/teacher/payments");
  const [reason, setReason] = useState('');
  const [key] = useState(newIdempotencyKey);
  const p = payments.data?.find((x) => x.id === id);
  if (!p) return null;
  return (
    <RouteSheet title={`退回${p.studentName}的收據`} parent="/teacher/payments" dismissible={!mutation.isPending}>
      <div className="inner stack g1"><p className="t">{p.packageSize} 堂 · {fmtMoney(p.amount)}</p><p className="caption">{fmtRelative(p.uploadedAt)} 上傳</p></div>
      <div className="field">
        <label htmlFor="rr">退回原因（學生會看到）</label>
        <textarea id="rr" className="input" required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：金額不符，請確認轉帳金額。" />
      </div>
      <button className="btn danger block" disabled={!reason.trim()} onClick={() => {
        mutation.mutate({ id: p.id, confirm: false, reason, key });
        navigate('/teacher/payments', { replace: true });
        toast({ text: '已退回，10 秒後通知學生', undo: () => undo(p.id) });
      }}>退回並通知學生</button>
      <button className="btn secondary block" onClick={() => close()}>返回</button>
    </RouteSheet>
  );
}

/* ---------- 諮詢 ---------- */

export function ConsultsPage() {
  const consults = useConsults();
  const mark = useMarkContacted();
  const resend = useResendConsultConfirmation();
  const toast = useToast();
  const [scheduling, setScheduling] = useState<string | null>(null);
  const now = { date: studioToday(), time: studioNowTime() };
  return (
    <>
      <InboxTabs />
      <p className="caption">來自網站的免費諮詢表單</p>
      {consults.isPending ? <ListSkeleton rows={2} /> : consults.isError ? <ErrorCard error={consults.error} retry={consults.refetch} /> : (
        <section className="card tight">
          {consults.data.length === 0 ? <EmptyState title="目前沒有新的諮詢" text="網站上的「免費諮詢」表單送出後，會出現在這裡。" /> : (
            <div className="list">
              {[...consults.data].sort((a, b) => Number(a.contacted) - Number(b.contacted)).map((c) => (
                <div className="li col" key={c.id}>
                  <div className="row">
                    <span className="avatar">{initialOf(c.name)}</span>
                    <div className="grow stack g1">
                      <p className="t">{c.name}</p>
                      <p className="caption">{c.contactType === 'line' ? 'LINE' : 'Email'} {c.contact} · 方便：{CONSULT_TIME_LABEL[c.preferredTime]}</p>
                    </div>
                    <Tag tone={c.contacted ? 'grey' : 'warn'}>{c.contacted ? '已聯絡' : '待聯絡'}</Tag>
                  </div>
                  {c.topic && <p className="caption">「{c.topic}」</p>}
                  {c.scheduledDate && c.scheduledTime && (
                    <p className="caption"><Icon name="calendar" size={14} /> 諮詢時間：<b>{fmtSlot(c.scheduledDate, c.scheduledTime)}</b>{c.scheduleNote ? ` · ${c.scheduleNote}` : ''}</p>
                  )}
                  <div className="row" style={{ justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                    {scheduling !== c.id && c.contactType === 'email' && c.scheduledDate && c.scheduledTime
                      && compareSlot({ date: c.scheduledDate, time: c.scheduledTime }, now) > 0 && (
                      <button className="btn sm secondary" disabled={resend.isPending} onClick={() => resend.mutate(c.id, {
                        onSuccess: () => toast({ text: `確認信已排入寄送，將寄到 ${c.contact}` }),
                        onError: (e) => toast({ text: errText(e), kind: 'error' }),
                      })}>{resend.isPending && resend.variables === c.id ? '寄送中…' : '重寄確認信'}</button>
                    )}
                    {scheduling !== c.id && <button className="btn sm secondary" onClick={() => setScheduling(c.id)}>{c.scheduledDate ? '改諮詢時間' : '安排諮詢時間'}</button>}
                    <button className="btn sm secondary" onClick={() => mark.mutate({ id: c.id, contacted: !c.contacted }, {
                      onSuccess: () => toast({ text: c.contacted ? '已標為待聯絡' : '已標為已聯絡', undo: async () => { await mark.mutateAsync({ id: c.id, contacted: c.contacted }); } }),
                    })}>{c.contacted ? '標為待聯絡' : '標為已聯絡'}</button>
                  </div>
                  {scheduling === c.id && <ScheduleConsultForm c={c} close={() => setScheduling(null)} />}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}

/** 安排諮詢時間: saves the slot; an applicant who left an email gets the 諮詢時間確認 email. */
function ScheduleConsultForm({ c, close }: { c: Consult; close: () => void }) {
  const schedule = useScheduleConsult();
  const toast = useToast();
  const [f, setF] = useState({ date: c.scheduledDate ?? '', time: c.scheduledTime ?? '', note: c.scheduleNote ?? '' });
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(f.date) && /^\d{2}:\d{2}$/.test(f.time);
  const changed = f.date !== c.scheduledDate || f.time !== c.scheduledTime || f.note.trim() !== (c.scheduleNote ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    schedule.mutate({ id: c.id, ...f, note: f.note.trim() }, {
      onSuccess: () => { close(); toast({ text: !changed ? '已儲存，諮詢安排沒有變更' : c.contactType === 'email' ? `已安排，確認信會寄到 ${c.contact}` : '已安排，請透過 LINE 告知對方' }); },
      onError: (er) => toast({ text: errText(er), kind: 'error' }),
    });
  };
  return (
    <form className="stack g3" onSubmit={submit}>
      <div className="row" style={{ gap: 8 }}>
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor={`cs-d-${c.id}`}>日期</label>
          <input id={`cs-d-${c.id}`} className="input" type="date" required min={studioToday()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor={`cs-t-${c.id}`}>時間（台北）</label>
          <input id={`cs-t-${c.id}`} className="input" type="time" required step={900} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`cs-n-${c.id}`}>備註（選填）</label>
        <input id={`cs-n-${c.id}`} className="input" maxLength={200} aria-describedby={`cs-h-${c.id}`} placeholder="例如：https://meet.google.com/abc-defg-hij" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </div>
      <p id={`cs-h-${c.id}`} className="caption">
        {c.contactType === 'email' ? `新增或更改時間、備註後，會寄出「諮詢時間確認」到 ${c.contact}。填入 Google Meet 連結後，確認信會附上加入視訊按鈕。` : '對方留的是 LINE，系統不會自動通知，請自行傳訊息。'}
      </p>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn ghost sm" onClick={close}>取消</button>
        <SaveButton size="sm" status={schedule.status} disabled={!ok} />
      </div>
    </form>
  );
}
