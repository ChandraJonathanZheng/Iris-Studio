import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { qk, session, useLogout, useMe } from '../lib/queries';
import { CONSENT_TEXT, CONSENT_VERSION } from '../lib/legal';
import { PASSWORD_RULES, passwordOk } from '../lib/password';
import type { ConsentInput, Me } from '../lib/types';
import { Icon, type IconName } from '../components/Icon';
import { IrisLogo } from '../components/IrisLogo';
import botanical from '../assets/login-botanical-reference.png';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox, Field, Input, Select } from '@/components/ui/field';
import { H1 } from '@/components/ui/heading';
import { Notice } from '@/components/ui/notice';
import { Tag } from '@/components/ui/tag';
import { cn } from '@/lib/cn';

/** Demo accounts and the fake LINE login exist only in the mock / prototype builds. */
const DEMO = import.meta.env.MODE === 'mock' || import.meta.env.MODE === 'proto';
/** Consents chosen before LINE sign-up wait here until the new account exists (see Pending). */
const PENDING_CONSENT = 'iris-pending-consent';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const homeOf = (me: Me) => (me.role === 'Teacher' ? '/teacher' : me.status === 'Pending' ? '/pending' : '/app');
const errText = (e: unknown) => (e instanceof Error ? e.message : '發生錯誤，請稍後再試。');

/** Email is checked 0.6 s after typing stops (or on blur), not on every key. */
function useSettled(value: string): [boolean, (v: boolean) => void] {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!value) return;
    const t = setTimeout(() => setSettled(true), 600);
    return () => clearTimeout(t);
  }, [value]);
  return [settled, setSettled];
}

const FOCUS = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-forest';

/** The login artwork contributes only its decorative edges; `hills` is the quieter register footer. */
function Botanical({ bottom }: { bottom: 'image' | 'hills' }) {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute top-0 right-0 -z-10 h-14 w-[min(440px,65%)] overflow-hidden opacity-30 [mask-image:linear-gradient(to_bottom,#000_35%,transparent)] min-[768px]:h-[72px]">
        <img src={botanical} alt="" className="absolute top-0 right-0 w-[340px] max-w-none min-[768px]:w-[440px]" />
      </div>
      {bottom === 'image' ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[clamp(32px,8vw,80px)] overflow-hidden opacity-[.32] [mask-image:linear-gradient(to_bottom,transparent,#000_60%)]">
          <img src={botanical} alt="" className="absolute bottom-0 left-0 w-full max-w-none" />
        </div>
      ) : (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[120px] [background-image:radial-gradient(100%_100%_at_5%_135%,color-mix(in_srgb,var(--color-control)_18%,transparent)_0_80%,transparent_80.5%),radial-gradient(100%_100%_at_100%_140%,color-mix(in_srgb,var(--color-control)_14%,transparent)_0_85%,transparent_85.5%)]" />
      )}
    </>
  );
}

/**
 * Shell shared by every account page: 首頁 link, logo, then the page.
 * `bare` (login, register) sits on the page with the botanical edges; the rest are a card.
 */
export function AuthCard({ children, labelledBy, bare, wide, centered, hills, after }: {
  children: ReactNode; labelledBy?: string; bare?: boolean; wide?: boolean; centered?: boolean; hills?: boolean; after?: ReactNode;
}) {
  const home = (
    <Button asChild variant="ghost" size="sm" className={cn('self-start text-muted', bare ? '-ml-2 min-[768px]:fixed min-[768px]:top-4 min-[768px]:left-6 min-[768px]:ml-0' : 'absolute top-3 left-3')}>
      <Link to="/" viewTransition><Icon name="back" size={16} />首頁</Link>
    </Button>
  );
  const brand = (
    <Link to="/" aria-label="回到 Iris 聲樂工作室 首頁" viewTransition className={cn('flex flex-col items-center gap-2 self-center text-forest no-underline', FOCUS)}>
      <IrisLogo variant="full" className={bare ? 'h-[68px] text-forest min-[768px]:h-20' : 'h-20 text-forest'} />
      <span className="text-over font-medium tracking-[.24em] text-muted">聲樂工作室</span>
    </Link>
  );
  if (bare) {
    return (
      <main aria-labelledby={labelledBy} className={cn(
        'relative isolate grid min-h-svh content-start justify-items-center gap-5 bg-cream px-6 pt-4 pb-8 max-[359px]:px-5 min-[768px]:gap-6 min-[768px]:pt-8 min-[768px]:pb-10',
        centered && 'min-[768px]:content-center',
      )}>
        <Botanical bottom={hills ? 'hills' : 'image'} />
        <div className={cn('flex w-full min-w-0 flex-col gap-4 min-[768px]:gap-5', wide ? 'max-w-[480px]' : 'max-w-[440px]')}>
          {home}
          {brand}
          {children}
        </div>
        {after}
      </main>
    );
  }
  return (
    <main aria-labelledby={labelledBy} className="grid min-h-dvh place-items-center bg-cream px-4 py-6">
      <Card className="relative flex w-full max-w-[380px] flex-col gap-5 p-6">
        {home}
        {brand}
        {children}
      </Card>
    </main>
  );
}

/** Heading and the line under it. */
const Head = ({ title, id, children, className }: { title: ReactNode; id?: string; children?: ReactNode; className?: string }) => (
  <div className={cn('flex flex-col items-center gap-1.5 text-center', className)}>
    <H1 id={id} className="m-0">{title}</H1>
    {children}
  </div>
);
const Sub = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cn('m-0 max-w-[26em] text-sm text-muted', className)}>{children}</p>;
const Alert = ({ id, children }: { id: string; children: ReactNode }) => <p id={id} role="alert" className="m-0 text-sm font-bold text-danger">✕ {children}</p>;
const Foot = ({ children, rule }: { children: ReactNode; rule?: boolean }) => (
  <p className={cn('m-0 flex flex-wrap items-center justify-center gap-x-2 text-sm text-muted', rule && 'border-t border-line pt-4')}>{children}</p>
);
const TextButton = ({ className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={cn('cursor-pointer border-0 bg-transparent p-0 font-bold text-forest underline underline-offset-4', FOCUS, className)} {...p} />
);

/** An Input with a leading icon and room for something on the right (check mark, eye). */
function IconInput({ icon, trailing, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { icon?: IconName; trailing?: ReactNode }) {
  return (
    <div className="relative">
      {icon && <span aria-hidden="true" className="pointer-events-none absolute top-3.5 left-4 text-muted"><Icon name={icon} size={20} /></span>}
      <Input className={cn(icon ? 'pl-12' : 'pl-4', trailing ? 'pr-14' : 'pr-4', className)} {...p} />
      {trailing}
    </div>
  );
}

/** Password box with the eye toggle inside. */
function PasswordInput({ label, decorated, disabled, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; decorated?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <IconInput icon={decorated ? 'lock' : undefined} type={shown ? 'text' : 'password'} required disabled={disabled} {...p}
      trailing={(
        <IconButton variant="flat" label={shown ? `隱藏${label}` : `顯示${label}`} aria-pressed={shown} disabled={disabled} onClick={() => setShown(!shown)} className="absolute top-0.5 right-0.5 text-muted">
          <Icon name={shown ? 'eyeOff' : 'eye'} size={20} />
        </IconButton>
      )} />
  );
}

/** Live password checklist (○ → ✓). `history` adds the reset-only rule about the last 3 passwords. */
function PasswordChecklist({ id, value, history, live }: { id: string; value: string; history?: boolean; live?: boolean }) {
  const li = 'flex items-center gap-2 text-muted data-[state=ok]:font-bold data-[state=ok]:text-forest';
  return (
    <>
      <ul className="m-0 grid list-none grid-cols-1 gap-x-3 gap-y-2 p-0 text-caption min-[360px]:grid-cols-2" id={id} aria-label="密碼條件">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value);
          return (
            <li key={r.label} data-state={ok ? 'ok' : undefined} className={li}>
              <span aria-hidden="true" className="w-4 shrink-0 text-center">{ok ? '✓' : '○'}</span>{r.label}
              <span className="sr-only">{ok ? '（已符合）' : '（未符合）'}</span>
            </li>
          );
        })}
        {history && <li data-state="info" className={li}><span aria-hidden="true" className="w-4 shrink-0 text-center">i</span>不能和最近 3 次的密碼相同</li>}
      </ul>
      {live && <p className="sr-only" role="status">已符合 {PASSWORD_RULES.filter((r) => r.test(value)).length} / {PASSWORD_RULES.length} 項密碼條件</p>}
    </>
  );
}

function PasswordBox({ id, label, value, onChange, onBlur, error, placeholder, autoComplete, describedBy, decorated, disabled, enterKeyHint }: {
  id: string; label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; error: string;
  placeholder: string; autoComplete: 'new-password' | 'current-password'; describedBy?: string;
  decorated?: boolean; disabled?: boolean; enterKeyHint?: 'next' | 'done';
}) {
  return (
    <Field id={id} required label={<>{label}<span className="sr-only">（必填）</span></>} error={error}>
      <PasswordInput label={label} decorated={decorated} placeholder={placeholder} autoComplete={autoComplete} disabled={disabled} enterKeyHint={enterKeyHint}
        value={value} aria-describedby={describedBy} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
    </Field>
  );
}

/** After sign-in: fetch /api/me fresh and go where this account belongs (or back to the page that sent us here). */
function useAfterSignIn() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  return async () => {
    const me = await qc.fetchQuery({ queryKey: qk.me, queryFn: () => api.get<Me | null>('/api/me'), staleTime: 0 });
    if (me) navigate((location.state as { from?: string } | null)?.from ?? homeOf(me), { replace: true, viewTransition: true });
  };
}


export function Login() {
  const me = useMe();
  const location = useLocation();
  const afterSignIn = useAfterSignIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailSettled, setEmailSettled] = useSettled(email);
  const [tried, setTried] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [teacher, setTeacher] = useState(false);
  const [activeMethod, setActiveMethod] = useState<'email' | 'line'>('email');
  const [lineError, setLineError] = useState<string | null>(null);
  const lineFailed = new URLSearchParams(location.search).get('error');
  const state = location.state as { reset?: boolean } | null;

  if (me.data) return <Navigate to={homeOf(me.data)} replace />;

  const emailProblem = !email.trim() ? '請輸入 Email' : EMAIL.test(email.trim()) ? null : 'Email 格式不正確，例如 name@example.com';
  const emailError = (emailSettled || tried) && emailProblem;
  const passwordError = tried && !password ? '請輸入密碼' : serverError;

  const signIn = async () => {
    if (busy) return;
    setActiveMethod('email'); setBusy(true); setServerError(null); setLineError(null);
    try { await api.post('/api/auth/login', { email: email.trim(), password }); await afterSignIn(); }
    catch (e) { setServerError(errText(e)); }
    finally { setBusy(false); }
  };
  const lineLogin = async (as = 's1') => {
    if (busy) return;
    setActiveMethod('line'); setBusy(true); setLineError(null);
    if (!DEMO) { window.location.href = '/api/auth/line?returnUrl=%2Fapp'; return; }
    try { await api.post('/api/auth/line/mock', { as }); await afterSignIn(); }
    catch (e) { setLineError(errText(e)); }
    finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault(); setTried(true);
    if (busy) return;
    if (emailProblem || !password) {
      requestAnimationFrame(() => document.getElementById(emailProblem ? 'em' : 'pw')?.focus());
      return;
    }
    void signIn();
  };

  return (
    <AuthCard bare centered labelledBy="login-heading" after={DEMO && (
      <section className="w-full max-w-[440px] rounded-card bg-wash p-3.5" aria-labelledby="demo-h">
        <h2 id="demo-h" className="m-0 mb-2 text-over font-bold text-muted">示範帳號</h2>
        <div className="flex flex-wrap gap-1.5">
          {([['s1', '學生 王小明'], ['s6', '新學生（等待確認）'], ['t1', '老師 Iris']] as const).map(([as, name]) => (
            <Button key={as} type="button" variant="secondary" size="sm" className="h-11 rounded-full border-line px-3 text-caption font-medium" disabled={busy} onClick={() => void lineLogin(as)}>{name}</Button>
          ))}
        </div>
      </section>
    )}>
      <Head title={teacher ? '老師登入' : '歡迎回來'} id="login-heading">
        <Sub>{teacher ? '用工作室的 Email 和密碼登入。' : '登入後就可以預約下一堂課'}</Sub>
      </Head>
      {lineFailed && <Notice tone="error">LINE 登入沒有完成，請再試一次。</Notice>}
      {lineError && <Notice tone="error">{lineError}</Notice>}
      {state?.reset && <div role="status"><Notice tone="info">密碼已更新，請用新密碼登入。</Notice></div>}
      <form className="flex flex-col gap-3 min-[768px]:gap-4" onSubmit={submit} aria-busy={busy} noValidate>
        <Field id="em" label="Email" error={emailError || undefined}>
          <IconInput icon="mail" placeholder="name@example.com" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required disabled={busy} enterKeyHint="next"
            value={email} onChange={(e) => { setEmail(e.target.value); setEmailSettled(false); }} onBlur={() => email && setEmailSettled(true)} />
        </Field>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="pw" className="text-sm font-bold text-forest">密碼</label>
            <Button asChild variant="link" size="sm" className="-my-2 px-0 text-sm"><Link to="/forgot-password" viewTransition>忘記密碼？</Link></Button>
          </div>
          <PasswordInput id="pw" label="密碼" decorated placeholder="輸入你的密碼" autoComplete="current-password" disabled={busy} enterKeyHint="go"
            value={password} aria-invalid={!!passwordError} aria-describedby={passwordError ? 'pw-error' : undefined}
            onChange={(e) => { setPassword(e.target.value); setServerError(null); }} />
          {passwordError && <Alert id="pw-error">{passwordError}</Alert>}
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && activeMethod === 'email' ? '登入中…' : '登入'}
        </Button>
        <span className="sr-only" role="status">{busy ? (activeMethod === 'line' ? '正在連接 LINE，請稍候。' : '正在登入，請稍候。') : ''}</span>
      </form>
      <div className="flex items-center gap-4 text-caption text-muted before:h-px before:flex-1 before:bg-line before:content-[''] after:h-px after:flex-1 after:bg-line after:content-['']"><span>其他登入方式</span></div>
      <div className="grid grid-cols-2 gap-2.5 min-[768px]:gap-3">
        <Button type="button" variant="secondary" size="lg" className="min-w-0 gap-2 px-2" disabled={busy} onClick={() => void lineLogin()}>
          <span className="grid size-6 shrink-0 place-items-center rounded-inner bg-line-green text-cream" aria-hidden="true"><Icon name="msg" size={16} weight="fill" /></span>{busy && activeMethod === 'line' ? '連接中…' : 'LINE 登入'}
        </Button>
        <Button type="button" variant="secondary" size="lg" className="min-w-0 gap-2 px-2 aria-pressed:bg-tint" aria-pressed={teacher} disabled={busy}
          onClick={() => { setTeacher(!teacher); setServerError(null); document.getElementById('em')?.focus(); }}>
          <Icon name="user" size={20} />老師登入
        </Button>
      </div>
      <Foot>第一次來 IRIS？<Button asChild variant="link" size="md" className="px-0"><Link to="/register" viewTransition>建立帳號</Link></Button></Foot>
    </AuthCard>
  );
}

/** 建立帳號 → Iris 確認 → 開始預約 */
function Journey({ step }: { step: number }) {
  const steps = ['建立帳號', 'Iris 確認', '開始預約'];
  return (
    <ol className="m-0 grid w-full max-w-[336px] list-none grid-cols-3 self-center p-0" aria-label="加入流程">
      {steps.map((s, i) => (
        <li key={s} aria-current={i === step ? 'step' : undefined}
          className={cn('relative flex flex-col items-center gap-1.5 text-caption', i === step ? 'font-bold text-forest' : 'text-muted')}>
          {i > 0 && <span aria-hidden="true" className={cn('absolute top-3 right-[calc(50%+20px)] h-px w-[calc(100%-40px)]', i <= step ? 'bg-control' : 'bg-line')} />}
          <span aria-hidden="true" className={cn(
            'grid size-6 place-items-center rounded-full text-caption leading-none font-bold ring-1',
            i === step ? 'bg-forest text-cream ring-forest' : i < step ? 'bg-tint text-forest ring-line' : 'bg-paper text-muted ring-line',
          )}>{i < step ? <Icon name="check" size={12} weight="bold" /> : i + 1}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

type RegField = 'email' | 'name' | 'password' | 'confirm';

export function Register() {
  const me = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState<Record<RegField, string>>({ email: '', name: '', password: '', confirm: '' });
  const [blurred, setBlurred] = useState<Record<RegField, boolean>>({ email: false, name: false, password: false, confirm: false });
  const [tried, setTried] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [c, setC] = useState({ terms: false, media: false, marketing: false, minor: false, gName: '', gRel: '', gContact: '', gAgree: false });

  useEffect(() => {
    if (!form.email) return;
    const t = setTimeout(() => setBlurred((b) => ({ ...b, email: true })), 600);
    return () => clearTimeout(t);
  }, [form.email]);
  if (me.data) return <Navigate to={homeOf(me.data)} replace />;

  const guardianErr = {
    name: c.minor && !c.gName.trim() ? '法定代理人姓名不能空白。' : '',
    rel: c.minor && !c.gRel ? '關係不能空白，請選擇。' : '',
    contact: c.minor && !c.gContact.trim() ? '法定代理人聯絡方式不能空白。' : '',
  };
  const consentErr = !c.terms ? '請閱讀並勾選同意服務條款與隱私權政策。'
    : c.minor && (guardianErr.name || guardianErr.rel || guardianErr.contact || !c.gAgree) ? '未滿 18 歲，請填寫法定代理人資料並由法定代理人勾選同意。' : '';
  const problems: Record<RegField, string> = {
    email: !form.email.trim() ? 'Email 不能空白。' : EMAIL.test(form.email.trim()) ? '' : 'Email 格式不正確，例如 name@example.com',
    name: form.name.trim() ? '' : '姓名不能空白。',
    password: !form.password ? '密碼不能空白。' : passwordOk(form.password) ? '' : '密碼還不符合下面的條件。',
    confirm: !form.confirm ? '確認密碼不能空白。' : form.confirm !== form.password ? '兩次輸入的密碼不一樣。' : '',
  };
  const shown = (f: RegField) => ((tried || blurred[f]) && problems[f] ? problems[f] : '');
  const set = (f: RegField) => (v: string) => { setForm({ ...form, [f]: v }); setBlurred((b) => ({ ...b, [f]: false })); };
  const blur = (f: RegField) => () => { if (form[f]) setBlurred((b) => ({ ...b, [f]: true })); };
  const input = (f: RegField) => ({
    value: form[f], disabled: busy, onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(f)(e.target.value), onBlur: blur(f),
  });
  const consents = (): ConsentInput => ({
    version: CONSENT_VERSION, terms: c.terms, media: c.media, marketing: c.marketing, minor: c.minor,
    guardian: c.minor ? { name: c.gName.trim(), relation: c.gRel.trim(), contact: c.gContact.trim(), agreed: c.gAgree } : null,
  });
  const gErr = (k: keyof typeof guardianErr) => (tried && guardianErr[k] ? guardianErr[k] : undefined);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const formEl = e.currentTarget;
    setTried(true); setServerError(null);
    if (Object.values(problems).some(Boolean) || consentErr) {
      requestAnimationFrame(() => formEl.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    try {
      await api.post('/api/auth/register', { name: form.name.trim(), email: form.email.trim(), phone: null, password: form.password, consents: consents() });
      await qc.fetchQuery({ queryKey: qk.me, queryFn: () => api.get<Me | null>('/api/me'), staleTime: 0 });
      navigate('/pending', { replace: true, viewTransition: true });
    } catch (err) { setServerError(errText(err)); }
    finally { setBusy(false); }
  };

  const consentBox = 'rounded-icon bg-paper p-4 ring-1 ring-line max-[767px]:p-3';
  return (
    <AuthCard bare wide hills labelledBy="register-heading">
      <Journey step={0} />
      <Head title="建立你的帳號" id="register-heading">
        <Sub>用 Email 註冊，Iris 確認後就可以開始預約。</Sub>
        <p className="m-0 text-caption text-muted"><span aria-hidden="true" className="font-bold text-danger">*</span> 為必填欄位</p>
      </Head>
      <form className="flex flex-col gap-4" onSubmit={submit} aria-busy={busy} noValidate>
        <Field id="re" required label="Email" error={shown('email')}>
          <IconInput icon="mail" required type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" placeholder="name@example.com" {...input('email')}
            trailing={blurred.email && !problems.email && (
              <span className="pointer-events-none absolute top-3.5 right-4 grid size-5 place-items-center rounded-full bg-forest text-cream"><Icon name="check" size={14} weight="bold" /><span className="sr-only">Email 格式正確</span></span>
            )} />
        </Field>
        <Field id="rn" required label="姓名" error={shown('name')}>
          <IconInput icon="user" required autoComplete="name" enterKeyHint="next" placeholder="例如：王小明" {...input('name')} />
        </Field>
        <div>
          <PasswordBox id="rw" label="密碼" value={form.password} onChange={set('password')} onBlur={blur('password')} error={shown('password')}
            placeholder="例如：Sing2026" autoComplete="new-password" describedBy="pw-rules" decorated disabled={busy} enterKeyHint="next" />
          <div className="mt-2.5 rounded-icon bg-wash p-4 max-[767px]:p-3">
            <p className="m-0 mb-2.5 text-sm font-bold">密碼須符合：</p>
            <PasswordChecklist id="pw-rules" value={form.password} live />
          </div>
        </div>
        <PasswordBox id="rw2" label="確認密碼" value={form.confirm} onChange={set('confirm')} onBlur={blur('confirm')} error={shown('confirm')}
          placeholder="再輸入一次密碼" autoComplete="new-password" decorated disabled={busy} enterKeyHint="done" />

        <fieldset className="m-0 mt-2 flex min-w-0 flex-col gap-3 border-0 p-0 pt-2" disabled={busy} aria-describedby={tried && consentErr ? 'consent-err' : undefined}>
          <legend className="mb-1 flex w-full items-center gap-4 p-0 text-base font-bold after:h-px after:flex-1 after:bg-line after:content-['']">開始之前</legend>
          <div><Tag tone="ok">必須同意</Tag></div>
          <Checkbox className={cn('flex w-full items-start text-sm', consentBox)} required checked={c.terms} onChange={(e) => setC({ ...c, terms: e.target.checked })} aria-invalid={tried && !c.terms} aria-describedby={tried && !c.terms ? 'consent-err' : undefined}
            label={<>我已閱讀並同意<Link className="font-bold text-forest underline underline-offset-4" to="/legal/terms" target="_blank">《服務條款》</Link>，並已閱讀<Link className="font-bold text-forest underline underline-offset-4" to="/legal/privacy" target="_blank">《隱私權政策》</Link>中的個人資料告知事項。<span className="text-caption text-muted">（必填）</span></>} />
          <div className="mt-2 flex flex-col items-start gap-2">
            <Tag tone="grey">選擇性同意</Tag>
            <p className="m-0 text-caption text-muted">以下為選擇性同意，不勾選也能正常上課</p>
          </div>
          <Checkbox className="items-start text-sm text-muted" checked={c.media} onChange={(e) => setC({ ...c, media: e.target.checked })}
            label={<>{CONSENT_TEXT.media.replace('（詳見《肖像與影音授權》）', '')}<Link className="font-bold text-forest underline underline-offset-4" to="/legal/media" target="_blank">了解授權範圍</Link></>} />
          <Checkbox className="items-start text-sm text-muted" checked={c.marketing} onChange={(e) => setC({ ...c, marketing: e.target.checked })} label={CONSENT_TEXT.marketing} />
          <Checkbox className="mt-1 w-full items-start border-t border-line pt-4 text-sm" checked={c.minor} onChange={(e) => setC({ ...c, minor: e.target.checked })} label="我未滿 18 歲" />
          {c.minor && (
            <div className="flex flex-col gap-4 rounded-icon bg-wash p-4 max-[359px]:p-3">
              <p className="m-0 text-sm font-bold">法定代理人（父母或監護人）</p>
              <Field id="g-name" required label="法定代理人姓名" error={gErr('name')}>
                <Input required autoComplete="off" placeholder="例如：王大明" value={c.gName} onChange={(e) => setC({ ...c, gName: e.target.value })} />
              </Field>
              <Field id="g-rel" required label="關係" error={gErr('rel')}>
                <Select required value={c.gRel} onChange={(e) => setC({ ...c, gRel: e.target.value })}>
                  <option value="">請選擇</option><option>父親</option><option>母親</option><option>監護人</option>
                </Select>
              </Field>
              <Field id="g-contact" required label="法定代理人聯絡方式（電話或 Email）" error={gErr('contact')}>
                <Input required autoComplete="off" placeholder="例如：0912-345-678" value={c.gContact} onChange={(e) => setC({ ...c, gContact: e.target.value })} />
              </Field>
              <Checkbox className={cn('flex w-full items-start text-sm', consentBox)} required checked={c.gAgree} onChange={(e) => setC({ ...c, gAgree: e.target.checked })} aria-invalid={tried && !c.gAgree} aria-describedby={tried && !c.gAgree ? 'consent-err' : undefined}
                label={<>{CONSENT_TEXT.guardian}<span className="text-caption text-muted">（請由法定代理人勾選）</span></>} />
            </div>
          )}
          {tried && consentErr && <Alert id="consent-err">{consentErr}</Alert>}
        </fieldset>
        {serverError && <Notice tone="error">{serverError}</Notice>}
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? '建立中…' : '建立帳號'}</Button>
        <span className="sr-only" role="status">{busy ? '正在建立帳號，請稍候。' : ''}</span>
      </form>
      <Foot>已經有帳號？<Button asChild variant="link" size="md" className="px-0"><Link to="/login" viewTransition>登入</Link></Button></Foot>
    </AuthCard>
  );
}

/** 等待 Iris 確認: polls every 10 s and enters the app by itself once approved. */
export function Pending() {
  const me = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const logout = useLogout();
  useEffect(() => {
    const t = window.setInterval(() => qc.invalidateQueries({ queryKey: qk.me }), 10_000);
    return () => window.clearInterval(t);
  }, [qc]);
  useEffect(() => {
    if (!me.data) return;
    let raw: string | null = null;
    try { raw = sessionStorage.getItem(PENDING_CONSENT); } catch { /* storage blocked */ }
    if (raw) api.post('/api/me/consents', JSON.parse(raw)).then(() => { try { sessionStorage.removeItem(PENDING_CONSENT); } catch { /* */ } }).catch(() => {});
  }, [me.data]);

  if (me.isPending) return null;
  if (!me.data) return <Navigate to={session.loggingOut ? '/' : '/login'} replace />;
  if (me.data.status === 'Active') return <Navigate to={homeOf(me.data)} replace />;
  const name = me.data.name;
  return (
    <AuthCard>
      <Journey step={1} />
      <Head title="等待 Iris 確認">
        <Sub>Iris 會親自確認你的帳號，通常會在 1 天內完成。確認後我們會通知你。</Sub>
      </Head>
      <p className="m-0 rounded-icon bg-wash px-3.5 py-3 text-center text-sm">確認後，就可以購買堂數並預約第一堂課。</p>
      <p className="m-0 flex flex-wrap items-center justify-center text-caption text-muted">
        不是{/^[A-Za-z]/.test(name) ? ' ' : ''}{name}？
        <Button variant="link" size="sm" className="ml-1.5 text-caption" onClick={() => { navigate('/login'); logout.mutate(); }}>切換帳號</Button>
      </p>
    </AuthCard>
  );
}

/** /forgot-password — the answer never says whether the email has an account. */
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [settled, setSettled] = useSettled(email);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ demoLink?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const problem = !email.trim() ? '請輸入 Email。' : EMAIL.test(email.trim()) ? null : 'Email 格式不正確，例如 name@example.com';
  const shownError = (settled || tried) && problem;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTried(true); setError(null);
    if (problem) return;
    setBusy(true);
    try { setSent((await api.post<{ demoLink?: string } | undefined>('/api/auth/forgot-password', { email: email.trim() })) ?? {}); }
    catch (err) { setError(errText(err)); }
    finally { setBusy(false); }
  };

  return (
    <AuthCard>
      {sent ? (
        <div className="flex flex-col items-center gap-2.5 text-center" role="status">
          <H1 className="m-0">請到信箱收信</H1>
          <Sub>如果 <b className="break-all text-forest">{email.trim()}</b> 有註冊帳號，我們已經寄出重設密碼的連結。連結 30 分鐘內有效，只能使用一次。</Sub>
          <p className="m-0 text-caption text-muted">沒收到？請檢查垃圾信件匣，或<TextButton onClick={() => setSent(null)}>重新寄送</TextButton>。</p>
          {sent.demoLink && <Button asChild variant="secondary" className="mt-1.5"><Link to={sent.demoLink}>（示範）打開信中的連結</Link></Button>}
        </div>
      ) : (
        <>
          <Head title="忘記密碼">
            <Sub>輸入註冊時的 Email，我們會寄一封重設密碼的信給你。</Sub>
          </Head>
          <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
            <Field id="fe" required label="Email" error={shownError || undefined}>
              <Input type="email" inputMode="email" autoComplete="username" placeholder="name@example.com" required value={email}
                onChange={(e) => { setEmail(e.target.value); setSettled(false); }} onBlur={() => email && setSettled(true)} />
            </Field>
            {error && <Notice tone="error">{error}</Notice>}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? '寄送中…' : '寄送重設連結'}</Button>
          </form>
        </>
      )}
      <Foot rule><Button asChild variant="link" size="md" className="px-0"><Link to="/login" viewTransition>回到登入</Link></Button></Foot>
    </AuthCard>
  );
}

/** /reset-password?token=… — the link is checked first (checking never uses it up). */
export function ResetPassword() {
  const navigate = useNavigate();
  const token = new URLSearchParams(useLocation().search).get('token') ?? '';
  const [valid, setValid] = useState<boolean | null>(token ? null : false);
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [blurred, setBlurred] = useState({ password: false, confirm: false });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let live = true;
    api.post('/api/auth/reset-password/validate', { token }).then(() => live && setValid(true)).catch(() => live && setValid(false));
    return () => { live = false; };
  }, [token]);

  const problems = {
    password: !form.password ? '請輸入新密碼。' : passwordOk(form.password) ? '' : '密碼還不符合下面的條件。',
    confirm: !form.confirm ? '請再輸入一次新密碼。' : form.confirm !== form.password ? '兩次輸入的密碼不一樣。' : '',
  };
  const shown = (f: 'password' | 'confirm') => ((tried || blurred[f]) && problems[f] ? problems[f] : '');
  const set = (f: 'password' | 'confirm') => (v: string) => { setForm({ ...form, [f]: v }); setBlurred({ ...blurred, [f]: false }); setError(null); };
  const blur = (f: 'password' | 'confirm') => () => { if (form[f]) setBlurred({ ...blurred, [f]: true }); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTried(true); setError(null);
    if (problems.password || problems.confirm) return;
    setBusy(true);
    try {
      await api.post('/api/auth/reset-password', { token, password: form.password });
      navigate('/login', { replace: true, state: { reset: true }, viewTransition: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_token') setValid(false);
      else setError(errText(err));
      setBusy(false);
    }
  };

  return (
    <AuthCard>
      {valid === null ? (
        <div className="text-center" role="status"><Sub className="mx-auto">正在確認連結…</Sub></div>
      ) : valid ? (
        <>
          <Head title="設定新密碼">
            <Sub>請輸入新的密碼，完成後用新密碼登入。</Sub>
          </Head>
          <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
            <PasswordBox id="rp1" label="新密碼" value={form.password} onChange={set('password')} onBlur={blur('password')} error={shown('password')}
              placeholder="例如：Sing2026" autoComplete="new-password" describedBy="rp-rules" />
            <PasswordChecklist id="rp-rules" value={form.password} history />
            <PasswordBox id="rp2" label="確認新密碼" value={form.confirm} onChange={set('confirm')} onBlur={blur('confirm')} error={shown('confirm')}
              placeholder="再輸入一次新密碼" autoComplete="new-password" />
            {error && <Notice tone="error">{error}</Notice>}
            <div className="mt-1 flex justify-end">
              <Button type="submit" size="lg" className="min-w-[140px] px-7" disabled={busy}>{busy ? '處理中…' : '確認'}</Button>
            </div>
          </form>
        </>
      ) : (
        <div className="flex flex-col items-center gap-2.5 text-center" role="alert">
          <H1 className="m-0">連結已失效</H1>
          <Sub>這個重設連結已經過期或使用過了。請重新申請，我們會再寄一封新的信給你。</Sub>
          <Button asChild className="mt-1.5"><Link to="/forgot-password">重新申請重設密碼</Link></Button>
        </div>
      )}
      <Foot rule><Button asChild variant="link" size="md" className="px-0"><Link to="/login" viewTransition>回到登入</Link></Button></Foot>
    </AuthCard>
  );
}
