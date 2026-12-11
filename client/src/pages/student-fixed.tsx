// 固定時間 (fixed weekly slot) — the "固定時間" tab of /app/book. Rebuilt from the 7 Dec demo (docs/demo/reference).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { addDays, fmtFixedSlot, fmtSlotSpaced, studioToday, WD } from '../lib/date';
import { useFixedOptions, useFixedPreview, useFixedSlot, useLessons, useStudio } from '../lib/queries';
import type { FixedPick, FixedPreview, FixedSlot, Lesson, Me } from '../lib/types';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { ErrorCard, ListSkeleton } from '../components/ui';

/** Monday first, Sunday last (the order students think in). */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_MS = 24 * 3_600_000;
const startsAt = (l: { date: string; time: string }) => new Date(`${l.date}T${l.time}:00+08:00`).getTime();

export function FixedSchedule({ me }: { me: Me }) {
  const [picking, setPicking] = useState(!me.fixedSlot);
  useEffect(() => { if (!me.fixedSlot) setPicking(true); }, [me.fixedSlot]);
  return me.fixedSlot && !picking
    ? <FixedNow me={me} slot={me.fixedSlot} onChange={() => setPicking(true)} />
    : <FixedPicker me={me} change={!!me.fixedSlot} onDone={() => setPicking(false)} />;
}

function FixedPicker({ me, change, onDone }: { me: Me; change: boolean; onDone: () => void }) {
  const options = useFixedOptions();
  const { save } = useFixedSlot();
  const toast = useToast();
  const [day, setDay] = useState<number | null>(change ? me.fixedSlot!.weekday : null);
  const [time, setTime] = useState<string | null>(null);
  const pick: FixedPick | null = day != null && time ? { weekday: day, time } : null;
  const preview = useFixedPreview(pick);
  const same = change && pick && pick.weekday === me.fixedSlot!.weekday && pick.time === me.fixedSlot!.time;
  const dayOptions = options.data?.find((o) => o.weekday === day);
  const submit = () => pick && save.mutate(pick, {
    onSuccess: (r) => {
      toast({ text: r.booked ? `已固定在每週${WD[pick.weekday]} ${pick.time}，排入 ${r.booked} 堂` : `已固定在每週${WD[pick.weekday]} ${pick.time}，買新堂數後會自動排課` });
      onDone();
    },
  });

  if (options.isPending) return <section className="card"><ListSkeleton rows={3} /></section>;
  if (options.isError) return <ErrorCard error={options.error} retry={options.refetch} />;
  return (
    <div className="split fx">
      <section className="card fx-pick" aria-labelledby="fx-h">
        <p className="overline">{change ? '換固定時間' : '固定時間'}</p>
        <h2 className="fx-h" id="fx-h">{change ? '換到新的每週時間' : '每週同一個時間上課'}</h2>
        <p className="fx-lead">{change ? '還沒上的固定課（24 小時以後的）會一起搬到新時間。' : `選好星期和時間，系統會把你的 ${me.credits} 堂自動排好；之後買新堂數，也會自動接著排。`}</p>
        <fieldset className="fx-set">
          <legend><span className="fx-n">1</span>選星期</legend>
          <div className="fx-days" role="radiogroup" aria-label="星期">
            {WEEK_ORDER.map((w) => {
              const o = options.data.find((x) => x.weekday === w);
              const closed = !o || o.times.length === 0;
              return (
                <button key={w} type="button" role="radio" aria-checked={day === w} disabled={closed} className="fx-day"
                  aria-label={closed ? `星期${WD[w]}，Iris 休息` : `星期${WD[w]}`} onClick={() => { setDay(w); setTime(null); }}>
                  <span className="fx-day-w">{WD[w]}</span>
                  {closed && <span className="fx-day-s">休息</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset className="fx-set" disabled={day == null}>
          <legend><span className="fx-n">2</span>選時間</legend>
          {day == null || !dayOptions ? <p className="caption">先選星期。</p> : (
            <div className="fx-times" role="radiogroup" aria-label={`星期${WD[day]}的時間`}>
              {dayOptions.times.map((t) => {
                const full = t.freeWeeks === 0;
                const current = change && me.fixedSlot!.weekday === day && me.fixedSlot!.time === t.time;
                return (
                  <button key={t.time} type="button" role="radio" aria-checked={time === t.time} disabled={full || current} className="fx-time" onClick={() => setTime(t.time)}>
                    <span className="fx-time-t">{t.time}</span>
                    <span className="fx-time-s">{current ? '目前的時間' : full ? '都被預約了' : t.freeWeeks === t.weeks ? '每週都可以' : `${t.weeks} 週有 ${t.freeWeeks} 週可以`}</span>
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>
      </section>
      <div className="stack g4">
        <section className={`card fx-sum${pick ? ' is-ready' : ''}`} aria-live="polite" aria-labelledby="fx-sum-h">
          <p className="overline" id="fx-sum-h">排課預覽</p>
          {pick
            ? preview.isPending ? <ListSkeleton rows={3} /> : preview.isError ? <ErrorCard error={preview.error} retry={preview.refetch} /> : <PreviewList pick={pick} p={preview.data} />
            : <p className="caption">{day == null ? '選好星期和時間，這裡會列出每一堂課的日期。' : '再選一個時間。'}</p>}
        </section>
        <div className="notice quiet"><Icon name="info" /><span>每堂課都可以在上課 <b>24 小時前</b>改時間或取消，堂數會退回並自動排到最後一週。</span></div>
        {save.isError && <div className="notice error" role="alert"><Icon name="info" /><span>{save.error.message}</span></div>}
        <div className="sticky-cta fx-cta">
          {change && <button type="button" className="btn secondary" onClick={onDone} disabled={save.isPending}>取消</button>}
          <button type="button" className="btn primary block" disabled={!pick || !!same || save.isPending || preview.isPending} onClick={submit}>
            <Icon name="repeat" size={18} />
            {save.isPending ? '排課中…' : pick ? (change ? `換到每週${WD[pick.weekday]} ${pick.time}` : '開始固定上課') : '請選擇星期和時間'}
          </button>
        </div>
      </div>
    </div>
  );
}

function PreviewList({ pick, p }: { pick: FixedPick; p: FixedPreview }) {
  const rows = useMemo(() => [
    ...p.lessons.map((l) => ({ date: l.date, kind: 'book' as const })),
    ...p.skipped.map((s) => ({ date: s.date, kind: s.reason })),
  ].sort((a, b) => a.date.localeCompare(b.date)), [p]);
  const first = p.lessons[0];
  const last = p.lessons.at(-1);
  return (
    <>
      <p className="fx-when"><Icon name="repeat" size={20} />每週{WD[pick.weekday]} {pick.time}</p>
      {p.credits === 0
        ? <p className="fx-meta">目前沒有堂數。先設定好，<b>買新堂數後會自動排進來</b>。</p>
        : <p className="fx-meta">會排入 <b>{p.lessons.length}</b> 堂{first && last && <> · {first.date.slice(5)} 到 {last.date.slice(5)}</>}</p>}
      {rows.length > 0 && (
        <ol className="fx-list">
          {rows.map((r) => (
            <li key={r.date} className={`fx-row ${r.kind}`}>
              <span className="fx-row-d">{fmtSlotSpaced(r.date, pick.time)}</span>
              <span className="fx-row-s">{r.kind === 'book' ? '排入' : r.kind === 'closed' ? 'Iris 休息，跳過' : '已有人預約，跳過'}</span>
            </li>
          ))}
        </ol>
      )}
      {p.kept.length > 0 && (
        <div className="fx-kept">
          <p className="fx-kept-h">不到 24 小時，維持原時間</p>
          <ul>{p.kept.map((k) => <li key={k.date + k.time}>{fmtSlotSpaced(k.date, k.time)}</li>)}</ul>
        </div>
      )}
      {p.short > 0 && <div className="notice quiet"><Icon name="info" /><span>還有 <b>{p.short}</b> 堂在半年內排不到這個時間，會留著讓你自己預約。</span></div>}
    </>
  );
}

function FixedNow({ me, slot, onChange }: { me: Me; slot: FixedSlot; onChange: () => void }) {
  const today = studioToday();
  const lessons = useLessons('student', today, addDays(today, 189));
  const studio = useStudio();
  const [stopping, setStopping] = useState(false);
  const upcoming = (lessons.data ?? []).filter((l) => l.status === 'Booked' && startsAt(l) > Date.now());
  const fixed = upcoming.filter((l) => l.fixed).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const others = upcoming.filter((l) => !l.fixed).length;
  const cancelHours = studio.data?.cancelHours ?? 24;
  return (
    <div className="split fx">
      <section className="card fx-now" aria-labelledby="fx-now-h">
        <p className="overline">我的固定時間</p>
        <h2 className="fx-now-t" id="fx-now-h"><span className="fx-now-ic" aria-hidden="true"><Icon name="repeat" size={22} /></span>{fmtFixedSlot(slot)}</h2>
        <p className="fx-now-sub">自 {slot.since.slice(5)} 起 · 買新堂數後會自動排在這個時間</p>
        <dl className="fx-stats">
          <div><dt>已排好</dt><dd>{fixed.length}<small> 堂</small></dd></div>
          <div><dt>還沒排</dt><dd>{me.credits}<small> 堂</small></dd></div>
          {others > 0 && <div><dt>另外預約</dt><dd>{others}<small> 堂</small></dd></div>}
        </dl>
        {me.credits > 0 && <p className="fx-note">有 {me.credits} 堂在半年內排不到這個時間，可以<Link to="/app/book?mode=free">自己預約</Link>。</p>}
        <div className="fx-now-act">
          <button type="button" className="btn secondary" onClick={onChange}><Icon name="reschedule" size={18} />換固定時間</button>
          <button type="button" className="btn ghost" onClick={() => setStopping(true)}>改回自由預約</button>
        </div>
      </section>
      <section className="card fx-booked" aria-labelledby="fx-b-h">
        <p className="overline" id="fx-b-h">已排好的固定課</p>
        {lessons.isPending ? <ListSkeleton rows={4} /> : lessons.isError ? <ErrorCard error={lessons.error} retry={lessons.refetch} /> : fixed.length === 0 ? (
          <p className="caption">還沒有排好的課。{me.credits === 0 && <>買新堂數後，會自動排在{fmtFixedSlot(slot)}。 <Link to="/app/quota#pay">購買堂數</Link></>}</p>
        ) : (
          <ol className="fx-blist">
            {fixed.map((l) => <FixedRow key={l.id} l={l} locked={startsAt(l) - Date.now() < cancelHours * 3_600_000} />)}
          </ol>
        )}
      </section>
      {stopping && <StopDialog count={fixed.filter((l) => startsAt(l) - Date.now() >= DAY_MS).length} slot={slot} onClose={() => setStopping(false)} />}
    </div>
  );
}

function FixedRow({ l, locked }: { l: Lesson; locked: boolean }) {
  return (
    <li className="fx-b">
      <span className="fx-b-d">{fmtSlotSpaced(l.date, l.time)}</span>
      {l.change ? <span className="fx-b-s">改時間申請中</span>
        : locked ? <span className="fx-b-s">不到 24 小時，無法更改</span>
        : (
          <span className="fx-b-a">
            <Link to={`/app/lessons/${l.id}/move`} className="fx-b-link">改時間</Link>
            <Link to={`/app/lessons/${l.id}/cancel`} className="fx-b-link danger">取消</Link>
          </span>
        )}
    </li>
  );
}

/** 改回自由預約: keep the booked lessons as ordinary bookings, or release the ones ≥ 24 h away. */
function StopDialog({ count, slot, onClose }: { count: number; slot: FixedSlot; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { clear } = useFixedSlot();
  const toast = useToast();
  const navigate = useNavigate();
  const [release, setRelease] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
    document.documentElement.classList.add('modal-open');
    return () => document.documentElement.classList.remove('modal-open');
  }, []);
  const close = () => ref.current?.close();
  const confirm = () => clear.mutate(release, {
    onSuccess: (r) => {
      toast({ text: r.released ? `已改回自由預約，退回 ${r.released} 堂` : '已改回自由預約，排好的課都保留' });
      close();
      navigate('/app/book?mode=free', { replace: true });
    },
  });
  return (
    <dialog ref={ref} className="rcpt fx-stop" aria-labelledby="fx-stop-t" onClose={onClose}
      onCancel={(e) => { if (clear.isPending) e.preventDefault(); }}
      onClick={(e) => { if (e.target === e.currentTarget && !clear.isPending) close(); }}>
      <div className="rcpt-box">
        <h2 id="fx-stop-t" className="rpt-h">改回自由預約？</h2>
        <p className="rpt-when">目前：{fmtFixedSlot(slot)}</p>
        <fieldset className="fx-choice">
          <legend className="sr-only">已排好的課要怎麼處理</legend>
          <label className={`fx-opt${release ? '' : ' on'}`}>
            <input type="radio" name="fx-rel" checked={!release} onChange={() => setRelease(false)} />
            <span><b>保留已排好的課</b><small>它們會變成一般預約，之後自己管理。</small></span>
          </label>
          <label className={`fx-opt${release ? ' on' : ''}`}>
            <input type="radio" name="fx-rel" checked={release} onChange={() => setRelease(true)} disabled={count === 0} />
            <span><b>取消還沒上的固定課，退回 {count} 堂</b><small>只會取消 24 小時以後的課。</small></span>
          </label>
        </fieldset>
        {clear.isError && <div className="notice error" role="alert"><Icon name="info" /><span>{clear.error.message}</span></div>}
        <div className="rpt-actions">
          <button type="button" className="btn secondary" disabled={clear.isPending} onClick={close}>返回</button>
          <button type="button" className="btn primary" disabled={clear.isPending} onClick={confirm}>{clear.isPending ? '處理中…' : '改回自由預約'}</button>
        </div>
      </div>
    </dialog>
  );
}
