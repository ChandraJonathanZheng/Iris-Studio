// 固定時間 for the in-browser mock API. Same rules as server/IrisStudio.Api/Services/BookingService.Fixed.cs.
import { addDays, studioToday, weekday } from '../lib/date';
import { overlaps, slotTimesFor, toMin } from '../lib/availability';
import type { FixedDayOptions, FixedPreview } from '../lib/types';
import { STUDIO, availability, db, lessonStart, newId, type MLesson, type MUser } from './db';

const PLAN_WEEKS = 26;
const OPTION_WEEKS = 8;
const farEnough = (date: string, time: string) => lessonStart({ date, time }) - Date.now() >= STUDIO.cancelHours * 36e5;

function firstDate(wd: number, time: string, after?: string): string {
  let d = after ? addDays(after, 1) : studioToday();
  while (weekday(d) !== wd || !farEnough(d, time)) d = addDays(d, 1);
  return d;
}

function taken(date: string, time: string, ignore: Set<string>) {
  const { lessonMinutes, gapMinutes } = availability.settings;
  return db.lessons.some((l) => l.date === date && l.status === 'Booked' && !ignore.has(l.id)
    && overlaps(time, lessonMinutes, { time: l.time, minutes: l.minutes ?? 60 }, gapMinutes));
}

/** Upcoming fixed lessons; Movable = at least cancelHours away and without a 課堂筆記. */
export function fixedLessons(u: MUser) {
  const mine = db.lessons.filter((l) => l.studentId === u.id && l.fixed && l.status === 'Booked' && lessonStart(l) > Date.now())
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const movable = mine.filter((l) => farEnough(l.date, l.time) && !db.notes.some((n) => n.lessonId === l.id));
  return { mine, movable };
}

function plan(wd: number, time: string, count: number, ignore = new Set<string>(), after?: string) {
  const lessons: { date: string; time: string }[] = [];
  const skipped: FixedPreview['skipped'] = [];
  let d = firstDate(wd, time, after);
  for (let w = 0; w < PLAN_WEEKS && lessons.length < count; w++, d = addDays(d, 7)) {
    if (!slotTimesFor(availability, d).includes(time)) skipped.push({ date: d, reason: 'closed' });
    else if (taken(d, time, ignore)) skipped.push({ date: d, reason: 'taken' });
    else lessons.push({ date: d, time });
  }
  return { lessons, skipped, short: Math.max(0, count - lessons.length) };
}

export function fixedOptions(u: MUser): FixedDayOptions[] {
  const ignore = new Set(fixedLessons(u).movable.map((l) => l.id));
  return [0, 1, 2, 3, 4, 5, 6].map((wd) => {
    const first = firstDate(wd, '00:00');
    const weeks = Array.from({ length: OPTION_WEEKS }, (_, i) => addDays(first, i * 7));
    const times = [...new Set(weeks.flatMap((w) => slotTimesFor(availability, w)))].sort((a, b) => toMin(a) - toMin(b));
    return {
      weekday: wd,
      times: times.map((t) => {
        const open = weeks.filter((w) => slotTimesFor(availability, w).includes(t) && farEnough(w, t));
        return { time: t, freeWeeks: open.filter((w) => !taken(w, t, ignore)).length, weeks: open.length };
      }).filter((x) => x.weeks > 0),
    };
  });
}

export function fixedPreview(u: MUser, wd: number, time: string): FixedPreview {
  const { mine, movable } = fixedLessons(u);
  const credits = u.credits + movable.length;
  const p = plan(wd, time, credits, new Set(movable.map((l) => l.id)));
  return { ...p, kept: mine.filter((l) => !movable.includes(l)).map(({ date, time: t }) => ({ date, time: t })), credits };
}

export function releaseFixed(u: MUser, lessons: MLesson[]) {
  db.lessons = db.lessons.filter((l) => !lessons.includes(l));
  u.credits += lessons.length;
}

export function bookFixed(u: MUser, dates: { date: string; time: string }[], fromPayment?: string): MLesson[] {
  const added: MLesson[] = dates.map((d) => ({
    id: newId(), studentId: u.id, date: d.date, time: d.time, status: 'Booked', type: u.classType ?? 'private',
    minutes: availability.settings.lessonMinutes, fixed: true, fromPayment,
  }));
  db.lessons.push(...added);
  u.credits -= added.length;
  return added;
}

export function setFixed(u: MUser, wd: number, time: string) {
  releaseFixed(u, fixedLessons(u).movable);
  u.fixedSlot = { weekday: wd, time, since: studioToday() };
  const p = plan(wd, time, u.credits);
  return { booked: bookFixed(u, p.lessons).length, skipped: p.skipped, creditsLeft: u.credits, fixedSlot: u.fixedSlot };
}

/** New credits go after the last fixed lesson (never before notBefore, so a cancelled slot isn't simply rebooked). */
export function extendFixed(u: MUser, fromPayment?: string, notBefore?: string): MLesson[] {
  if (!u.fixedSlot || u.credits <= 0) return [];
  const last = [fixedLessons(u).mine.at(-1)?.date, notBefore].filter(Boolean).sort().at(-1);
  return bookFixed(u, plan(u.fixedSlot.weekday, u.fixedSlot.time, u.credits, undefined, last).lessons, fromPayment);
}
