// Keycap hint (⌘K). Decorative text, sized to sit inside a 44px row.
import type { ReactNode } from 'react';

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="ml-0.5 rounded-[4px] border border-line bg-paper px-1.5 py-[3px] font-sans text-over/none tracking-normal font-medium text-forest">{children}</kbd>
);
