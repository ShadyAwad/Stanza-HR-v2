import type { ComponentPropsWithRef } from 'react';
import { cn } from '../../lib/utils';

export type SurfaceVariant = 'auto' | 'solid' | 'glass' | 'transparent';
export function Surface({ variant = 'auto', className, module = false, ...props }:
  ComponentPropsWithRef<'section'> & { variant?: SurfaceVariant; module?: boolean }) {
  return <section className={cn('stanza-surface', module && 'stanza-module-panel', className)} data-surface={module ? undefined : variant} {...props} />;
}
