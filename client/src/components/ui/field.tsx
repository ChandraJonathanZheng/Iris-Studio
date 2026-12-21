// Form controls. Field wires label, hint and error onto its single child by cloning it.
import { cloneElement, forwardRef, type InputHTMLAttributes, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type ControlProps = { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean | 'true' | 'false' };

export function Field({ id, label, hint, error, required, children }: {
  id: string; label: ReactNode; hint?: ReactNode; error?: ReactNode; required?: boolean; children: ReactElement<ControlProps>;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [children.props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold text-forest">
        {label}{required && <span aria-hidden="true" className="ms-1 text-danger">*</span>}
      </label>
      {cloneElement(children, { id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : children.props['aria-invalid'] })}
      {hint && <p id={hintId} className="m-0 text-caption text-muted">{hint}</p>}
      {error && <p id={errorId} role="alert" className="m-0 text-danger text-sm font-bold">✕ {error}</p>}
    </div>
  );
}

const control = [
  'w-full rounded-icon bg-paper px-3 text-base text-forest ring-1 ring-control border-0',
  'placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest focus-visible:ring-2 focus-visible:ring-forest',
  'aria-invalid:ring-2 aria-invalid:ring-danger disabled:bg-wash disabled:text-muted disabled:cursor-not-allowed',
].join(' ');

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...p }, ref) => <input ref={ref} className={cn(control, 'h-12', className)} {...p} />,
);
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...p }, ref) => <textarea ref={ref} className={cn(control, 'min-h-24 py-3', className)} {...p} />,
);
Textarea.displayName = 'Textarea';

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...p }, ref) => <select ref={ref} className={cn(control, 'h-12', className)} {...p} />,
);
Select.displayName = 'Select';

type ChoiceProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode };

function choice(type: 'checkbox' | 'radio') {
  const C = forwardRef<HTMLInputElement, ChoiceProps>(({ label, className, ...p }, ref) => (
    <label className={cn('inline-flex min-h-11 cursor-pointer items-center gap-3 text-base text-forest', className)}>
      <input ref={ref} type={type} className="size-5 shrink-0 accent-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest" {...p} />
      <span>{label}</span>
    </label>
  ));
  C.displayName = type === 'checkbox' ? 'Checkbox' : 'Radio';
  return C;
}
export const Checkbox = choice('checkbox');
export const Radio = choice('radio');

type SwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'role'> & { checked: boolean; onCheckedChange: (next: boolean) => void };

/** role=switch button; Space and Enter toggle it natively. The 44px hit area is the ::before. */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(({ checked, onCheckedChange, className, onClick, ...p }, ref) => (
  <button
    ref={ref}
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) onCheckedChange(!checked); }}
    className={cn(
      'relative flex h-6 w-11 shrink-0 cursor-pointer items-center justify-start rounded-full border-0 bg-control p-0.5',
      'before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[""]',
      'aria-checked:justify-end aria-checked:bg-forest',
      'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...p}
  >
    <span aria-hidden="true" className="size-5 rounded-full bg-cream" />
  </button>
));
Switch.displayName = 'Switch';
