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

export default function Splash({ steps, progress, onSkip }: { steps: SplashStep[]; progress: number; onSkip: () => void }) {
  const { locale } = useI18n()
  const reduce = useReducedMotion()
  const [blink, setBlink] = useState(false)

  useEffect(() => {
    if (reduce) return
    const timer = setInterval(() => setBlink((value) => !value), 2400)
    return () => clearInterval(timer)
  }, [reduce])

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-bg px-6" role="status" aria-live="polite">
      <motion.div
        className="pointer-events-none absolute inset-0 opacity-70"
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.7 }}
        transition={{ duration: 0.8 }}
        style={{
          background:
            'radial-gradient(680px 380px at 50% 0%, rgba(124,92,255,.45) 0%, transparent 65%), radial-gradient(520px 320px at 80% 80%, rgba(34,211,238,.22) 0%, transparent 70%)'
        }}
      />
      <div className="relative flex flex-col items-center gap-5 text-center">
        <AnimatedMark size={72} />
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.7 }}>
          <h1 className="text-3xl font-extrabold tracking-tight">
            <span className="gradient-text">Ayat ElectroPi</span>
          </h1>
          <p className="mt-1 text-lg font-bold">آيات إلكتروني</p>
          <p className="mt-1 text-xs text-muted">AI-Powered Business &amp; Sales Intelligence · ذكاء اصطناعي للأعمال والمبيعات</p>
        </motion.div>

        <div className="flex items-end justify-center gap-2 sm:gap-4">
          {[
            { ar: 'آيه تسويق', en: 'Aya Marketing', tone: 'from-violet to-violet/60', img: './characters/aya-marketing.webp' },
            { ar: 'آيه محتوى', en: 'Aya Content', tone: 'from-pink to-pink/60', img: './characters/aya-content.webp' },
            { ar: 'آيه بيزنس', en: 'Aya Business', tone: 'from-cyan to-cyan/60', img: './characters/aya-business.webp' }
          ].map((pill, index) => (
            <motion.img
              key={`${pill.en}-art`}
              src={pill.img}
              alt={locale === 'ar' ? pill.ar : pill.en}
              className="h-24 w-auto select-none drop-shadow-[0_18px_30px_rgba(11,16,48,0.55)] sm:h-32"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: reduce ? 0 : [0, -6, 0] }}
              transition={{
                opacity: { delay: reduce ? 0 : 0.15 + index * 0.12, duration: 0.5 },
                y: { delay: 0.8 + index * 0.2, duration: 5 + index, repeat: reduce ? 0 : Infinity, ease: 'easeInOut' }
              }}
              draggable={false}
            />
          ))}
        </div>
        <div className="flex items-center gap-3">
          {[
            { ar: 'آيه تسويق', en: 'Aya Marketing', tone: 'from-violet to-violet/60' },
            { ar: 'آيه محتوى', en: 'Aya Content', tone: 'from-pink to-pink/60' },
            { ar: 'آيه بيزنس', en: 'Aya Business', tone: 'from-cyan to-cyan/60' }
          ].map((pill, index) => (
            <motion.div
              key={pill.en}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: reduce ? 0 : 0.25 + index * 0.15, duration: 0.5 }}
              className={`rounded-xl bg-gradient-to-br ${pill.tone} px-3 py-2 text-[11px] font-bold text-white shadow-glow`}
            >
              {locale === 'ar' ? pill.ar : pill.en}
              <span className="block text-[9px] font-medium opacity-80">{locale === 'ar' ? pill.en : pill.ar}</span>
            </motion.div>
          ))}
        </div>

        <div className="w-[min(520px,86vw)]">
          <p className="mb-2 text-xs text-muted">جاري تشغيل آيات إلكتروني … Launching Ayat ElectroPi …</p>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-violet via-cyan to-violet"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: reduce ? 0 : 0.5 }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
            <span>{Math.round(progress)}%</span>
            <span aria-hidden className={blink ? 'opacity-40' : 'opacity-100'}>●</span>
          </div>
          <ul className="mt-3 space-y-1 text-start text-[11px]">
            {steps.map((step) => (
              <li key={step.key} className={step.done ? 'text-ok' : 'text-muted'}>
                {step.done ? '✓' : '•'} {locale === 'ar' ? step.ar : step.en}
              </li>
            ))}
          </ul>
        </div>

        <button onClick={onSkip} className="text-[11px] text-muted underline decoration-dotted hover:text-ink">
          تخطي · Skip
        </button>
      </div>
    </div>
  )
}
