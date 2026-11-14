// 老師首頁 blocks (UI-SYNC §4.5): 今天的課 timeline and 最近付款記錄.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';
import { LessonNoteDialog } from './LessonNoteDialog';
import { BlurImage } from './ui';
import { CLASS_TYPE_LABEL, fmtDuration, fmtStampMin, initialOf, LESSON_TYPE_LABEL } from '../lib/date';
import type { Lesson, Payment, StudentSummary } from '../lib/types';

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
/** minutes since midnight in Taipei (the studio's clock, not the device's) */
const taipeiNowMin = () => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date());
  const v = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return (v('hour') % 24) * 60 + v('minute') + v('second') / 60;
};

/* ---------- 今天的課 — vertical timeline with a now-line ---------- */
/**
 * One vertical line, a dot per class, and a "now" marker that slides down between classes in proportion to the time.
 * The 課堂筆記 notebook sits before the status once the class has started (the now-line reached it) and stays.
 */
export function TodayTimeline({ lessons }: { lessons: Lesson[] }) {
  const list = [...lessons].sort((a, b) => a.time.localeCompare(b.time));
  const [now, setNow] = useState(taipeiNowMin);
  useEffect(() => { const t = window.setInterval(() => setNow(taipeiNowMin()), 20_000); return () => window.clearInterval(t); }, []);
  const box = useRef<HTMLDivElement>(null);
  const [noteFor, setNoteFor] = useState<Lesson | null>(null);
  const [nowY, setNowY] = useState<number | null>(null);

  const start = (l: Lesson) => toMin(l.time);
  const end = (l: Lesson) => toMin(l.time) + l.minutes;
  const started = (l: Lesson) => l.status === 'Attended' || now >= start(l);
  const running = (l: Lesson) => l.status !== 'Attended' && now >= start(l) && now < end(l);
  const nextId = list.find((l) => !started(l))?.id;

  // place the now-line between the dots of the class before and after "now"
  useLayoutEffect(() => {
    const el = box.current; if (!el || !list.length) return;
    const place = () => {
      const top = el.getBoundingClientRect().top;
      const ys = [...el.querySelectorAll<HTMLElement>('.tl-dot')].map((d) => { const r = d.getBoundingClientRect(); return r.top + r.height / 2 - top; });
      const H = el.clientHeight, last = list.length - 1;
      let y: number;
      if (now <= start(list[0])) y = Math.max(8, ys[0] - 30 * Math.min(1, (start(list[0]) - now) / 60));
      else {
        y = Math.min(H - 8, ys[last] + 30 * Math.min(1, (now - start(list[last])) / 60));
        for (let i = 0; i < last; i++) {
          if (now < start(list[i + 1])) { const k = (now - start(list[i])) / Math.max(1, start(list[i + 1]) - start(list[i])); y = ys[i] + (ys[i + 1] - ys[i]) * k; break; }
        }
      }
      setNowY(y);
    };
    place();
    const ro = new ResizeObserver(place); ro.observe(el);
    return () => ro.disconnect();
  }, [now, lessons]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="tl" ref={box}>
      <span className="tl-line" aria-hidden="true" />
      {nowY !== null && <span className="tl-now" style={{ top: nowY }} aria-hidden="true" />}
      <ol className="tl-list" aria-label="今天的課時間軸">
        {list.map((l) => {
          const isRunning = running(l), done = started(l) && !isRunning;
          const state = isRunning ? '上課中' : done ? '已上過' : l.id === nextId ? '下一堂' : l.change ? '改時間中' : '已預約';
          return (
            <li key={l.id} className={`tl-row${done ? ' is-done' : isRunning ? ' is-live' : ' is-todo'}${l.id === nextId ? ' is-next' : ''}`}
              aria-current={isRunning ? 'time' : undefined}>
              <span className="tl-dot" aria-hidden="true" />
              <time className="tl-time">{l.time}</time>
              <div className="tl-body">
                <p className="tl-name">{l.studentName}</p>
                <p className="tl-meta">{fmtDuration(l.minutes)} · {LESSON_TYPE_LABEL[l.type]}</p>
              </div>
              {started(l) || l.noteKind ? <NoteButton l={l} label={`${l.studentName} ${l.time}`} onOpen={() => setNoteFor(l)} />
                : <span className="tl-note-ph" aria-hidden="true" />}
              <span className="tl-state"><span className="sr-only">狀態：</span>{state}</span>
            </li>
          );
        })}
      </ol>
      {noteFor && <LessonNoteDialog lesson={noteFor} onClose={() => setNoteFor(null)} />}
    </div>
  );
}

/** Notebook icon button: filled + dot when the lesson already has a note. 44 × 44 hit area. */
export function NoteButton({ l, label, onOpen }: { l: Lesson; label: string; onOpen: () => void }) {
  return (
    <button type="button" className={`tl-note${l.noteKind ? ' has-note' : ''}`} onClick={onOpen}
      aria-label={`${label} 的課堂筆記${l.noteKind ? '（已有筆記）' : ''}`}>
      <Icon name="notebook" size={20} weight={l.noteKind ? 'fill' : 'regular'} />
      {l.noteKind && <span className="tl-note-dot" aria-hidden="true" />}
    </button>
  );
}

/* ---------- 最近付款記錄 ---------- */
export function RecentPayments({ payments, students }: { payments: Payment[]; students: StudentSummary[] }) {
  const latest = [...payments].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)).slice(0, 3);
  const byId = new Map(students.map((s) => [s.id, s]));
  const [open, setOpen] = useState<Payment | null>(null);
  const kind = (p: Payment) => {
    const s = byId.get(p.studentId);
    return p.trial || s?.status === 'Pending' ? '新學生' : s ? CLASS_TYPE_LABEL[s.classType] : '一對一';
  };
  if (!latest.length) return <p className="caption">還沒有付款記錄。</p>;
  return (
    <>
      <ul className="rp-list">
        {latest.map((p) => {
          return (
            <li key={p.id} className="rp-row">
              <span className="avatar rp-av" aria-hidden="true">{initialOf(p.studentName)}</span>
              <span className="rp-who"><b className="rp-name">{p.studentName}</b><span className="rp-kind">{kind(p)}</span></span>
              <span className="rp-right">
                <time className="rp-at" dateTime={p.uploadedAt}>{fmtStampMin(p.uploadedAt)}</time>
                <button type="button" className="rq-link rp-view" aria-haspopup="dialog" aria-label={`查看 ${p.studentName} 的收據`} onClick={() => setOpen(p)}>查看收據</button>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="rp-foot"><Link to="/teacher/payments" className="rp-all" viewTransition>查看所有付款記錄 <span aria-hidden="true">›</span></Link></div>
      {open && <ReceiptPopup p={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Read-only receipt pop-up (centred modal; ✕ / Esc / backdrop close; focus returns to 查看收據). */
function ReceiptPopup({ p, onClose }: { p: Payment; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    d.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);
  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} className="rcpt" aria-labelledby={`rp-t-${p.id}`} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="rcpt-box">
        <header className="rcpt-head">
          <div>
            <h2 id={`rp-t-${p.id}`}>{p.studentName} 的收據</h2>
            <p>{fmtStampMin(p.uploadedAt)} 上傳</p>
          </div>
          <button className="rcpt-x" aria-label="關閉" onClick={close}><Icon name="x" size={20} /></button>
        </header>
        <div className="rcpt-img">
          {p.receiptUrl
            ? <BlurImage src={p.receiptUrl} lqip={p.lqip} alt={`${p.studentName} 上傳的轉帳截圖`} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            : <div className="rcpt-none"><Icon name="image" size={40} /><span>（示範資料沒有圖片）</span></div>}
        </div>
      </div>
    </dialog>
  );
}
