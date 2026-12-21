import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Mirrors the theme keys in styles/theme.css so tailwind-merge tells `text-h1` (size) from `text-forest` (colour).
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['over', 'caption', 'h1', 'h2', 'count'],
      radius: ['inner', 'card', 'icon', 'button'],
      shadow: ['soft', 'raised', 'nav'],
      breakpoint: ['sm', 'nav', 'wide'],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
