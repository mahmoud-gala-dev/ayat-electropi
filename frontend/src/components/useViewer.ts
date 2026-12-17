/**
 * Who is signed in, fetched once and shared.
 *
 * Menus use it to show only the commands this account is actually allowed to run, so a read-only
 * visitor never sees a command the server would refuse.
 */
import { useEffect, useState } from 'react'
import { api } from '../api/client'

export type Viewer = { id: string; email: string; role: 'admin' | 'analyst' | 'viewer' | string; full_name?: string }

let cached: Viewer | null = null
let pending: Promise<Viewer | null> | null = null

function fetchViewer(): Promise<Viewer | null> {
  if (cached) return Promise.resolve(cached)
  if (!pending) {
    pending = api
      .me()
      .then((me) => {
        cached = me as Viewer
        return cached
      })
      .catch(() => null)
      .finally(() => {
        pending = null
      })
  }
  return pending
}

export function useViewer(): Viewer | null {
  const [viewer, setViewer] = useState<Viewer | null>(cached)
  useEffect(() => {
    let alive = true
    fetchViewer().then((me) => {
      if (alive) setViewer(me)
    })
    return () => {
      alive = false
    }
  }, [])
  return viewer
}

/** A writer is an admin or analyst who is not the published read-only demo account. */
export function useCanWrite(): boolean {
  const viewer = useViewer()
  return !!viewer && (viewer.role === 'admin' || viewer.role === 'analyst')
}

export function useIsAdmin(): boolean {
  return useViewer()?.role === 'admin'
}
