import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { Badge, Card, ErrorState, Input, Skeleton } from '../components/ui'
import { useI18n } from '../i18n'

export default function Audit() {
  const { t } = useI18n()
  const [logs, setLogs] = useState<any[] | null>(null)
  const [action, setAction] = useState('')
  const [error, setError] = useState('')

  const load = () => {
    setError('')
    api.audit({ action }).then((payload) => setLogs(payload.logs)).catch((err) => setError(err.message))
  }
  useEffect(load, [action])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t('audit.title')}</h1>
          <p className="text-xs text-muted">Every mutation is recorded with user, IP and outcome · سجل النشاط</p>
        </div>
        <Input className="w-56" value={action} onChange={(event) => setAction(event.target.value)} placeholder="filter action (e.g. export)" />
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!logs ? <Skeleton className="h-40" /> : null}
      {logs?.length ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-muted">
              <tr><th className="p-3 text-start">When</th><th className="p-3 text-start">Action</th><th className="p-3 text-start">User</th><th className="p-3 text-start">Entity</th><th className="p-3 text-start">Status</th></tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="border-t border-line">
                  <td className="p-3 text-muted">{log.ts?.slice(0, 19).replace('T', ' ')}</td>
                  <td className="p-3 font-semibold">{log.action}</td>
                  <td className="p-3 text-muted">{log.user_email || '—'}</td>
                  <td className="p-3 text-muted">{log.entity_type} {log.entity_id?.slice(0, 8)}</td>
                  <td className="p-3"><Badge tone={log.status === 'ok' ? 'ok' : 'warn'}>{log.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
    </div>
  )
}
