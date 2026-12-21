// /__ui: component gallery for the Taman Pagi primitives. Dev and mock builds only (see App.tsx);
// public on purpose, so it works without signing in. Grows with each phase.
import { useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { Button, IconButton, type ButtonProps } from '@/components/ui/button';
import { SaveButton } from '@/components/ui/save-button';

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
      <h2 className="mb-4 font-serif text-h2 font-bold">{title}</h2>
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

export function UiGallery() {
  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 text-forest">
      <h1 className="mb-8 font-serif text-h1 font-bold">UI gallery</h1>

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

      <Section title="Inside legacy containers">
        <Row ctx="free"><span className="text-caption text-muted">free-standing</span><Pair /></Row>
        <div className="card" data-ctx="card"><Pair /></div>
        <div className="sheet static mt-3" data-ctx="sheet"><Pair /></div>
        <form className="au-form mt-3" data-ctx="au-form" onSubmit={(e) => e.preventDefault()}><Pair /></form>
      </Section>
    </main>
  );
}
