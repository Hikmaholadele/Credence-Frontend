import { useCallback, useEffect, useRef, useState } from 'react'
import { DOM_EVENTS } from '../events'
import {
  checkFreighterInstalled,
  createWalletWatcher,
  fetchFreighterAddress,
  fetchFreighterNetwork,
  requestFreighterAccess,
} from '../lib/freighterClient'
import type { CredenceNetwork } from '../lib/networkLabels'

export type WalletErrorCode = 'not_installed' | 'rejected' | 'network_mismatch' | 'unknown'

export interface WalletError {
  code: WalletErrorCode
  message: string
}

export interface UseWalletState {
  /** Connected Stellar public key, or empty when disconnected. */
  address: string
  /** True when a wallet address is available. */
  isConnected: boolean
  /** True while a connect request is in flight. */
  isConnecting: boolean
  /** Last connection error, if any. */
  error: WalletError | null
  /** Request Freighter access and store the returned public key.
   *  Returns `true` when the connection fully commits, `false` on any failure
   *  (partial state is rolled back). */
  connect: () => Promise<boolean>
  /** Clear the local wallet session. */
  disconnect: () => void
  /** Freighter network reported by the wallet, or null when unavailable. */
  network: CredenceNetwork | null
}

function parseNetwork(s: string): CredenceNetwork | null {
  if (s === 'public' || s === 'test') return s
  return null
}

/**
 * Manages Freighter wallet connection state for the Credence dApp.
 *
 * Guards all Freighter API calls behind browser checks. Handles extension-not-installed,
 * user-rejected, and network-mismatch scenarios without throwing.
 *
 * All mutating operations (connect, disconnect, restore) are atomic: either every
 * side-effect completes and the new state is committed, or the hook rolls back to
 * the pre-operation snapshot and reports failure. Concurrent or stale operations
 * are detected and discarded without mutating current state.
 *
 * @param settingsNetwork - Network selected in SettingsContext (`public` or `test`).
 */
export function useWallet(_settingsNetwork: string): UseWalletState {
  const [address, setAddress] = useState('')
  const [network, setNetwork] = useState<CredenceNetwork | null>(null)
  const [isConnecting, setIsConnecting] = useState(false)
  const [error, setError] = useState<WalletError | null>(null)
  const watcherStopRef = useRef<(() => void) | null>(null)

  const operationIdRef = useRef(0)
  const pendingOperationRef = useRef<AbortController | null>(null)
  const isConnectingRef = useRef(false)

  const stopWatcher = useCallback(() => {
    watcherStopRef.current?.()
    watcherStopRef.current = null
  }, [])

  const syncNetwork = useCallback(async () => {
    const freighterNetwork = await fetchFreighterNetwork()
    setNetwork(freighterNetwork)
    return freighterNetwork
  }, [])

  const startWatcher = useCallback(async () => {
    stopWatcher()
    const watcher = await createWalletWatcher(({ address: nextAddress, network: nextNetwork }) => {
      setAddress(nextAddress)
      setNetwork(nextNetwork)
      setError(null)
    })
    watcherStopRef.current = watcher?.stop ?? null
  }, [stopWatcher])

  const connect = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false

    const operationId = ++operationIdRef.current
    const controller = new AbortController()

    pendingOperationRef.current?.abort()
    pendingOperationRef.current = controller

    isConnectingRef.current = true
    setIsConnecting(true)
    setError(null)

    const snapshot = { address, network, error }

    const rollback = () => {
      if (operationIdRef.current !== operationId) return
      setAddress(snapshot.address)
      setNetwork(snapshot.network)
      if (snapshot.error !== null && snapshot.error !== undefined) {
        setError(snapshot.error)
      }
      setIsConnecting(false)
      isConnectingRef.current = false
      pendingOperationRef.current = null
    }

    const commit = () => {
      if (operationIdRef.current !== operationId) return
      setIsConnecting(false)
      isConnectingRef.current = false
      pendingOperationRef.current = null
    }

    try {
      const installed = await checkFreighterInstalled()
      if (!installed) {
        setError({
          code: 'not_installed',
          message: 'Freighter extension was not detected.',
        })
        rollback()
        return false
      }

      if (controller.signal.aborted) return false

      const result = await requestFreighterAccess()
      if (!result.ok) {
        setError({
          code: result.code === 'rejected' ? 'rejected' : result.code,
          message: result.message,
        })
        rollback()
        return false
      }

      if (controller.signal.aborted) return false

      setAddress(result.address)

      const freighterNetwork = await syncNetwork()

      if (controller.signal.aborted) return false

      if (
        freighterNetwork &&
        parseNetwork(_settingsNetwork) &&
        freighterNetwork !== parseNetwork(_settingsNetwork)
      ) {
        setAddress(snapshot.address)
        setError({
          code: 'network_mismatch',
          message: `Wallet is on ${freighterNetwork} network, expected ${_settingsNetwork}.`,
        })
        rollback()
        return false
      }

      await startWatcher()
      commit()
      return true
    } catch (err) {
      if (controller.signal.aborted) return false
      setError({
        code: 'unknown',
        message: 'Unable to connect to Freighter. Please try again.',
      })
      rollback()
      return false
    }
  }, [startWatcher, syncNetwork, _settingsNetwork, address, network, error])

  const disconnect = useCallback(() => {
    if (pendingOperationRef.current) {
      pendingOperationRef.current.abort()
      pendingOperationRef.current = null
    }
    isConnectingRef.current = false
    stopWatcher()
    setAddress('')
    setNetwork(null)
    setError(null)
    setIsConnecting(false)
  }, [stopWatcher])

  useEffect(() => {
    if (typeof window === 'undefined') return

    let cancelled = false
    const controller = new AbortController()

    async function restoreSession() {
      if (cancelled) return

      const installed = await checkFreighterInstalled()
      if (!installed || cancelled) return

      const existingAddress = await fetchFreighterAddress()
      if (!existingAddress || cancelled) return

      if (!cancelled) {
        try {
          setAddress(existingAddress)
          await syncNetwork()
          if (cancelled) {
            setAddress('')
            setNetwork(null)
            return
          }
          await startWatcher()
        } catch {
          if (!cancelled) {
            setAddress('')
            setNetwork(null)
          }
        }
      }
    }

    void restoreSession()

    return () => {
      cancelled = true
      controller.abort()
      stopWatcher()
    }
  }, [startWatcher, stopWatcher, syncNetwork])

  useEffect(() => {
    if (!address) return

    const handleFocus = () => {
      void syncNetwork()
    }

    window.addEventListener(DOM_EVENTS.FOCUS, handleFocus)
    return () => window.removeEventListener(DOM_EVENTS.FOCUS, handleFocus)
  }, [address, syncNetwork])

  return {
    address,
    isConnected: Boolean(address),
    isConnecting,
    error,
    connect,
    disconnect,
    network,
  }
}
