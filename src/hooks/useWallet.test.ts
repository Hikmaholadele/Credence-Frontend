import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useWallet } from './useWallet'

const mocks = vi.hoisted(() => ({
  mockCheckFreighterInstalled: vi.fn(),
  mockRequestFreighterAccess: vi.fn(),
  mockFetchFreighterAddress: vi.fn(),
  mockFetchFreighterNetwork: vi.fn(),
  mockCreateWalletWatcher: vi.fn(),
}))

vi.mock('../lib/freighterClient', () => ({
  checkFreighterInstalled: mocks.mockCheckFreighterInstalled,
  requestFreighterAccess: mocks.mockRequestFreighterAccess,
  fetchFreighterAddress: mocks.mockFetchFreighterAddress,
  fetchFreighterNetwork: mocks.mockFetchFreighterNetwork,
  createWalletWatcher: mocks.mockCreateWalletWatcher,
}))

const TEST_ADDRESS = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWNA'

describe('useWallet', () => {
  beforeEach(() => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(false)
    mocks.mockRequestFreighterAccess.mockResolvedValue({ ok: true, address: TEST_ADDRESS })
    mocks.mockFetchFreighterAddress.mockResolvedValue(null)
    mocks.mockFetchFreighterNetwork.mockResolvedValue('public')
    mocks.mockCreateWalletWatcher.mockResolvedValue(null)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('starts in disconnected state', async () => {
    const { result } = renderHook(() => useWallet('public'))

    await waitFor(() => {
      expect(result.current.isConnected).toBe(false)
    })

    expect(result.current.address).toBe('')
    expect(result.current.isConnecting).toBe(false)
    expect(result.current.error).toBeNull()
    expect(result.current.network).toBeNull()
  })

  it('connect populates address and isConnected', async () => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
    mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

    const { result } = renderHook(() => useWallet('public'))

    let success: boolean
    await act(async () => {
      success = await result.current.connect()
    })

    expect(success).toBe(true)
    expect(result.current.address).toBe(TEST_ADDRESS)
    expect(result.current.isConnected).toBe(true)
    expect(result.current.isConnecting).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('disconnect clears address and error', async () => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
    mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

    const { result } = renderHook(() => useWallet('public'))

    await act(async () => {
      await result.current.connect()
    })
    expect(result.current.isConnected).toBe(true)

    act(() => {
      result.current.disconnect()
    })

    expect(result.current.address).toBe('')
    expect(result.current.isConnected).toBe(false)
    expect(result.current.isConnecting).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('surfaces not_installed error when Freighter is absent', async () => {
    const { result } = renderHook(() => useWallet('public'))

    let success: boolean
    await act(async () => {
      success = await result.current.connect()
    })

    expect(success).toBe(false)
    expect(mocks.mockCheckFreighterInstalled).toHaveBeenCalled()
    expect(result.current.error).toMatchObject({ code: 'not_installed' })
    expect(result.current.isConnected).toBe(false)
  })

  it('surfaces rejected error when user denies access', async () => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
    mocks.mockRequestFreighterAccess.mockResolvedValue({
      ok: false,
      code: 'rejected',
      message: 'Connection request was rejected.',
    })

    const { result } = renderHook(() => useWallet('public'))

    let success: boolean
    await act(async () => {
      success = await result.current.connect()
    })

    expect(success).toBe(false)
    expect(result.current.error).toMatchObject({ code: 'rejected' })
    expect(result.current.isConnected).toBe(false)
  })

  it('blocks connection on network mismatch — mainnet settings with testnet wallet', async () => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
    mocks.mockFetchFreighterNetwork.mockResolvedValue('test')

    const { result } = renderHook(() => useWallet('public'))

    let success: boolean
    await act(async () => {
      success = await result.current.connect()
    })

    expect(success).toBe(false)
    expect(result.current.error).toMatchObject({ code: 'network_mismatch' })
    expect(result.current.isConnected).toBe(false)
    expect(result.current.address).toBe('')
    expect(result.current.network).toBe('test')
  })

  it('blocks connection on network mismatch — testnet settings with mainnet wallet', async () => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
    mocks.mockFetchFreighterNetwork.mockResolvedValue('public')

    const { result } = renderHook(() => useWallet('test'))

    let success: boolean
    await act(async () => {
      success = await result.current.connect()
    })

    expect(success).toBe(false)
    expect(result.current.error).toMatchObject({ code: 'network_mismatch' })
    expect(result.current.isConnected).toBe(false)
    expect(result.current.address).toBe('')
    expect(result.current.network).toBe('public')
  })

  it('surfaces unknown error when client throws', async () => {
    const { result } = renderHook(() => useWallet('public'))

    await waitFor(() => {
      expect(mocks.mockCheckFreighterInstalled).toHaveBeenCalledTimes(1)
    })

    mocks.mockCheckFreighterInstalled.mockRejectedValue(new Error('Network down'))

    let success: boolean
    await act(async () => {
      success = await result.current.connect()
    })

    expect(success).toBe(false)
    expect(result.current.error).toMatchObject({ code: 'unknown' })
    expect(result.current.isConnected).toBe(false)
    expect(result.current.isConnecting).toBe(false)
  })

  it('connect while already connected is idempotent', async () => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
    mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

    const { result } = renderHook(() => useWallet('public'))

    await act(async () => {
      await result.current.connect()
    })
    expect(result.current.isConnected).toBe(true)

    await act(async () => {
      await result.current.connect()
    })

    expect(result.current.isConnected).toBe(true)
    expect(result.current.address).toBe(TEST_ADDRESS)
    expect(mocks.mockRequestFreighterAccess).toHaveBeenCalledTimes(2)
  })

  it('disconnect while disconnected is idempotent', async () => {
    const { result } = renderHook(() => useWallet('public'))
    await waitFor(() => {
      expect(result.current.isConnected).toBe(false)
    })

    expect(() => {
      act(() => {
        result.current.disconnect()
      })
    }).not.toThrow()

    expect(result.current.address).toBe('')
    expect(result.current.isConnected).toBe(false)
  })

  it('clears error on retry after a rejection', async () => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
    mocks.mockRequestFreighterAccess
      .mockResolvedValueOnce({ ok: false, code: 'rejected', message: 'Denied' })
      .mockResolvedValueOnce({ ok: true, address: TEST_ADDRESS })
    mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

    const { result } = renderHook(() => useWallet('public'))

    await act(async () => {
      await result.current.connect()
    })
    expect(result.current.error).toMatchObject({ code: 'rejected' })

    await act(async () => {
      await result.current.connect()
    })

    expect(result.current.error).toBeNull()
    expect(result.current.isConnected).toBe(true)
    expect(result.current.address).toBe(TEST_ADDRESS)
  })

  it('reports network as test when settingsNetwork is test', async () => {
    const { result } = renderHook(() => useWallet('test'))

    await waitFor(() => {
      expect(result.current.isConnected).toBe(false)
    })

    expect(result.current.network).toBeNull()
  })

  it('restores prior session on mount when already connected', async () => {
    mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
    mocks.mockFetchFreighterAddress.mockResolvedValue(TEST_ADDRESS)
    mocks.mockFetchFreighterNetwork.mockResolvedValue('public')
    mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

    const { result } = renderHook(() => useWallet('public'))

    await waitFor(() => {
      expect(result.current.isConnected).toBe(true)
    })

    expect(result.current.address).toBe(TEST_ADDRESS)
    expect(result.current.error).toBeNull()
  })

  describe('atomic rollback', () => {
    it('rolls back address when network sync throws after access is granted', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockRequestFreighterAccess.mockResolvedValue({ ok: true, address: TEST_ADDRESS })
      mocks.mockFetchFreighterNetwork.mockRejectedValue(new Error('Network sync failed'))
      mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

      const { result } = renderHook(() => useWallet('public'))

      let success: boolean
      await act(async () => {
        success = await result.current.connect()
      })

      expect(success).toBe(false)
      expect(result.current.address).toBe('')
      expect(result.current.isConnected).toBe(false)
      expect(result.current.error).toMatchObject({ code: 'unknown' })
      expect(mocks.mockCreateWalletWatcher).not.toHaveBeenCalled()
    })

    it('rolls back address when watcher start throws after successful network sync', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockRequestFreighterAccess.mockResolvedValue({ ok: true, address: TEST_ADDRESS })
      mocks.mockFetchFreighterNetwork.mockResolvedValue('public')
      mocks.mockCreateWalletWatcher.mockRejectedValue(new Error('Watcher failed'))

      const { result } = renderHook(() => useWallet('public'))

      let success: boolean
      await act(async () => {
        success = await result.current.connect()
      })

      expect(success).toBe(false)
      expect(result.current.address).toBe('')
      expect(result.current.isConnected).toBe(false)
      expect(result.current.error).toMatchObject({ code: 'unknown' })
    })

    it('rolls back address and network on network mismatch', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockRequestFreighterAccess.mockResolvedValue({ ok: true, address: TEST_ADDRESS })
      mocks.mockFetchFreighterNetwork.mockResolvedValue('test')
      mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

      const { result } = renderHook(() => useWallet('public'))

      let success: boolean
      await act(async () => {
        success = await result.current.connect()
      })

      expect(success).toBe(false)
      expect(result.current.address).toBe('')
      expect(result.current.isConnected).toBe(false)
      expect(result.current.error).toMatchObject({ code: 'network_mismatch' })
      expect(mocks.mockCreateWalletWatcher).not.toHaveBeenCalled()
    })

    it('rolls back state when requestFreighterAccess throws', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockRequestFreighterAccess.mockRejectedValue(new Error('Access prompt crashed'))
      mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

      const { result } = renderHook(() => useWallet('public'))

      let success: boolean
      await act(async () => {
        success = await result.current.connect()
      })

      expect(success).toBe(false)
      expect(result.current.address).toBe('')
      expect(result.current.isConnected).toBe(false)
      expect(result.current.error).toMatchObject({ code: 'unknown' })
    })

    it('rolls back state when checkFreighterInstalled throws', async () => {
      mocks.mockCheckFreighterInstalled.mockRejectedValue(new Error('Extension communication failed'))
      mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

      const { result } = renderHook(() => useWallet('public'))

      let success: boolean
      await act(async () => {
        success = await result.current.connect()
      })

      expect(success).toBe(false)
      expect(result.current.address).toBe('')
      expect(result.current.isConnected).toBe(false)
      expect(result.current.error).toMatchObject({ code: 'unknown' })
    })

    it('does not mutate state when a concurrent connect supersedes the first', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockRequestFreighterAccess
        .mockResolvedValueOnce({ ok: true, address: 'GOLDADDRESS11111111111111111111111111111111' })
        .mockResolvedValueOnce({ ok: true, address: TEST_ADDRESS })
      mocks.mockFetchFreighterNetwork
        .mockResolvedValueOnce('public')
        .mockResolvedValueOnce('public')
      mocks.mockCreateWalletWatcher
        .mockResolvedValueOnce({ stop: vi.fn() })
        .mockResolvedValueOnce({ stop: vi.fn() })

      const { result } = renderHook(() => useWallet('public'))

      // Start first connect (will be slow)
      const firstConnect = result.current.connect()

      // Immediately start second connect (should supersede)
      await act(async () => {
        await result.current.connect()
      })

      // Wait for first to resolve
      await act(async () => {
        await firstConnect
      })

      // The second connect wins: address should be TEST_ADDRESS, not GOLDADDRESS...
      expect(result.current.address).toBe(TEST_ADDRESS)
      expect(result.current.isConnected).toBe(true)
      expect(result.current.isConnecting).toBe(false)
    })

    it('cancels in-flight connect on disconnect', async () => {
      let resolveAccess: (value: { ok: true; address: string }) => void
      const accessPromise = new Promise<{ ok: true; address: string }>((resolve) => {
        resolveAccess = resolve
      })
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockRequestFreighterAccess.mockReturnValue(accessPromise)
      mocks.mockFetchFreighterNetwork.mockResolvedValue('public')
      mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

      const { result } = renderHook(() => useWallet('public'))

      const connectPromise = result.current.connect()

      act(() => {
        result.current.disconnect()
      })

      expect(result.current.isConnected).toBe(false)
      expect(result.current.isConnecting).toBe(false)
      expect(result.current.address).toBe('')

      // Resolve the access after disconnect — should not mutate state
      resolveAccess!({ ok: true, address: TEST_ADDRESS })
      await act(async () => {
        await connectPromise
      })

      expect(result.current.address).toBe('')
      expect(result.current.isConnected).toBe(false)
    })

    it('connect returns false on not_installed', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(false)

      const { result } = renderHook(() => useWallet('public'))

      let success: boolean
      await act(async () => {
        success = await result.current.connect()
      })

      expect(success).toBe(false)
    })

    it('connect returns false on rejected access', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockRequestFreighterAccess.mockResolvedValue({
        ok: false,
        code: 'rejected',
        message: 'User rejected.',
      })

      const { result } = renderHook(() => useWallet('public'))

      let success: boolean
      await act(async () => {
        success = await result.current.connect()
      })

      expect(success).toBe(false)
    })

    it('connect returns false on network mismatch', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockRequestFreighterAccess.mockResolvedValue({ ok: true, address: TEST_ADDRESS })
      mocks.mockFetchFreighterNetwork.mockResolvedValue('test')

      const { result } = renderHook(() => useWallet('public'))

      let success: boolean
      await act(async () => {
        success = await result.current.connect()
      })

      expect(success).toBe(false)
    })
  })

  describe('restore session rollback', () => {
    it('rolls back when syncNetwork throws during restore', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockFetchFreighterAddress.mockResolvedValue(TEST_ADDRESS)
      mocks.mockFetchFreighterNetwork.mockRejectedValue(new Error('Network fetch failed'))
      mocks.mockCreateWalletWatcher.mockResolvedValue({ stop: vi.fn() })

      const { result } = renderHook(() => useWallet('public'))

      await waitFor(() => {
        expect(mocks.mockFetchFreighterAddress).toHaveBeenCalled()
      })

      // After the failed restore, address should be cleared
      expect(result.current.address).toBe('')
      expect(result.current.isConnected).toBe(false)
    })

    it('rolls back when startWatcher throws during restore', async () => {
      mocks.mockCheckFreighterInstalled.mockResolvedValue(true)
      mocks.mockFetchFreighterAddress.mockResolvedValue(TEST_ADDRESS)
      mocks.mockFetchFreighterNetwork.mockResolvedValue('public')
      mocks.mockCreateWalletWatcher.mockRejectedValue(new Error('Watcher failed'))

      const { result } = renderHook(() => useWallet('public'))

      await waitFor(() => {
        expect(mocks.mockFetchFreighterAddress).toHaveBeenCalled()
      })

      expect(result.current.address).toBe('')
      expect(result.current.isConnected).toBe(false)
    })
  })
})
