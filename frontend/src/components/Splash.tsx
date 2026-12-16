import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'

export interface SplashStep { key: string; ar: string; en: string; done: boolean }

export function AnimatedMark({ size = 64 }: { size?: number }) {
  const reduce = useReducedMotion()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="ayatMark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--violet)" />
          <stop offset="100%" stopColor="var(--cyan)" />
        </linearGradient>
      </defs>
      <motion.rect
        x="2" y="2" width="60" height="60" rx="18" fill="url(#ayatMark)"
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduce ? 0 : 0.7, ease: 'easeOut' }}
      />
      <motion.path
        d="M20 46 L32 18 L44 46 M25 38 H39"
        fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 } as any}
        animate={{ pathLength: 1 } as any}
        transition={{ duration: reduce ? 0 : 1.1, ease: 'easeInOut' }}
      />
    </svg>
  )
}

const CHARACTERS = [
  { ar: 'آيه تسويق', en: 'Aya Marketing', img: './characters/aya-marketing.webp', ring: 'rgba(124,92,255,.55)', tint: 'rgba(124,92,255,.16)', pill: 'pill-marketing' },
  { ar: 'آيه محتوى', en: 'Aya Content', img: './characters/aya-content.webp', ring: 'rgba(236,72,153,.55)', tint: 'rgba(236,72,153,.14)', pill: 'pill-content' },
  { ar: 'آيه بيزنس', en: 'Aya Business', img: './characters/aya-business.webp', ring: 'rgba(34,211,238,.55)', tint: 'rgba(34,211,238,.14)', pill: 'pill-business' }
]

/**
 * Startup screen. The reveal is driven by the real startup progress, not a timer: the wordmark
 * lands with the first step, the three characters with the session restore, the product pills with
 * the settings load. Skippable, and reduced-motion turns every transition off.
 */
export default function Splash({ steps, progress, onSkip }: { steps: SplashStep[]; progress: number; onSkip: () => void }) {
  const { locale } = useI18n()
  const reduce = useReducedMotion()
  const [blink, setBlink] = useState(false)

  useEffect(() => {
    if (reduce) return
    const timer = setInterval(() => setBlink((value) => !value), 2400)
    return () => clearInterval(timer)
  }, [reduce])

  const showWordmark = progress >= 0
  const showCharacters = progress >= 20 || reduce
  const showPills = progress >= 45 || reduce

  const rise = (delay: number, distance = 18) => ({
    initial: { opacity: 0, y: distance },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduce ? 0 : 0.55, delay: reduce ? 0 : delay, ease: 'easeOut' as const }
  })

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center overflow-y-auto bg-bg px-4 py-4 sm:px-6"
      role="status"
      aria-live="polite"
    >
      <motion.div
        className="pointer-events-none absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.85 }}
        transition={{ duration: 0.8 }}
        style={{
          background:
            'radial-gradient(760px 420px at 50% 0%, rgba(124,92,255,.42) 0%, transparent 65%), radial-gradient(620px 380px at 82% 82%, rgba(34,211,238,.20) 0%, transparent 70%)'
        }}
      />

      <div className="relative my-auto flex w-full max-w-4xl shrink-0 flex-col items-center gap-4 text-center">
        {showWordmark ? (
          <motion.div {...rise(0)} className="flex flex-col items-center gap-3">
            <AnimatedMark size={60} />
            <h1 className="text-3xl font-extrabold leading-none tracking-tight sm:text-4xl">
              <span className="gradient-text">AYAT</span>{' '}
              <span className="text-ink">ELECTROPI</span>
            </h1>
            <p className="text-xl font-extrabold leading-none">آيات إلكتروني</p>
            <p className="max-w-md text-[11px] leading-5 text-muted sm:text-xs">
              From Company Intelligence to Sales Opportunities · من ذكاء الشركات إلى الفرص البيعية
            </p>
          </motion.div>
        ) : null}

        {showCharacters ? (
          <div className="flex w-full shrink-0 items-end justify-center gap-2 sm:gap-4">
            {CHARACTERS.map((character, index) => (
              <motion.div
                key={character.en}
                {...rise(0.05 + index * 0.12, 26)}
                className="flex w-1/3 max-w-[168px] shrink-0 flex-col items-center justify-end gap-1 rounded-2xl border p-1.5"
                style={{ borderColor: character.ring, background: `linear-gradient(180deg, ${character.tint} 0%, rgba(255,255,255,0.02) 100%)` }}
              >
                <motion.img
                  src={character.img}
                  alt={locale === 'ar' ? character.ar : character.en}
                  className="h-24 w-auto shrink-0 select-none object-contain drop-shadow-[0_16px_26px_rgba(11,16,48,0.55)] sm:h-32"
                  animate={reduce ? undefined : { y: [0, -5, 0] }}
                  transition={{ duration: 5 + index, repeat: reduce ? 0 : Infinity, ease: 'easeInOut' }}
                  draggable={false}
                />
                <span className="mt-2 truncate text-[10px] font-bold text-ink">{locale === 'ar' ? character.ar : character.en}</span>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="h-20 shrink-0 sm:h-24" aria-hidden />
        )}

        {showPills ? (
          <motion.div {...rise(0.1)} className="flex flex-wrap items-center justify-center gap-2">
            {CHARACTERS.map((character) => (
              <span
                key={character.en}
                className={`${character.pill} rounded-xl px-3 py-1.5 text-[11px] font-bold text-white shadow-glow`}
              >
                {locale === 'ar' ? character.ar : character.en}
              </span>
            ))}
          </motion.div>
        ) : null}

        <div className="w-[min(560px,92vw)]">
          <div className="mb-2 flex items-baseline justify-between text-[11px] text-muted">
            <span>جاري تشغيل آيات إلكتروني … Launching Ayat ElectroPi</span>
            <span className="font-bold text-ink">{Math.round(progress)}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-violet via-cyan to-violet"
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(progress, 4)}%` }}
              transition={{ duration: reduce ? 0 : 0.45 }}
            />
          </div>
          <ul className="mt-3 grid gap-1 text-start text-[11px] sm:grid-cols-3">
            {steps.map((step) => (
              <li key={step.key} className={step.done ? 'text-ok' : 'text-muted'}>
                {step.done ? '✓' : '•'} {locale === 'ar' ? step.ar : step.en}
              </li>
            ))}
          </ul>
        </div>

        <button
          onClick={onSkip}
          className="min-h-11 rounded-lg px-4 text-[11px] text-muted underline decoration-dotted hover:text-ink"
        >
          <span aria-hidden className={blink ? 'opacity-40' : 'opacity-100'}>●</span> تخطي · Skip
        </button>
      </div>
    </div>
  )
}
