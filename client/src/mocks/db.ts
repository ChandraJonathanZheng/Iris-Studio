// In-memory stand-in for the .NET API, used by `npm run dev:mock` and the e2e tests.
// It follows the same business rules as server/IrisStudio.Api/Services/BookingService.cs,
// so the UI can be built and tested before the backend runs.
import { addDays, studioNowTime, studioToday, weekday } from '../lib/date';
import { overlaps, rangesFor, slotTimesFor } from '../lib/availability';
import type { AlertItem, AlertKind, Availability, FixedSlot, Lesson, Payment, StudioInfo } from '../lib/types';

/** Iris's availability (可預約時段). Default: Mon–Sat 09:30–12:30 + 14:00–20:30, Sunday off. */
const weekdayRanges = [{ start: '09:30', end: '12:30' }, { start: '14:00', end: '20:30' }];
export const availability: Availability = {
  settings: { lessonMinutes: 60, gapMinutes: 30, advanceDays: 30 },
  weekly: [0, 1, 2, 3, 4, 5, 6].map((w) => ({ weekday: w, enabled: w !== 0, ranges: w === 0 ? [] : weekdayRanges.map((r) => ({ ...r })) })),
  overrides: [],
};

export const STUDIO: Omit<StudioInfo, 'lessonMinutes' | 'teacher'> = {
  cancelHours: 24,
  moveHours: 12,
  reportDays: 7,
  cancelFee: 500,
  packages: [{ size: 1, price: 1500, trial: true }, { size: 4, price: 3200 }, { size: 8, price: 6200 }],
  // Real bank details come from a local, git-ignored env file (.env.proto.local), never from the public repo.
  bank: {
    name: import.meta.env.VITE_BANK_NAME || '[銀行名稱]',
    account: import.meta.env.VITE_BANK_ACCOUNT || '[帳號]',
    holder: import.meta.env.VITE_BANK_HOLDER || '[戶名]',
  },
};

export interface MUser {
  id: string; name: string; role: 'Student' | 'Teacher'; status: 'Pending' | 'Active';
  email: string | null; password?: string; phone: string | null; lineId: string | null; lineLinked: boolean;
  voiceType: string | null; goal: string | null; grade: string | null;
  credits: number; packageSize: number; createdAt: string; declined?: boolean; consultationCompleted?: boolean; classType?: 'private' | 'group' | 'trial';
  // teacher profile (教師個人資料)
  avatarUrl?: string | null; emailVerified?: boolean; lineIdPublic?: boolean;
  // email preferences (undefined = on, like the server default)
  emailUpdates?: boolean; emailReminders?: boolean;
  teacherStatus?: 'normal' | 'vacation' | 'noNewStudents' | 'custom'; statusLabel?: string | null; statusMessage?: string | null;
  /** 固定時間 */
  fixedSlot?: FixedSlot | null;
  praise?: string | null; praiseAt?: string | null;
}
export interface MChange { id: string; lessonId: string; toDate: string; toTime: string; reason: string; status: 'Open' | 'Approved' | 'Declined' | 'Withdrawn'; decidedAt?: number; prev?: { date: string; time: string }; by?: 'student' | 'teacher'; createdAt?: number }
export interface MLesson { id: string; studentId: string; date: string; time: string; status: 'Booked' | 'Attended' | 'Cancelled'; type?: 'private' | 'group' | 'trial'; minutes?: number; cancelledAt?: number; refunded?: boolean; byTeacher?: boolean; byReport?: boolean;
  /** 固定時間 lesson; fromPayment = booked when that payment was confirmed; replacedBy = rebooked in its place on cancel */
  fixed?: boolean; fromPayment?: string; replacedBy?: string }
/** 課堂筆記 (teacher-only), one per lesson. The mock keeps the picked screenshot as an object URL. */
export interface MNote { lessonId: string; studentId: string; kind: 'text' | 'image'; html: string | null; imageUrl: string | null; fileName: string | null; width: number | null; height: number | null; updatedAt: string }
/** 回報: the student asks Iris to cancel a lesson that was counted as attended. */
export interface MReport { id: string; lessonId: string; studentId: string; reason: string | null; status: 'Open' | 'Approved' | 'Declined' | 'Withdrawn'; message: string | null; waived: boolean; createdAt: string; decidedAt?: number }
/** 取消費 from an approved 回報: Unpaid → Billed (on the next receipt) → Paid. */
export interface MFee { id: string; reportId: string; lessonId: string; studentId: string; amount: number; status: 'Unpaid' | 'Billed' | 'Paid'; paymentId: string | null; createdAt: string }
export interface MAlert extends AlertItem { userId: string; sendAfter: number; source?: string }
export interface MPayment extends Omit<Payment, 'studentName' | 'feeAmount' | 'packageAmount'> { decidedAt?: number; feeIds?: string[] }
export interface MConsent { id: string; userId: string; kind: 'terms' | 'privacy' | 'media' | 'marketing' | 'guardian'; granted: boolean; version: string; scope: string; source: 'register' | 'profile' | 'request'; at: string; guardian?: { name: string; relation: string; contact: string } }
/** 精彩片段. deletedAt = soft delete (row stays so 復原 works), like InstagramReel on the server. */
export interface MReel { id: string; url: string; shortcode: string; thumbnailUrl: string; lqip: string | null; sortOrder: number; updatedAt: string; createdAt: number; deletedAt?: number }
export interface MPrivacyRequest { id: string; name: string; contact: string; type: 'access' | 'copy' | 'correct' | 'stop' | 'delete' | 'withdraw'; detail: string; status: 'open' | 'done'; createdAt: string; handledAt: string | null; note: string | null }
export interface MConsult { id: string; name: string; contactType: 'line' | 'email'; contact: string; preferredTime: 'weekdayDay' | 'weekdayEvening' | 'weekend' | 'any'; topic: string; createdAt: string; contacted: boolean; scheduledDate?: string | null; scheduledTime?: string | null; scheduleNote?: string | null }

const id = () => crypto.randomUUID();
const today = studioToday();
const iso = (n: number) => addDays(today, n);
const nextOpen = (n: number) => { let d = iso(n); while (rangesFor(availability, d).length === 0) d = addDays(d, 1); return d; };
const nowIso = () => new Date().toISOString();

export const UNDO_MS = 30_000;
export const ALERT_DELAY_MS = 10_000;

/** The 7 Dec demo's sample receipt: a transfer-success screen with the amount, time and the student's name. */
function demoReceipt(amount: number, name: string, uploadedAt: string): string {
  // sv-SE formats as "2026-12-11 04:03:32"; the bank screen uses slashes
  const at = new Date(uploadedAt).toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' }).replace(/-/g, '/');
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960" viewBox="0 0 540 960"><rect width="540" height="960" fill="#F4F6F8"/><rect width="540" height="120" fill="#1F5FAD"/><text x="270" y="74" font-family="sans-serif" font-size="30" fill="#fff" text-anchor="middle" font-weight="700">轉帳成功</text><circle cx="270" cy="230" r="54" fill="#2E9D5B"/><path d="M243 231l19 19 36-38" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="270" y="352" font-family="sans-serif" font-size="56" fill="#1B2430" text-anchor="middle" font-weight="700">NT$ ${amount.toLocaleString('en-US')}</text><rect x="40" y="410" width="460" height="330" rx="18" fill="#fff"/><g font-family="sans-serif" font-size="24" fill="#5B6573"><text x="70" y="470">轉出帳號</text><text x="70" y="540">轉入帳號</text><text x="70" y="610">交易時間</text><text x="70" y="680">備註</text></g><g font-family="sans-serif" font-size="24" fill="#1B2430" text-anchor="end"><text x="470" y="470">***-***-12345</text><text x="470" y="540">Iris Studio</text><text x="470" y="610">${at}</text><text x="470" y="680">${esc(name)} 學費</text></g><text x="270" y="820" font-family="sans-serif" font-size="20" fill="#9AA3AE" text-anchor="middle">示範用收據圖片</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function seed() {
  const users: MUser[] = [
    { id: 't1', name: 'Iris', role: 'Teacher', status: 'Active', email: 'iris@studio.local', password: 'change-me-now', phone: null, lineId: 'iris.voice', lineLinked: false, voiceType: null, goal: null, grade: null, credits: 0, packageSize: 0, createdAt: nowIso(),
      emailVerified: true, lineIdPublic: true, teacherStatus: 'normal', statusLabel: null, statusMessage: null, avatarUrl: null },
    { id: 's1', name: '王小明', role: 'Student', status: 'Active', email: 'xiaoming@demo.local', password: 'demo1234', phone: '0912-345-678', lineId: 'xiaoming_w', lineLinked: true, voiceType: '男高音', goal: '想在年底婚禮上唱一首歌，高音更穩定。', grade: 'Grade 4', credits: 5, packageSize: 8, createdAt: nowIso(),
      praise: '這個月換聲區真的順很多，高音也越來越穩了！婚禮那首歌一定沒問題', praiseAt: new Date(Date.now() - 2 * 864e5).toISOString() },
    { id: 's2', name: '林佳穎', role: 'Student', status: 'Active', email: 'jiaying@demo.local', password: 'demo1234', phone: null, lineId: 'jiaying', lineLinked: true, voiceType: '女高音', goal: null, grade: 'Grade 2', credits: 3, packageSize: 4, createdAt: nowIso() },
    { id: 's3', classType: 'group', name: '陳雅婷', role: 'Student', status: 'Active', email: 'yating@demo.local', password: 'demo1234', phone: null, lineId: 'yating', lineLinked: true, voiceType: '女中音', goal: null, grade: 'Grade 3', credits: 1, packageSize: 4, createdAt: nowIso() },
    { id: 's4', name: '張家豪', role: 'Student', status: 'Active', email: 'jiahao@demo.local', password: 'demo1234', phone: null, lineId: 'jiahao', lineLinked: true, voiceType: '男中音', goal: null, grade: 'Grade 5', credits: 5, packageSize: 8, createdAt: nowIso() },
    { id: 's5', name: '李思涵', role: 'Student', status: 'Active', email: 'sihan@demo.local', password: 'demo1234', phone: null, lineId: 'sihan', lineLinked: true, voiceType: '女高音', goal: null, grade: 'Grade 1', credits: 0, packageSize: 4, createdAt: nowIso() },
    { id: 's6', classType: 'trial', name: '吳詠晴', role: 'Student', status: 'Pending', email: 'yongqing@demo.local', password: 'demo1234', phone: null, lineId: 'yongqing', lineLinked: true, voiceType: null, goal: null, grade: null, credits: 0, packageSize: 0, createdAt: nowIso() },
  ];
  const t2 = nextOpen(2), t7 = nextOpen(7), t3 = nextOpen(3), t5 = nextOpen(5);
  const lessons: MLesson[] = [
    { id: 'l1', studentId: 's1', date: iso(-2), time: '14:00', status: 'Attended' },
    { id: 'l20', studentId: 's2', date: iso(-1), time: '16:00', status: 'Attended' }, // 林佳穎 reported this one (demo 回報)
    { id: 'l2', studentId: 's1', date: t2, time: '17:00', status: 'Booked' },
    { id: 'l3', studentId: 's1', date: t7, time: '11:00', status: 'Booked' },
    { id: 'l4', studentId: 's2', date: today, time: '09:30', status: weekday(today) === 0 ? 'Booked' : 'Attended' },
    { id: 'l5', studentId: 's3', date: today, time: '14:00', status: 'Booked' },
    { id: 'l6', studentId: 's4', date: today, time: '17:00', status: 'Booked' },
    { id: 'l7', studentId: 's3', date: t3, time: '11:00', status: 'Booked' },
    { id: 'l8', studentId: 's2', date: t5, time: '14:00', status: 'Booked', type: 'trial' },
    { id: 'l9', studentId: 's4', date: today, time: '18:30', status: 'Booked', type: 'group' }, // evening class so the home screen shows a 下一堂 in the demo
    { id: 'l10', studentId: 's1', date: nextOpen(10), time: '11:00', status: 'Booked' }, // Iris proposed another time for this one (demo)
  ];
  // fill a few slots so the "full" states are visible
  const fill: [number, string[] | 'all'][] = [[1, ['09:30', '14:00']], [3, ['11:00', '15:30']], [4, 'all'], [6, ['17:00']], [8, ['11:00', '14:00', '17:00']]];
  fill.forEach(([n, which], i) => {
    const d = nextOpen(n);
    const times = which === 'all' ? slotTimesFor(availability, d) : which;
    times.forEach((t, j) => { if (!lessons.some((l) => l.date === d && l.time === t)) lessons.push({ id: `f${i}${j}`, studentId: 's4', date: d, time: t, status: 'Booked' }); });
  });
  const changes: MChange[] = [
    { id: 'c1', lessonId: 'l3', toDate: nextOpen(8), toTime: '18:30', reason: '那天公司臨時要加班，抱歉！', status: 'Open' },
    { id: 'c2', lessonId: 'l7', toDate: nextOpen(1), toTime: '14:00', reason: '想換到下午。', status: 'Open' },
    { id: 'c3', lessonId: 'l10', toDate: nextOpen(11), toTime: '14:00', reason: '那天早上我要參加研習，下午可以嗎？', status: 'Open', by: 'teacher', createdAt: Date.now() - 36e5 },
  ];
  const alerts: MAlert[] = [
    { id: id(), userId: 's1', kind: 'payment', title: '付款已確認', body: '4 堂已加入你的帳號。', createdAt: new Date(Date.now() - 864e5).toISOString(), read: false, sendAfter: 0 },
    { id: id(), userId: 's1', kind: 'added', title: '老師新增了一堂課', body: '已加到你的行事曆。', createdAt: new Date(Date.now() - 3 * 864e5).toISOString(), read: true, sendAfter: 0 },
    { id: id(), userId: 's1', kind: 'welcome', title: '歡迎加入 Iris 聲樂工作室', body: '帳號已確認，可以開始預約。', createdAt: new Date(Date.now() - 30 * 864e5).toISOString(), read: true, sendAfter: 0 },
  ];
  const payments: MPayment[] = [
    { id: 'p1', studentId: 's5', packageSize: 8, amount: 6200, status: 'Pending', uploadedAt: new Date(Date.now() - 12 * 36e5).toISOString(), note: null, rejectReason: null, receiptUrl: '', lqip: null },
    { id: 'p2', studentId: 's3', packageSize: 4, amount: 3200, status: 'Pending', uploadedAt: new Date(Date.now() - 36 * 36e5).toISOString(), note: '已轉帳，末五碼 12345', rejectReason: null, receiptUrl: '', lqip: null },
    { id: 'p3', studentId: 's1', packageSize: 4, amount: 3200, status: 'Confirmed', uploadedAt: new Date(Date.now() - 30 * 864e5).toISOString(), note: null, rejectReason: null, receiptUrl: '', lqip: null },
  ];
  const consults: MConsult[] = [];
  // demo: 王小明 agreed to media use at sign-up, 陳雅婷 agreed and later withdrew (Iris sees both on the student page)
  const v = '2026-11-08.v0.1-draft', ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  const consents: MConsent[] = [
    ...['s1', 's2', 's3', 's4', 's5'].flatMap((u) => (['terms', 'privacy'] as const).map((k) => ({ id: `ct-${u}-${k}`, userId: u, kind: k, granted: true, version: v, scope: '', source: 'register' as const, at: ago(40) }))),
    { id: 'cm-s1', userId: 's1', kind: 'media', granted: true, version: v, scope: 'photo,video,voice', source: 'register', at: ago(40) },
    { id: 'cm-s2a', userId: 's2', kind: 'media', granted: true, version: v, scope: 'photo,video,voice', source: 'register', at: ago(40) },
    { id: 'cm-s2b', userId: 's2', kind: 'media', granted: false, version: v, scope: 'photo,video,voice', source: 'profile', at: ago(3) },
  ];
  const privacyRequests: MPrivacyRequest[] = [];
  // demo 精彩片段: plain sage covers (an SVG), so the mock needs no image files
  const cover = (n: number, c: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 160"><rect width="90" height="160" fill="${c}"/><text x="45" y="86" font-family="sans-serif" font-size="14" fill="#273447" text-anchor="middle">示意 ${n}</text></svg>`)}`;
  const reels: MReel[] = (['C9demoAAA01', 'C9demoBBB02', 'C9demoCCC03'] as const).map((code, i) => ({
    id: `reel-${i + 1}`, shortcode: code, url: `https://www.instagram.com/reel/${code}/`, thumbnailUrl: cover(i + 1, ['#E5E9ED', '#EDF0F2', '#D6DCE2'][i]),
    lqip: null, sortOrder: i + 1, updatedAt: ago(10 - i), createdAt: Date.now() - (10 - i) * 864e5,
  }));
  // demo 回報: 林佳穎 reported yesterday's lesson, so Iris has one to review; 王小明 can still report l1 (2 days ago)
  const reports: MReport[] = [];
  const yesterday = lessons.find((l) => l.studentId === 's2' && l.status === 'Attended' && l.date < today);
  if (yesterday) reports.push({ id: 'r1', lessonId: yesterday.id, studentId: 's2', reason: '那天發燒，沒有去上課。', status: 'Open', message: null, waived: false, createdAt: new Date(Date.now() - 3 * 3600_000).toISOString() });
  const fees: MFee[] = [];
  const notes: MNote[] = [];
  // Demo receipts: a drawn bank-transfer screen, so 查看收據 shows a picture like a real upload would.
  for (const p of payments) p.receiptUrl = demoReceipt(p.amount, users.find((u) => u.id === p.studentId)?.name ?? '', p.uploadedAt);
  return { users, lessons, changes, alerts, payments, consults, consents, privacyRequests, reels, reports, fees, notes };
}

export const db = seed();
/** idempotency store: key → saved response (#19) */
export const idem = new Map<string, { userId: string; hash: string; status: number; body: unknown }>();

export const userById = (uid: string) => db.users.find((u) => u.id === uid);

/** Can this lesson still be reported? Same rule as the server: Attended, ≤ reportDays after it ended, no live report. */
export function reportOpen(l: MLesson): boolean {
  if (l.status !== 'Attended') return false;
  if (db.reports.some((r) => r.lessonId === l.id && r.status !== 'Withdrawn')) return false;
  return lessonStart(l) + (l.minutes ?? 60) * 60_000 + STUDIO.reportDays * 864e5 > Date.now();
}

/** Teacher views also get the 課堂筆記 kind (students never see notes). */
export function teacherLessonDto(l: MLesson): Lesson {
  return { ...lessonDto(l), noteKind: db.notes.find((n) => n.lessonId === l.id)?.kind ?? null };
}

export function lessonDto(l: MLesson): Lesson {
  const ch = db.changes.find((c) => c.lessonId === l.id && c.status === 'Open');
  const rp = db.reports.filter((r) => r.lessonId === l.id && r.status !== 'Withdrawn').at(-1);
  const fee = rp && db.fees.find((f) => f.reportId === rp.id);
  return {
    cancelledByReport: !!l.byReport,
    report: rp ? { id: rp.id, status: rp.status, reason: rp.reason, declineReason: rp.message, feeWaived: rp.waived, feeAmount: fee?.amount ?? 0 } : null,
    id: l.id, date: l.date, time: l.time, status: l.status, type: l.type ?? 'private', minutes: l.minutes ?? 60, room: 'A 教室', studentId: l.studentId,
    studentName: userById(l.studentId)?.name ?? '', change: ch ? { id: ch.id, toDate: ch.toDate, toTime: ch.toTime, reason: ch.reason, by: ch.by ?? 'student' } : null,
    fixed: !!l.fixed,
  };
}

/** A slot is taken if any booked lesson overlaps it (break included) — not just one at the same start time. */
export function isTaken(date: string, time: string, exceptLessonId?: string) {
  const { lessonMinutes, gapMinutes } = availability.settings;
  return db.lessons.some((l) => l.date === date && l.status === 'Booked' && l.id !== exceptLessonId
    && overlaps(time, lessonMinutes, { time: l.time, minutes: l.minutes ?? 60 }, gapMinutes));
}
export function slotPast(date: string, time: string) {
  const t = studioToday();
  return date < t || (date === t && time <= studioNowTime());
}
export function validSlot(date: string, time: string): string | null {
  if (date > addDays(studioToday(), availability.settings.advanceDays)) return `最多只能預約 ${availability.settings.advanceDays} 天內的課。`;
  if (rangesFor(availability, date).length === 0) return '這天不開放預約。';
  if (!slotTimesFor(availability, date).includes(time)) return '這不是上課時段。';
  if (slotPast(date, time)) return '這個時段已經過了。';
  return null;
}
export function lessonStart(l: { date: string; time: string }): number {
  return new Date(`${l.date}T${l.time}:00+08:00`).getTime();
}

export function addAlert(userId: string, kind: AlertKind, title: string, body: string, source?: string) {
  // Delayed (#5): Iris can undo for a few seconds, and the student never sees a reversed decision.
  db.alerts.push({ id: id(), userId, kind, title, body, createdAt: nowIso(), read: false, sendAfter: Date.now() + ALERT_DELAY_MS, source });
}
export function dropQueuedAlerts(source: string) {
  const now = Date.now();
  db.alerts = db.alerts.filter((a) => !(a.source === source && a.sendAfter > now));
}

export const newId = id;

/**
 * Auto 已上課 (decided 8 Nov): a lesson that is still Booked when its END time has passed becomes Attended.
 * Cancelled lessons never get here (they are no longer Booked). Open change requests on it are closed.
 * Same rule as server/Services/AttendanceSettler.cs; the mock runs it before every API call.
 */
export function settleAttendance(now = Date.now()) {
  for (const l of db.lessons) {
    if (l.status !== 'Booked') continue;
    if (lessonStart(l) + (l.minutes ?? 60) * 60_000 > now) continue;
    l.status = 'Attended';
    for (const c of db.changes) if (c.lessonId === l.id && c.status === 'Open') c.status = 'Declined';
  }
}
