import { useEffect, useState } from 'react'
import { getMachineLive } from '../api/cloud'

/** One machine's live report, read again every 2 seconds while its screen is open. */
export function useMachineLive(venueId, instanceId) {
  const [live, setLive] = useState(null)
  useEffect(() => {
    setLive(null)
    if (!venueId || !instanceId) return undefined
    let cancelled = false
    const pull = async () => {
      const result = await getMachineLive(venueId, instanceId)
      if (!cancelled && result.data) setLive(result.data)
    }
    pull()
    const timer = setInterval(pull, 2000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [venueId, instanceId])
  return live
}
