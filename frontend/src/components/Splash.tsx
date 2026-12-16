import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { Building2, Database, GitCompareArrows, Users, Target } from 'lucide-react'
import { useI18n } from '../i18n'

export interface SplashStep { key: string; ar: string; en: string; done: boolean }

export function AnimatedMark({ size = 64 }: { size?: number }) {
  const reduce = useReducedMotion()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="ayatMark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7c5cff" />
          <stop offset="100%" stopColor="#22d3ee" />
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
  { ar: 'آيه تسويق', en: 'Aya Marketing', img: './characters/aya-marketing.webp', pill: 'pill-marketing' },
  { ar: 'آيه محتوى', en: 'Aya Content', img: './characters/aya-content.webp', pill: 'pill-content' },
  { ar: 'آيه بيزنس', en: 'Aya Business', img: './characters/aya-business.webp', pill: 'pill-business' }
]

const FEATURES = [
  { ar: 'تحليل الشركات', en: 'Company Research', Icon: Building2 },
  { ar: 'القاعدة المعرفية', en: 'Knowledge Base', Icon: Database },
  { ar: 'المقارنة الذكية', en: 'AI Matching', Icon: GitCompareArrows },
  { ar: 'جهات التواصل', en: 'Contacts Intelligence', Icon: Users },
  { ar: 'الفرص البيعية', en: 'Sales Opportunities', Icon: Target }
]

/**
 * Startup screen, built to the owner's reference: bright interior light, the three mascots large
 * across the middle with their bilingual pills, a frosted bar of the five capabilities, and the real
 * startup progress underneath. Skippable, and reduced-motion turns every transition off.
 */
export default function Splash({ steps, progress, onSkip }: { steps: SplashStep[]; progress: number; onSkip: () => void }) {
  const { locale, setLocale } = useI18n()
  const reduce = useReducedMotion()
  const [blink, setBlink] = useState(false)

  useEffect(() => {
    if (reduce) return
    const timer = setInterval(() => setBlink((value) => !value), 2400)
    return () => clearInterval(timer)
  }, [reduce])

  const showCharacters = progress >= 20 || reduce
  const showFeatures = progress >= 45 || reduce
  const rise = (delay: number, distance = 16) => ({
    initial: { opacity: 0, y: distance },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduce ? 0 : 0.5, delay: reduce ? 0 : delay, ease: 'easeOut' as const }
  })

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col overflow-y-auto"
      role="status"
      aria-live="polite"
      style={{
        background:
          'radial-gradient(900px 520px at 50% -10%, #ffffff 0%, rgba(255,255,255,0) 62%),' +
          'radial-gradient(760px 460px at 82% 18%, rgba(186,214,255,0.55) 0%, rgba(255,255,255,0) 70%),' +
          'radial-gradient(700px 420px at 12% 84%, rgba(214,225,255,0.6) 0%, rgba(255,255,255,0) 72%),' +
          'linear-gradient(170deg, #f7faff 0%, #eef3ff 42%, #e6ecfb 100%)'
      }}
    >
      {/* soft light rays */}
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{ background: 'conic-gradient(from 200deg at 50% -20%, rgba(255,255,255,0.9), rgba(198,220,255,0.35) 22%, rgba(255,255,255,0) 46%, rgba(226,232,255,0.5) 70%, rgba(255,255,255,0))' }}
      />

      <div className="relative flex min-h-full flex-col">
        {/* window chrome + language toggle */}
        <div className="flex items-center justify-between px-4 pt-3 sm:px-6">
          <div className="flex items-center gap-1.5" aria-hidden>
            <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
            <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
            <span className="h-3 w-3 rounded-full bg-[#28c840]" />
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-[#c9d6f2] bg-white/80 p-0.5 text-[11px] shadow-sm">
            <button onClick={() => setLocale('en')} className={`min-h-9 rounded-lg px-2.5 ${locale === 'en' ? 'btn-primary' : 'text-[#5c6685]'}`}>EN</button>
            <button onClick={() => setLocale('ar')} className={`min-h-9 rounded-lg px-2.5 ${locale === 'ar' ? 'btn-primary' : 'text-[#5c6685]'}`}>عربي</button>
          </div>
        </div>

        {/* wordmark */}
        <motion.div {...rise(0)} className="mt-2 flex flex-col items-center gap-1 px-4 text-center">
          <h1 className="display-face text-2xl font-extrabold leading-none tracking-tight sm:text-4xl">
            <span className="gradient-text">AYAT</span> <span className="text-[#141a35]">ELECTROPI</span>
            <span className="ms-2 align-middle rounded-full bg-[#7c5cff] px-2 py-0.5 text-[10px] font-bold text-white">V1.0</span>
          </h1>
          <p className="text-lg font-extrabold leading-tight text-[#141a35] sm:text-2xl">آيات إلكتروني</p>
          <p className="text-[11px] font-semibold text-[#5c6685] sm:text-sm">
            AI-Powered Business &amp; Sales Intelligence · ذكاء اصطناعي للأعمال والمبيعات
          </p>
        </motion.div>

        {/* mascots */}
        <div className="mt-3 flex flex-1 items-end justify-center gap-2 px-3 sm:gap-6">
          {CHARACTERS.map((character, index) => (
            <motion.div key={character.en} {...rise(0.05 + index * 0.1, 22)} className="flex w-1/3 max-w-[240px] flex-col items-center">
              {showCharacters ? (
                <motion.img
                  src={character.img}
                  alt={locale === 'ar' ? character.ar : character.en}
                  className="h-36 w-auto select-none object-contain drop-shadow-[0_26px_38px_rgba(24,34,80,0.30)] sm:h-56 lg:h-72"
                  animate={reduce ? undefined : { y: [0, -6, 0] }}
                  transition={{ duration: 6 + index, repeat: reduce ? 0 : Infinity, ease: 'easeInOut' }}
                  draggable={false}
                />
              ) : (
                <div className="h-36 sm:h-56 lg:h-72" aria-hidden />
              )}
              <span className={`mt-2 flex w-full max-w-[190px] items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[10px] font-extrabold text-white shadow-lg sm:text-xs ${character.pill}`}>
                {locale === 'ar' ? character.ar : character.en}
                <span className="hidden text-[9px] font-semibold opacity-85 sm:inline">{locale === 'ar' ? character.en : character.ar}</span>
              </span>
            </motion.div>
          ))}
        </div>

        {/* capability bar */}
        <div className="px-3 pb-2 pt-3 sm:px-6">
          {showFeatures ? (
            <motion.div
              {...rise(0.05)}
              className="mx-auto flex max-w-4xl flex-wrap items-stretch justify-center gap-1 rounded-2xl border border-white/70 bg-white/65 p-2 shadow-[0_18px_40px_-26px_rgba(24,34,80,0.55)] backdrop-blur sm:flex-nowrap sm:gap-0"
            >
              {FEATURES.map(({ ar, en, Icon }, index) => (
                <div key={en} className={`flex flex-1 flex-col items-center gap-0.5 px-2 py-1 text-center ${index < FEATURES.length - 1 ? 'sm:border-e sm:border-[#dbe3f6]' : ''}`}>
                  <Icon size={16} className="text-[#6d4dff]" />
                  <span className="text-[10px] font-bold text-[#141a35]">{locale === 'ar' ? ar : en}</span>
                  <span className="text-[8px] font-semibold uppercase tracking-wide text-[#7b85a6]">{locale === 'ar' ? en : ar}</span>
                </div>
              ))}
            </motion.div>
          ) : (
            <div className="h-14" aria-hidden />
          )}
        </div>

        {/* progress */}
        <div className="mx-auto w-full max-w-2xl px-5 pb-4">
          <p className="mb-1.5 text-center text-[11px] font-semibold text-[#4a5578]">
            جاري تشغيل آيات إلكتروني … Launching Ayat ElectroPi …
          </p>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#d9e2f6]" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#6d4dff] via-[#8b5cf6] to-[#22d3ee]"
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(progress, 4)}%` }}
              transition={{ duration: reduce ? 0 : 0.45 }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-bold text-[#4a5578]">
            <span>{Math.round(progress)}%</span>
            <button onClick={onSkip} className="min-h-9 rounded-lg px-3 text-[11px] font-semibold text-[#5c6685] underline decoration-dotted hover:text-[#141a35]">
              <span aria-hidden className={blink ? 'opacity-40' : 'opacity-100'}>●</span> تخطي · Skip
            </button>
          </div>
          <ul className="mt-1 grid gap-0.5 text-start text-[10px] text-[#5c6685] sm:grid-cols-3">
            {steps.map((step) => (
              <li key={step.key} className={step.done ? 'text-[#17916a]' : ''}>
                {step.done ? '✓' : '•'} {locale === 'ar' ? step.ar : step.en}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
