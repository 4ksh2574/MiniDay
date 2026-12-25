'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'

import { GlassLayer, type GlassMaterial, type GlassOptics } from './glass-layer'

export type GlassButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

export type GlassButtonProps = {
  children?: ReactNode
  material?: GlassMaterial
  size?: GlassButtonSize
  /** Clear glass: how much of the tint covers the backdrop (0–1). */
  tint?: number
  /** Clear glass: backdrop frost blur in px. */
  blur?: number
  /** Clear glass: repaint the backdrop every frame. */
  live?: boolean
  /** Clear glass: CSS selector of the ancestor whose content is refracted. */
  backdrop?: string
  /** Clear glass: CSS selector of elements omitted from snapshot capture. */
  except?: string
  /** Optional icon displayed inside the pill. */
  icon?: ReactNode
  /** Where the icon appears relative to the label. Default: 'start'. */
  iconPosition?: 'start' | 'end'
  /** Allow holding and pulling the glass button like gel. Default: true. */
  pull?: boolean
  /** Fine-tuning glass optics. */
  optics?: GlassOptics
  className?: string
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>

const sizes: Record<GlassButtonSize, string> = {
  xs: 'h-7 px-3 text-xs gap-1.5 [&_svg]:size-3.5',
  sm: 'h-8 px-3.5 text-[13px] gap-1.5 [&_svg]:size-3.5',
  md: 'h-10 px-5 text-sm gap-2 [&_svg]:size-4',
  lg: 'h-12 px-6 text-[15px] gap-2 [&_svg]:size-[18px]',
  xl: 'h-14 px-8 text-base gap-2.5 [&_svg]:size-5',
}

const iconOnlySizes: Record<GlassButtonSize, string> = {
  xs: 'size-7 p-0 [&_svg]:size-3.5',
  sm: 'size-8 p-0 [&_svg]:size-4',
  md: 'size-10 p-0 [&_svg]:size-4',
  lg: 'size-12 p-0 [&_svg]:size-[18px]',
  xl: 'size-14 p-0 [&_svg]:size-5',
}

const fallbackFrame: Record<GlassMaterial, string> = {
  clear:
    'border border-black/10 bg-white/60 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/12',
  tinted: '',
}

const HAS_TEXT_COLOR_RE =
  /(?:^|\s)(?:[a-z0-9-]+:)*text-(?:white|black|current|inherit|transparent|\[|neutral|slate|zinc|gray|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:[-/\s]|$)/

export function GlassButton({
  children,
  material = 'clear',
  size = 'md',
  tint,
  blur,
  live,
  backdrop,
  except,
  icon,
  iconPosition = 'start',
  pull = true,
  optics,
  disabled = false,
  className = '',
  type = 'button',
  ...rest
}: GlassButtonProps) {
  const isIconOnly = children === undefined || children === null || children === ''
  const sizeClasses = isIconOnly ? iconOnlySizes[size] : sizes[size]
  const hasExplicitText = HAS_TEXT_COLOR_RE.test(className)

  const defaultTextTone = hasExplicitText
    ? ''
    : material === 'clear'
      ? 'text-neutral-900 dark:text-white data-[glass-tone=dark]:text-white [html:not(.dark)_&][data-glass-tone=light]:text-neutral-900 dark:[text-shadow:0_1px_2px_rgba(0,0,0,0.45)]'
      : 'text-white'

  const iconEl = icon ? (
    <span aria-hidden="true" className="relative z-10 inline-flex shrink-0 items-center justify-center">
      {icon}
    </span>
  ) : null

  return (
    <button
      type={type}
      data-glass-host=""
      disabled={disabled}
      className={`relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 ${sizeClasses} ${fallbackFrame[material]} ${defaultTextTone} ${className}`}
      {...rest}
    >
      <GlassLayer
        material={material}
        tint={tint}
        blur={blur}
        live={live}
        backdrop={backdrop}
        except={except}
        pull={pull}
        optics={optics}
        disabled={disabled}
      />
      {iconPosition === 'start' && iconEl}
      {!isIconOnly && <span className="relative z-10 inline-flex items-center">{children}</span>}
      {iconPosition === 'end' && iconEl}
    </button>
  )
}

export default GlassButton
