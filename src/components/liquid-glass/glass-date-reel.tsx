'use client'

import { bindScrollPicker } from '@ui-sdk/core'
import { daysInMonth, monthNames } from '@ui-sdk/react/date'
import {
  DateInput,
  createDateInputController,
  type DateInputController,
  type DateInputSegmentData,
  type DateInputValueChangeReason,
} from '@ui-sdk/react/date-input'
import { rubberBand } from '@ui-sdk/react/gesture'
import { Listbox, ListboxItem } from '@ui-sdk/react/listbox'
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

export type GlassDateReelProps = {
  /** UI SDK DateInput controller from `createDateInputController()`. */
  controller?: DateInputController
  /** Controlled ISO local date-time (`YYYY-MM-DDTHH:mm`). */
  value?: string | null
  /** Initial ISO local date-time (`YYYY-MM-DDTHH:mm`). */
  defaultValue?: string | null
  /** Called once a reel rests on a new value (or after controller updates). */
  onValueChange?: (value: string | null) => void
  /** Minute increment on the minute drum. Default: `1`. */
  minuteStep?: number
  /** Earliest year shown on the year drum. Default: `2024`. */
  minYear?: number
  /** Latest year shown on the year drum. Default: `2036`. */
  maxYear?: number
  /** Locale override; defaults to `<html lang>` / browser locale. */
  locale?: string
  /** Force 12-hour or 24-hour clock; defaults to locale preference. */
  hourCycle?: 12 | 24
  disabled?: boolean
  readOnly?: boolean
  required?: boolean
  name?: string
  form?: string
  className?: string
  'aria-label'?: string
  'aria-labelledby'?: string
}

type ReelOption = {
  value: string
  num: number
  label: string
}

type EditableSegmentType = 'year' | 'month' | 'day' | 'hour' | 'minute' | 'dayPeriod'

const pad2 = (n: number) => String(n).padStart(2, '0')

function resolveDocumentLocale(explicit?: string): string {
  if (explicit) return explicit
  if (typeof document !== 'undefined' && document.documentElement.lang) {
    return document.documentElement.lang
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language
  }
  return 'en-US'
}

function getDayPeriodLabels(locale: string): [string, string] {
  try {
    const fmt = new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      hourCycle: 'h12',
      timeZone: 'UTC',
    })
    const pick = (hour: number) =>
      fmt.formatToParts(Date.UTC(2026, 0, 1, hour)).find((p) => p.type === 'dayPeriod')?.value
    return [pick(0) ?? 'AM', pick(12) ?? 'PM']
  } catch {
    return ['AM', 'PM']
  }
}

function parseIsoDateTime(iso: string | null | undefined): {
  year: number
  month: number
  day: number
  hour24: number
  minute: number
} {
  const m =
    typeof iso === 'string'
      ? /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso.trim())
      : null
  if (m) {
    return {
      year: Number(m[1]),
      month: Number(m[2]),
      day: Number(m[3]),
      hour24: m[4] !== undefined ? Number(m[4]) : 0,
      minute: m[5] !== undefined ? Number(m[5]) : 0,
    }
  }
  const now = new Date()
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    hour24: now.getHours(),
    minute: now.getMinutes(),
  }
}

const columnWidthClass = (type: EditableSegmentType): string => {
  switch (type) {
    case 'month':
      return 'w-[4.25rem] sm:w-[4.75rem]'
    case 'year':
      return 'w-[4.15rem] sm:w-[4.6rem]'
    case 'dayPeriod':
      return 'w-[3.25rem] sm:w-[3.6rem]'
    default:
      return 'w-[3.1rem] sm:w-[3.4rem]'
  }
}

interface ReelColumnProps {
  label: string
  type: EditableSegmentType
  options: ReelOption[]
  selectedValue: string
  disabled?: boolean
  readOnly?: boolean
  sweepId: number
  staggerMs: number
  onSelectValue: (num: number, immediate: boolean) => void
}

function ReelColumn({
  label,
  type,
  options,
  selectedValue,
  disabled = false,
  readOnly = false,
  sweepId,
  staggerMs,
  onSelectValue,
}: ReelColumnProps) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const stretchRef = useRef<HTMLDivElement | null>(null)
  const [displayedValue, setDisplayedValue] = useState(selectedValue)
  const lastSweepRef = useRef(sweepId)
  const optionsRef = useRef(options)
  optionsRef.current = options
  const onSelectRef = useRef(onSelectValue)
  onSelectRef.current = onSelectValue

  // Sync displayed selection sequentially when triggered imperatively via controller,
  // or immediately on direct reel interaction / mount.
  useEffect(() => {
    const isNewSweep = sweepId !== lastSweepRef.current
    lastSweepRef.current = sweepId
    if (!isNewSweep || staggerMs <= 0) {
      setDisplayedValue(selectedValue)
      return
    }
    const timer = window.setTimeout(() => {
      setDisplayedValue(selectedValue)
    }, staggerMs)
    return () => window.clearTimeout(timer)
  }, [selectedValue, sweepId, staggerMs])

  // Bind UI SDK wheel scroll-snap & velocity coasting
  useLayoutEffect(() => {
    const listEl = listRef.current
    if (!listEl) return
    return bindScrollPicker(listEl, {
      onSelect: (index) => {
        const picked = optionsRef.current[index]
        if (!picked || disabled || readOnly) return
        setDisplayedValue(picked.value)
        onSelectRef.current(picked.num, false)
      },
    })
  }, [disabled, readOnly])

  // Over-drag rubber-band stretch past top/bottom ends (mouse + touch)
  useEffect(() => {
    const listEl = listRef.current
    const stretchEl = stretchRef.current
    if (!listEl || !stretchEl || disabled || readOnly) return

    let active = false
    let pointerId = -1
    let lastClientY = 0
    let overshoot = 0
    let prevScrollTop = 0

    const applyStretch = (px: number, animate: boolean) => {
      stretchEl.style.transition = animate
        ? 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none'
      stretchEl.style.transform = px === 0 ? 'translate3d(0, 0, 0)' : `translate3d(0, ${px}px, 0)`
    }

    const stepOvershoot = (clientY: number) => {
      const dy = clientY - lastClientY
      lastClientY = clientY
      const maxScroll = Math.max(0, listEl.scrollHeight - listEl.clientHeight)
      const atTop = listEl.scrollTop <= 0.5
      const atBottom = listEl.scrollTop >= maxScroll - 0.5

      if (overshoot > 0 || (atTop && dy > 0)) {
        overshoot = Math.max(0, overshoot + dy)
      } else if (overshoot < 0 || (atBottom && dy < 0)) {
        overshoot = Math.min(0, overshoot + dy)
      } else {
        overshoot = 0
      }

      if (overshoot !== 0) {
        const damped = Math.sign(overshoot) * rubberBand(Math.abs(overshoot), 42)
        applyStretch(damped, false)
      } else if (prevScrollTop !== listEl.scrollTop) {
        applyStretch(0, false)
      }
      prevScrollTop = listEl.scrollTop
    }

    const finishDrag = () => {
      if (!active) return
      active = false
      pointerId = -1
      if (overshoot !== 0) {
        overshoot = 0
        applyStretch(0, true)
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      active = true
      pointerId = e.pointerId
      lastClientY = e.clientY
      overshoot = 0
      prevScrollTop = listEl.scrollTop
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!active || e.pointerId !== pointerId) return
      stepOvershoot(e.clientY)
    }

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0]
      if (!t) return
      active = true
      lastClientY = t.clientY
      overshoot = 0
      prevScrollTop = listEl.scrollTop
    }

    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0]
      if (!active || !t) return
      stepOvershoot(t.clientY)
    }

    listEl.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerup', finishDrag, { passive: true })
    window.addEventListener('pointercancel', finishDrag, { passive: true })
    listEl.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', finishDrag, { passive: true })
    window.addEventListener('touchcancel', finishDrag, { passive: true })

    return () => {
      listEl.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', finishDrag)
      window.removeEventListener('pointercancel', finishDrag)
      listEl.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', finishDrag)
      window.removeEventListener('touchcancel', finishDrag)
    }
  }, [disabled, readOnly])

  const handleListboxChange = useCallback(
    (nextVal: string | null) => {
      if (!nextVal || disabled || readOnly) return
      const picked = optionsRef.current.find((o) => o.value === nextVal)
      if (!picked) return
      setDisplayedValue(picked.value)
      onSelectRef.current(picked.num, true)
    },
    [disabled, readOnly],
  )

  return (
    <div
      className={`glass-reel-viewport relative overflow-hidden select-none ${columnWidthClass(type)}`}
    >
      <div ref={stretchRef} className="will-change-transform">
        <Listbox
          ref={listRef}
          aria-label={label}
          keepInView={false}
          loop={false}
          orientation="vertical"
          disabled={disabled}
          readOnly={readOnly}
          value={displayedValue}
          onValueChange={handleListboxChange}
          className="glass-reel-list scrollbar-none relative w-full cursor-grab active:cursor-grabbing outline-none"
        >
          {options.map((opt) => {
            const isSelected = opt.value === displayedValue
            return (
              <ListboxItem
                key={opt.value}
                value={opt.value}
                label={opt.label}
                className={`glass-reel-item flex w-full items-center justify-center px-1.5 text-[15px] sm:text-base tabular-nums whitespace-nowrap outline-none transition-colors duration-150 ${
                  isSelected
                    ? 'font-semibold text-neutral-950 dark:text-white'
                    : 'font-medium text-neutral-600 hover:text-neutral-900 dark:text-white/65 dark:hover:text-white/90'
                }`}
              >
                {opt.label}
              </ListboxItem>
            )
          })}
        </Listbox>
      </div>
    </div>
  )
}

export function GlassDateReel({
  controller,
  value,
  defaultValue,
  onValueChange,
  minuteStep = 1,
  minYear = 2024,
  maxYear = 2036,
  locale,
  hourCycle,
  disabled = false,
  readOnly = false,
  required = false,
  name,
  form,
  className = '',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: GlassDateReelProps) {
  const [fallbackController] = useState(createDateInputController)
  const activeController = controller ?? fallbackController

  const [docLocale, setDocLocale] = useState(() => resolveDocumentLocale(locale))
  const effectiveLocale = locale ?? docLocale

  // Watch <html lang> changes dynamically when `locale` prop is not passed
  useEffect(() => {
    setDocLocale(resolveDocumentLocale(locale))
    if (locale || typeof document === 'undefined') return
    const observer = new MutationObserver(() => {
      setDocLocale(resolveDocumentLocale())
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang'],
    })
    return () => observer.disconnect()
  }, [locale])

  const sweepIdRef = useRef(0)
  const [sweepState, setSweepState] = useState({ id: 0, sequential: false })
  const restTimerRef = useRef<number | null>(null)
  const isWheelOriginRef = useRef(false)
  const onValueChangeRef = useRef(onValueChange)
  onValueChangeRef.current = onValueChange

  const scheduleRestCommit = useCallback((nextVal: string | null, delayMs: number) => {
    if (restTimerRef.current !== null) {
      window.clearTimeout(restTimerRef.current)
    }
    restTimerRef.current = window.setTimeout(() => {
      restTimerRef.current = null
      onValueChangeRef.current?.(nextVal)
    }, delayMs)
  }, [])

  useEffect(() => {
    return () => {
      if (restTimerRef.current !== null) {
        window.clearTimeout(restTimerRef.current)
      }
    }
  }, [])

  // Emit settled initial value in the browser once mounted
  const didMountCommitRef = useRef(false)
  useEffect(() => {
    if (didMountCommitRef.current) return
    didMountCommitRef.current = true
    const raf = window.requestAnimationFrame(() => {
      const initialVal = activeController.getValue()
      if (initialVal !== null) {
        onValueChangeRef.current?.(initialVal)
      }
    })
    return () => window.cancelAnimationFrame(raf)
  }, [activeController])

  const handleDateInputChange = useCallback(
    (
      nextVal: string | null,
      details: { reason: DateInputValueChangeReason },
    ) => {
      const fromWheel = isWheelOriginRef.current
      isWheelOriginRef.current = false

      if (!fromWheel && details.reason === 'imperative') {
        const nextId = ++sweepIdRef.current
        setSweepState({ id: nextId, sequential: true })
        scheduleRestCommit(nextVal, 260)
        return
      }

      scheduleRestCommit(nextVal, 110)
    },
    [scheduleRestCommit],
  )

  const monthShortNames = useMemo(
    () => monthNames(effectiveLocale, 'short'),
    [effectiveLocale],
  )
  const periodNames = useMemo(
    () => getDayPeriodLabels(effectiveLocale),
    [effectiveLocale],
  )

  const step = Math.max(1, Math.min(30, Math.floor(minuteStep)))

  const applySegmentChange = useCallback(
    (
      currentIso: string | null,
      segType: EditableSegmentType,
      pickedNum: number,
      uses12h: boolean,
      immediate: boolean,
    ) => {
      const parts = parseIsoDateTime(currentIso ?? defaultValue ?? value)
      let { year, month, day, hour24, minute } = parts

      switch (segType) {
        case 'year':
          year = pickedNum
          break
        case 'month':
          month = pickedNum
          break
        case 'day':
          day = pickedNum
          break
        case 'hour':
          if (uses12h) {
            const isPm = hour24 >= 12
            hour24 = (pickedNum % 12) + (isPm ? 12 : 0)
          } else {
            hour24 = pickedNum
          }
          break
        case 'dayPeriod':
          if (pickedNum === 1 && hour24 < 12) hour24 += 12
          if (pickedNum === 0 && hour24 >= 12) hour24 -= 12
          break
        case 'minute':
          minute = pickedNum
          break
      }

      const maxD = daysInMonth(year, month)
      if (day > maxD) day = maxD

      const nextIso = `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour24)}:${pad2(minute)}`
      isWheelOriginRef.current = true
      activeController.setValue(nextIso, { reason: 'input-change' })
      scheduleRestCommit(nextIso, immediate ? 20 : 120)
    },
    [activeController, defaultValue, scheduleRestCommit, value],
  )

  return (
    <DateInput
      granularity="minute"
      controller={activeController}
      value={value}
      defaultValue={defaultValue}
      onValueChange={handleDateInputChange}
      locale={locale}
      hourCycle={hourCycle}
      disabled={disabled}
      readOnly={readOnly}
      required={required}
      name={name}
      form={form}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`relative inline-flex max-w-full items-center justify-center select-none ${className}`}
    >
      {({ segments, value: currentValue, disabled: isDisabled, readOnly: isReadOnly }) => {
        const editableSegments = segments.filter(
          (s): s is DateInputSegmentData & { type: EditableSegmentType } =>
            s.editable &&
            (s.type === 'year' ||
              s.type === 'month' ||
              s.type === 'day' ||
              s.type === 'hour' ||
              s.type === 'minute' ||
              s.type === 'dayPeriod'),
        )
        const uses12h = editableSegments.some((s) => s.type === 'dayPeriod')
        const parsed = parseIsoDateTime(currentValue ?? defaultValue ?? value)
        const lowYear = Math.min(minYear, parsed.year - 1)
        const highYear = Math.max(maxYear, parsed.year + 2)

        const firstTimeIdx = editableSegments.findIndex(
          (s) => s.type === 'hour' || s.type === 'minute' || s.type === 'dayPeriod',
        )

        return (
          <div className="relative flex items-center justify-center">
            {/* Flat selection band across the reels (not glass; nothing drawn behind the reels) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 h-9 -translate-y-1/2 rounded-xl bg-black/[0.06] dark:bg-white/[0.11]"
            />

            <div className="relative z-10 flex items-center">
              {editableSegments.map((seg, idx) => {
                let options: ReelOption[] = []
                let selectedNum = seg.value ?? 0

                if (seg.type === 'month') {
                  selectedNum = seg.value ?? parsed.month
                  options = Array.from({ length: 12 }, (_, i) => {
                    const mNum = i + 1
                    return {
                      value: String(mNum),
                      num: mNum,
                      label: monthShortNames[i] ?? pad2(mNum),
                    }
                  })
                } else if (seg.type === 'day') {
                  const maxDays = Math.max(28, seg.max || 31)
                  selectedNum = Math.min(seg.value ?? parsed.day, maxDays)
                  options = Array.from({ length: maxDays }, (_, i) => {
                    const dNum = i + 1
                    return {
                      value: String(dNum),
                      num: dNum,
                      label: String(dNum),
                    }
                  })
                } else if (seg.type === 'year') {
                  selectedNum = seg.value ?? parsed.year
                  options = Array.from(
                    { length: highYear - lowYear + 1 },
                    (_, i) => {
                      const yNum = lowYear + i
                      return {
                        value: String(yNum),
                        num: yNum,
                        label: String(yNum),
                      }
                    },
                  )
                } else if (seg.type === 'hour') {
                  const minH = seg.min
                  const maxH = seg.max
                  selectedNum =
                    seg.value ??
                    (uses12h ? parsed.hour24 % 12 || 12 : parsed.hour24)
                  options = Array.from({ length: maxH - minH + 1 }, (_, i) => {
                    const hNum = minH + i
                    return {
                      value: String(hNum),
                      num: hNum,
                      label: uses12h ? String(hNum) : pad2(hNum),
                    }
                  })
                } else if (seg.type === 'minute') {
                  const rawMin = seg.value ?? parsed.minute
                  const stepped = Array.from(
                    { length: Math.ceil(60 / step) },
                    (_, i) => i * step,
                  ).filter((m) => m < 60)

                  const exactOrNearest =
                    step === 1 || stepped.includes(rawMin)
                      ? rawMin
                      : stepped.reduce((best, candidate) =>
                          Math.abs(candidate - rawMin) < Math.abs(best - rawMin)
                            ? candidate
                            : best,
                        )
                  selectedNum = exactOrNearest
                  options = stepped.map((mNum) => ({
                    value: String(mNum),
                    num: mNum,
                    label: pad2(mNum),
                  }))
                } else if (seg.type === 'dayPeriod') {
                  selectedNum = seg.value ?? (parsed.hour24 >= 12 ? 1 : 0)
                  options = [
                    { value: '0', num: 0, label: periodNames[0] },
                    { value: '1', num: 1, label: periodNames[1] },
                  ]
                }

                const showDateTimeGap = firstTimeIdx > 0 && idx === firstTimeIdx
                const showColon =
                  seg.type === 'minute' &&
                  idx > 0 &&
                  editableSegments[idx - 1]?.type === 'hour'

                return (
                  <Fragment key={seg.key}>
                    {showDateTimeGap && (
                      <span
                        aria-hidden="true"
                        className="w-2.5 sm:w-4 shrink-0"
                      />
                    )}
                    {showColon && (
                      <span
                        aria-hidden="true"
                        className="px-0.5 text-sm font-semibold text-neutral-500 dark:text-white/70 select-none"
                      >
                        :
                      </span>
                    )}
                    <ReelColumn
                      label={seg.label || seg.type}
                      type={seg.type}
                      options={options}
                      selectedValue={String(selectedNum)}
                      disabled={isDisabled}
                      readOnly={isReadOnly}
                      sweepId={sweepState.id}
                      staggerMs={sweepState.sequential ? idx * 65 : 0}
                      onSelectValue={(num, immediate) =>
                        applySegmentChange(
                          currentValue,
                          seg.type,
                          num,
                          uses12h,
                          immediate,
                        )
                      }
                    />
                  </Fragment>
                )
              })}
            </div>
          </div>
        )
      }}
    </DateInput>
  )
}

export default GlassDateReel
