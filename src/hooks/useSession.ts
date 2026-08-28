import { useEffect } from 'react'
import { apiFetch } from '../api/client'
import { useQuery, type UseQueryResult } from './useQuery'
import { useWalletContext } from '../context/WalletContext'

export interface SessionInfo {
  address?: string
  [key: string]: unknown
}

async function fetchSession(): Promise<SessionInfo> {
  return apiFetch<SessionInfo>('/session')
}

/**
 * Central hook for auth state. Exposes current-user info and refetches on window focus.
 *
 * Session data is reset when the wallet disconnects and refetched when the connected
 * account changes, ensuring the session always reflects the active identity.
 */
export function useSession(): UseQueryResult<SessionInfo> {
  const wallet = useWalletContext()
  const { data, error, isLoading, refetch } = useQuery<SessionInfo>(fetchSession, {
    enabled: wallet.isConnected && Boolean(wallet.address),
    resetOnDisable: true,
  })

  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleFocus = () => {
      void refetch()
    }

    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [refetch])

  // If the session belongs to a different account, force a refetch so stale
  // identity data cannot leak across wallet boundaries.
  useEffect(() => {
    if (data?.address && wallet.address && data.address !== wallet.address) {
      void refetch()
    }
  }, [data?.address, wallet.address, refetch])

  return { data, error, isLoading, refetch }
}
