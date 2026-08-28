import { renderHook, act, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { useSession } from './useSession'
import { apiFetch } from '../api/client'

const TEST_ADDRESS = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWNA'

vi.mock('../api/client', () => ({
  apiFetch: vi.fn(),
}))

const createWalletMock = (overrides = {}) => ({
  address: '',
  isConnected: false,
  isConnecting: false,
  error: null,
  connect: vi.fn(),
  disconnect: vi.fn(),
  network: null,
  connected: false,
  lastReauthTime: null,
  reauth: vi.fn(),
  isReauthRequired: () => false,
  ...overrides,
})

vi.mock('../context/WalletContext', () => ({
  useWalletContext: () => createWalletMock(),
}))

describe('useSession', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('does not fetch when wallet is disconnected', async () => {
    const { result } = renderHook(() => useSession())

    expect(result.current.isLoading).toBe(false)
    expect(result.current.data).toBeUndefined()
    expect(apiFetch).not.toHaveBeenCalled()
  })

  it('fetches session data when wallet is connected', async () => {
    vi.mocked(useWalletContext).mockImplementation(() =>
      createWalletMock({ address: 'G123', isConnected: true, connected: true, lastReauthTime: Date.now() })
    )

    const mockSession = { address: 'G123' }
    vi.mocked(apiFetch).mockResolvedValue(mockSession)

    const { result } = renderHook(() => useSession())

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(apiFetch).toHaveBeenCalledWith('/session')
    expect(result.current.data).toEqual(mockSession)
  })

  it('resets data when wallet disconnects', async () => {
    const mockSession = { address: 'G123' }
    vi.mocked(apiFetch).mockResolvedValue(mockSession)

    vi.mocked(useWalletContext).mockImplementation(() =>
      createWalletMock({ address: 'G123', isConnected: true, connected: true, lastReauthTime: Date.now() })
    )

    const { result, rerender } = renderHook(() => useSession())

    await waitFor(() => {
      expect(result.current.data).toEqual(mockSession)
    })

    expect(apiFetch).toHaveBeenCalledTimes(1)

    vi.mocked(useWalletContext).mockImplementation(() => createWalletMock())

    rerender()

    await waitFor(() => {
      expect(result.current.data).toBeUndefined()
    })
  })

  it('refetches when wallet address changes to a different account', async () => {
    const mockSession1 = { address: 'GOLDADDRESS11111111111111111111111111111111' }
    const mockSession2 = { address: TEST_ADDRESS }

    vi.mocked(apiFetch).mockResolvedValueOnce(mockSession1)

    vi.mocked(useWalletContext).mockImplementation(() =>
      createWalletMock({ address: 'GOLDADDRESS11111111111111111111111111111111', isConnected: true, connected: true, lastReauthTime: Date.now() })
    )

    const { result, rerender } = renderHook(() => useSession())

    await waitFor(() => {
      expect(result.current.data).toEqual(mockSession1)
    })

    expect(apiFetch).toHaveBeenCalledTimes(1)

    vi.mocked(useWalletContext).mockImplementation(() =>
      createWalletMock({ address: TEST_ADDRESS, isConnected: true, connected: true, lastReauthTime: Date.now() })
    )
    vi.mocked(apiFetch).mockResolvedValueOnce(mockSession2)

    rerender()

    await waitFor(() => {
      expect(result.current.data).toEqual(mockSession2)
    })

    expect(apiFetch).toHaveBeenCalledTimes(2)
  })

  it('does not refetch when wallet address stays the same', async () => {
    const mockSession = { address: 'G123' }
    vi.mocked(apiFetch).mockResolvedValue(mockSession)

    vi.mocked(useWalletContext).mockImplementation(() =>
      createWalletMock({ address: 'G123', isConnected: true, connected: true, lastReauthTime: Date.now() })
    )

    const { result, rerender } = renderHook(() => useSession())

    await waitFor(() => {
      expect(result.current.data).toEqual(mockSession)
    })

    expect(apiFetch).toHaveBeenCalledTimes(1)

    rerender()

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledTimes(1)
    })
  })

  it('refetches session on window focus', async () => {
    const mockSession1 = { address: 'G123' }
    const mockSession2 = { address: 'G456' }

    vi.mocked(useWalletContext).mockImplementation(() =>
      createWalletMock({ address: 'G123', isConnected: true, connected: true, lastReauthTime: Date.now() })
    )

    vi.mocked(apiFetch).mockResolvedValueOnce(mockSession1)

    const { result } = renderHook(() => useSession())

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
    expect(apiFetch).toHaveBeenCalledTimes(1)

    vi.mocked(apiFetch).mockResolvedValueOnce(mockSession2)

    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    await waitFor(() => {
      expect(result.current.data).toEqual(mockSession2)
    })
    expect(apiFetch).toHaveBeenCalledTimes(2)
  })
})
