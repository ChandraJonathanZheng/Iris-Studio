// Taman Pagi button family (docs/ButtonAndMotionDesignSystem.md §4). Transform-only motion, every
// transform sits behind `motion-safe:` so reduced motion shows no hover or press movement at all.
// Icon motions target the `ic-<name>` classes that <Icon> emits (arbitrary variants on the button).
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const base = [
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer select-none',
  'rounded-button font-bold no-underline',
  'transition-[translate,scale,rotate,background-color,color,border-color,box-shadow,background-size] duration-160 ease-button',
  '[&_.ic]:shrink-0 [&_.ic]:transition-transform [&_.ic]:duration-160 [&_.ic]:ease-button',
  'focus-visible:outline-3 focus-visible:outline-forest focus-visible:outline-offset-3',
  // disabled: dashed outline so the state is not hue alone, and nothing moves
  'disabled:bg-wash disabled:text-forest/50 disabled:border disabled:border-dashed disabled:border-forest/35',
  'disabled:shadow-none disabled:cursor-not-allowed disabled:translate-0 disabled:scale-100 disabled:bg-none',
  // link-buttons (<a>) cannot be :disabled; aria-disabled gives them the same look and no movement
  'aria-disabled:bg-wash aria-disabled:text-forest/50 aria-disabled:border aria-disabled:border-dashed aria-disabled:border-forest/35',
  'aria-disabled:shadow-none aria-disabled:cursor-not-allowed aria-disabled:pointer-events-none aria-disabled:translate-0 aria-disabled:scale-100 aria-disabled:bg-none',
].join(' ');

export const buttonVariants = cva(base, {
  variants: {
    variant: {
      primary: [
        'bg-forest text-cream border border-forest shadow-[0_1px_2px_rgb(36_69_47/.12)]',
        'motion-safe:not-disabled:hover:[&_.ic-arrow]:translate-x-1 motion-safe:not-disabled:hover:[&_.ic-chev]:translate-x-1',
        'motion-safe:not-disabled:active:translate-y-px motion-safe:not-disabled:active:scale-[.97] not-disabled:active:shadow-none',
      ].join(' '),
      secondary: [
        'bg-transparent text-forest border-[1.5px] border-forest',
        'not-disabled:hover:bg-forest/9',
        'motion-safe:not-disabled:active:scale-99 not-disabled:active:shadow-[inset_0_2px_5px_rgb(36_69_47/.18)]',
      ].join(' '),
      ghost: [
        'bg-transparent text-forest border-0',
        'not-disabled:hover:bg-forest/6',
        'after:absolute after:inset-x-4 after:bottom-1.5 after:h-0.5 after:bg-forest after:origin-left after:scale-x-0',
        'after:transition-transform after:duration-200 after:ease-button disabled:after:hidden',
        'motion-safe:not-disabled:hover:after:scale-x-100 motion-safe:not-disabled:active:scale-98',
      ].join(' '),
      warn: [
        'bg-gold-soft text-forest border-[1.5px] border-gold',
        'not-disabled:hover:bg-gold/42',
        'motion-safe:not-disabled:hover:[&_.ic-back]:-translate-x-1 motion-safe:not-disabled:active:scale-98',
      ].join(' '),
      danger: [
        'bg-transparent text-danger border-[1.5px] border-danger',
        'not-disabled:hover:bg-danger/8',
        'motion-safe:not-disabled:hover:[&_.ic-trash]:translate-x-0.5 motion-safe:not-disabled:hover:[&_.ic-x]:translate-x-0.5',
        'motion-safe:not-disabled:active:translate-y-px motion-safe:not-disabled:active:scale-[.985] not-disabled:active:duration-90',
      ].join(' '),
      dangerSolid: [
        'bg-danger text-cream border border-danger',
        'not-disabled:hover:bg-danger/90',
        'motion-safe:not-disabled:hover:[&_.ic-trash]:translate-x-0.5 motion-safe:not-disabled:hover:[&_.ic-x]:translate-x-0.5',
        'motion-safe:not-disabled:active:translate-y-px motion-safe:not-disabled:active:scale-[.985] not-disabled:active:duration-90',
      ].join(' '),
      quick: [
        'bg-forest text-cream border border-forest rounded-full',
        'motion-safe:not-disabled:hover:scale-x-104',
        '[&_.ic]:duration-200 [&_.ic]:ease-spring motion-safe:not-disabled:active:[&_.ic-plus]:rotate-90',
      ].join(' '),
      link: [
        'bg-transparent text-forest border-0 rounded-none',
        'bg-[linear-gradient(var(--color-forest),var(--color-forest))] bg-no-repeat bg-[position:0_calc(50%+.8em)] bg-[size:0%_2px]',
        'transition-[background-size,translate] duration-220',
        'not-disabled:hover:bg-[size:100%_2px]',
        'motion-safe:not-disabled:hover:[&_.ic-arrow]:translate-x-1 motion-safe:not-disabled:hover:[&_.ic-chev]:translate-x-1',
        'disabled:bg-transparent disabled:border-0 aria-disabled:bg-transparent aria-disabled:border-0',
      ].join(' '),
    },
    size: {
      sm: 'h-10 px-4 text-sm leading-[1.3] max-nav:h-11',
      md: 'h-11 px-5 text-base leading-[1.3]',
      lg: 'h-12 px-6 text-base leading-[1.3]',
    },
  },
  compoundVariants: [
    // the link has no box, but keeps the touch height through min-h
    // (compound classes come after the size classes, so tailwind-merge lets px-0 h-auto beat h-10 px-4)
    { variant: 'link', size: 'sm', className: 'h-auto px-0 min-h-10 max-nav:h-auto max-nav:min-h-11' },
    { variant: 'link', size: 'md', className: 'h-auto px-0 min-h-11' },
    { variant: 'link', size: 'lg', className: 'h-auto px-0 min-h-12' },
  ],
  defaultVariants: { variant: 'primary', size: 'md' },
});

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, asChild, className, type, ...rest }, ref,
) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp ref={ref} data-variant={variant ?? 'primary'} data-size={size ?? 'md'}
      type={asChild ? undefined : type ?? 'button'} className={cn(buttonVariants({ variant, size }), className)} {...rest} />
  );
});

const iconButtonVariants = cva(
  [
    'relative inline-flex items-center justify-center min-h-11 min-w-11 rounded-icon cursor-pointer text-forest',
    'transition-[background-color,color,box-shadow] duration-160 ease-button',
    '[&_svg]:transition-transform [&_svg]:duration-260 [&_svg]:ease-spring',
    'motion-safe:not-disabled:hover:[&_svg]:rotate-8',
    'motion-safe:not-disabled:active:[&_svg]:translate-y-0.5 motion-safe:not-disabled:active:[&_svg]:scale-85 not-disabled:active:[&_svg]:duration-90',
    'focus-visible:outline-3 focus-visible:outline-forest focus-visible:outline-offset-3',
    'disabled:opacity-50 disabled:cursor-not-allowed',
  ].join(' '),
  {
    variants: {
      variant: {
        outline: 'bg-cream ring-1 ring-line',
        flat: 'bg-transparent not-disabled:hover:bg-forest/7',
        danger: 'bg-transparent text-danger ring-1 ring-danger not-disabled:hover:bg-danger/8',
      },
    },
    defaultVariants: { variant: 'outline' },
  },
);

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof iconButtonVariants> & { label: string; asChild?: boolean };

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant, asChild, className, type, ...rest }, ref,
) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp ref={ref} data-variant={variant ?? 'outline'} aria-label={label}
      type={asChild ? undefined : type ?? 'button'} className={cn(iconButtonVariants({ variant }), className)} {...rest} />
  );
});
