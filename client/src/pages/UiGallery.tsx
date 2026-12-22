// /__ui: component gallery for the Taman Pagi primitives. Dev and mock builds only (see App.tsx);
// public on purpose, so it works without signing in. Grows with each phase.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { Button, IconButton, type ButtonProps } from '@/components/ui/button';
import { SaveButton } from '@/components/ui/save-button';
import { Checkbox, Field, Input, Radio, Select, Switch, Textarea } from '@/components/ui/field';
import { Tag, type Tone } from '@/components/ui/tag';
import { Notice } from '@/components/ui/notice';
import { Card } from '@/components/ui/card';
import { PageHead } from '@/components/ui/page-head';
import { ListSkeleton, PageSkeleton } from '@/components/ui/skeleton';
import { H1, H2 } from '@/components/ui/heading';
import { DateBox, Empty, ErrorCard, Quota } from '@/components/ui';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { studioToday } from '@/lib/date';

const VARIANTS = ['primary', 'secondary', 'ghost', 'warn', 'danger', 'dangerSolid', 'quick', 'link'] as const;
const SIZES = ['sm', 'md', 'lg'] as const;
const ICON_FOR: Record<(typeof VARIANTS)[number], { name: 'arrow' | 'chev' | 'back' | 'trash' | 'x' | 'plus'; before?: boolean }> = {
  primary: { name: 'arrow' }, secondary: { name: 'chev' }, ghost: { name: 'chev' }, warn: { name: 'back', before: true },
  danger: { name: 'trash', before: true }, dangerSolid: { name: 'x', before: true }, quick: { name: 'plus', before: true }, link: { name: 'arrow' },
};

const G = { 'data-gallery': 'button' } as ButtonProps;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <H2 className="mb-4">{title}</H2>
      {children}
    </section>
  );
}

function Row({ children, ctx }: { children: ReactNode; ctx?: string }) {
  return <div data-ctx={ctx} className="flex flex-wrap items-center gap-3 py-2">{children}</div>;
}

function Pair() {
  return (
    <Row>
      <Button {...G} variant="primary">預約</Button>
      <Button {...G} variant="secondary">取消</Button>
    </Row>
  );
}

/** a SaveButton plus two buttons that drive it the way a mutation would */
function SaveDemo({ variant, size }: Pick<ButtonProps, 'variant' | 'size'>) {
  const [status, setStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const run = (end: 'success' | 'error') => { setStatus('pending'); setTimeout(() => setStatus(end), 1300); };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SaveButton variant={variant} size={size} status={status} type="button" onClick={() => run('success')} />
      <Button {...G} variant="secondary" size="sm" onClick={() => run('success')}>模擬成功</Button>
      <Button {...G} variant="danger" size="sm" onClick={() => run('error')}>模擬失敗</Button>
    </div>
  );
}

const TONES: [Tone, string][] = [['ok', '已確認'], ['accent', '本日'], ['warn', '待確認'], ['bad', '已取消'], ['grey', '已結束']];

function Fields() {
  const [on, setOn] = useState(false);
  return (
    <div className="grid gap-6 nav:grid-cols-2">
      <Field id="g-name" label="姓名" hint="與證件相同" required><Input data-gallery="input" placeholder="王小明" /></Field>
      <div data-gallery="field-error">
        <Field id="g-phone" label="電話" error="請輸入有效的手機號碼"><Input data-gallery="input-error" defaultValue="09" aria-describedby="g-extra" /></Field>
        <span id="g-extra" className="sr-only">只接受台灣手機號碼</span>
      </div>
      <Field id="g-note" label="備註"><Textarea /></Field>
      <Field id="g-kind" label="課程"><Select><option>單堂</option><option>十堂</option></Select></Field>
      <div className="flex flex-col gap-1">
        <Checkbox label="同意服務條款" /><Checkbox label="接收提醒" defaultChecked />
        <Radio name="g-r" label="上午" defaultChecked /><Radio name="g-r" label="下午" />
      </div>
      <div className="flex items-center gap-3">
        <Switch data-gallery="switch" aria-label="開放預約" checked={on} onCheckedChange={setOn} />
        <span className="text-sm">{on ? '開' : '關'}</span>
      </div>
    </div>
  );
}

/** Every display primitive takes className, spreads its native props and forwards a ref (smoke reads data-gallery-api and the ref count). */
function ApiForwarding() {
  const tag = useRef<HTMLSpanElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const h1 = useRef<HTMLHeadingElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [refs, setRefs] = useState(0);
  useEffect(() => { setRefs([tag, notice, card, h1, head].filter((r) => r.current).length); }, []);
  const api = { 'data-gallery-api': '', className: 'mt-7' };
  return (
    <div className="flex flex-col items-start">
      <Tag ref={tag} tone="ok" {...api}>Tag</Tag>
      <Notice ref={notice} tone="success" {...api}>Notice</Notice>
      <Card ref={card} {...api}>Card</Card>
      <H1 ref={h1} {...api}>H1</H1>
      <PageHead ref={head} title="PageHead" {...api} />
      <p data-gallery="api-refs" className="mt-7">{refs}</p>
    </div>
  );
}

export function UiGallery() {
  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 text-forest">
      <H1 className="mb-8">UI gallery</H1>

      <Section title="Button">
        {VARIANTS.map((v) => (
          <div key={v} className="mb-4" data-ctx={v === 'primary' || v === 'secondary' ? 'free' : undefined}>
            <p className="mb-1 text-caption text-muted">{v}</p>
            <div className="flex flex-wrap items-center gap-3">
              {SIZES.map((s) => (
                <Button key={s} {...G} variant={v} size={s}>{s} 預約</Button>
              ))}
              {SIZES.map((s) => {
                const ic = ICON_FOR[v];
                return (
                  <Button key={`i${s}`} {...G} variant={v} size={s}>
                    {ic.before && <Icon name={ic.name} size={18} />}icon {s}{!ic.before && <Icon name={ic.name} size={18} />}
                  </Button>
                );
              })}
              <Button {...G} variant={v} disabled>停用</Button>
            </div>
          </div>
        ))}
      </Section>

      <Section title="IconButton">
        <Row>
          {(['outline', 'flat', 'danger'] as const).map((v) => (
            <IconButton key={v} variant={v} label={`${v} 編輯`}><Icon name={v === 'danger' ? 'trash' : 'edit'} size={20} /></IconButton>
          ))}
          <IconButton label="停用" disabled><Icon name="edit" size={20} /></IconButton>
        </Row>
      </Section>

      <Section title="SaveButton">
        <SaveDemo />
        <div className="mt-3"><SaveDemo size="sm" /></div>
      </Section>

      <Section title="Fields"><Fields /></Section>

      <Section title="Tag">
        <Row>{TONES.map(([t, label]) => <span key={t} data-gallery="tag"><Tag tone={t}>{label}</Tag></span>)}</Row>
      </Section>

      <Section title="Notice">
        <div className="flex flex-col gap-3">
          <Notice tone="info">一般提醒，沒有圖示。</Notice>
          <Notice tone="success">密碼已更新，請用新密碼登入。</Notice>
          <Notice tone="warn" action={<Button variant="warn" size="sm">查看</Button>}>名額即將額滿。</Notice>
          <Notice tone="error">儲存失敗，請稍後再試。</Notice>
        </div>
      </Section>

      <Section title="Card">
        <div className="grid gap-4 nav:grid-cols-2">
          <Card>預設內距</Card>
          <Card tight><div className="p-5">tight：內距由內容決定</div></Card>
        </div>
      </Section>

      <Section title="Primitive API"><ApiForwarding /></Section>

      <Section title="Skeleton">
        <div className="grid gap-4 nav:grid-cols-2"><PageSkeleton blocks={[80]} /><ListSkeleton rows={3} /></div>
      </Section>

      <Section title="Quota, DateBox, Empty, ErrorCard">
        <div className="grid gap-4">
          <div data-gallery="quota"><Quota attended={1} cancelled={1} reported={1} booked={2} free={3} plain /></div>
          <Quota attended={1} cancelled={1} reported={1} booked={2} free={3} />
          <div className="flex gap-3"><DateBox date="2020-01-05" /><DateBox date={studioToday()} /><DateBox date="2099-01-05" /></div>
          <Empty text="這天沒有課。" action={<Button variant="secondary" size="sm">預約這天</Button>} />
          <ErrorCard error={new Error('載入失敗。')} retry={() => {}} />
        </div>
      </Section>

      <Section title="Dialog">
        <Dialog>
          <DialogTrigger asChild><Button data-gallery="dialog-trigger" variant="secondary">開啟對話框</Button></DialogTrigger>
          <DialogContent title="範例對話框" description="Escape 關閉，焦點會回到按鈕。">
            <div className="flex justify-end gap-3">
              <DialogClose asChild><Button variant="secondary">取消</Button></DialogClose>
              <DialogClose asChild><Button>確定</Button></DialogClose>
            </div>
          </DialogContent>
        </Dialog>
      </Section>

      <Section title="Inside legacy containers">
        <Row ctx="free"><span className="text-caption text-muted">free-standing</span><Pair /></Row>
        <div className="card" data-ctx="card"><Pair /></div>
        <div className="mt-3 flex flex-col gap-4 rounded-card bg-paper p-5 shadow-raised" data-ctx="sheet"><Pair /></div>
      </Section>
    </main>
  );
}
