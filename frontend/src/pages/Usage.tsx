import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api/client'
import { Badge, Card, ErrorState, SectionTitle, Skeleton } from '../components/ui'
import { useI18n } from '../i18n'

export default function Usage() {
  const { t } = useI18n()
  const [summary, setSummary] = useState<any>(null)
  const [events, setEvents] = useState<any[]>([])
  const [error, setError] = useState('')

  const load = () => {
    setError('')
    Promise.all([api.usageSummary(), api.usageEvents(60)])
      .then(([summaryPayload, eventsPayload]) => { setSummary(summaryPayload); setEvents(eventsPayload.events) })
      .catch((err) => setError(err.message))
  }
  useEffect(load, [])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!summary) return <Skeleton className="h-48" />

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">{t('usage.title')}</h1>
        <p className="text-xs text-muted">Token usage, credits and cost limits · الاستخدام والتكلفة</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><p className="text-xs text-muted">Total cost (window)</p><p className="text-2xl font-extrabold text-cyan">${summary.total_cost_usd.toFixed(4)}</p></Card>
        <Card><p className="text-xs text-muted">{t('usage.limitRun')}</p><p className="text-2xl font-extrabold">${summary.limits.per_run_usd}</p></Card>
        <Card><p className="text-xs text-muted">{t('usage.limitMonth')}</p><p className="text-2xl font-extrabold">${summary.limits.per_month_usd}</p></Card>
      </div>

      <Card>
        <SectionTitle ar="التكلفة اليومية" en="Daily cost" />
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary.daily_cost}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.08)" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ background: '#101736', border: '1px solid rgba(255,255,255,.12)', borderRadius: 12, fontSize: 12 }} />
              <Bar dataKey="cost_usd" fill="#7c5cff" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-2 lg:hidden">
        {events.map((event) => (
          <div key={event.id} className="glass rounded-2xl p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Badge tone={event.provider === 'gemini' ? 'violet' : 'cyan'}>{event.provider}</Badge>
                {event.simulated ? <Badge tone="warn">SIM</Badge> : null}
              </div>
              <span className="text-sm font-bold">${Number(event.cost_usd).toFixed(5)}</span>
            </div>
            <p className="mt-1 text-[11px] text-ink">{event.operation}</p>
            <p className="mt-1 text-[10px] text-muted">
              {event.tokens_in + event.tokens_out} tokens · {event.credits} credits · {event.ts?.slice(0, 16).replace('T', ' ')}
            </p>
          </div>
        ))}
      </div>

      <Card className="hidden overflow-x-auto p-0 lg:block">
        <table className="w-full min-w-[620px] text-xs">
          <thead className="text-[10px] uppercase tracking-wide text-muted">
            <tr><th className="p-3 text-start">{t('col.provider')}</th><th className="p-3 text-start">{t('col.operation')}</th><th className="p-3 text-start">{t('col.tokens')}</th><th className="p-3 text-start">{t('col.credits')}</th><th className="p-3 text-start">{t('col.cost')}</th><th className="p-3 text-start">{t('col.when')}</th></tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id} className="border-t border-line">
                <td className="p-3"><Badge tone={event.provider === 'gemini' ? 'violet' : 'cyan'}>{event.provider}</Badge>{event.simulated ? <Badge tone="warn" className="ms-1">SIM</Badge> : null}</td>
                <td className="p-3">{event.operation}</td>
                <td className="p-3 text-muted">{event.tokens_in + event.tokens_out}</td>
                <td className="p-3 text-muted">{event.credits}</td>
                <td className="p-3">${Number(event.cost_usd).toFixed(5)}</td>
                <td className="p-3 text-muted">{event.ts?.slice(0, 16).replace('T', ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
