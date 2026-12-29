import { useEffect, useState } from 'react'
import { announce } from './announce'
import { saveSession, type StoredSession } from './scenarioStorage'

export type SaveStatus = 'saved' | 'saving' | 'error'

/** Debounced autosave of the working session (ticket #24): every change is
 *  written to localStorage half a second after the last edit. Storage
 *  failures (private mode, quota) are surfaced on the returned status and
 *  announced to assistive technology — never silent. */
export function useAutosave(scenarioId: string, session: StoredSession, debounceMs = 500): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>('saved')

  useEffect(() => {
    setStatus('saving')
    const timer = setTimeout(() => {
      if (saveSession(scenarioId, session)) {
        setStatus('saved')
      } else {
        setStatus('error')
        announce('Saving failed — changes are not being stored (private mode or full storage?)')
      }
    }, debounceMs)
    return () => clearTimeout(timer)
  }, [scenarioId, session, debounceMs])

  return status
}
