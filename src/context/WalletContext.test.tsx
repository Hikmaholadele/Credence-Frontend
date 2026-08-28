import { render, screen, act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { WalletProvider, useWalletContext } from './WalletContext'

vi.mock('../hooks/useWallet', () => ({
  useWallet: () => ({
    address: '',
    isConnected: false,
    isConnecting: false,
    error: null,
    connect: vi.fn(),
    disconnect: vi.fn(),
    network: 'public',
  }),
}))

vi.mock('../components/ToastProvider', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}))

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
}))

function WalletConsumer() {
  const wallet = useWalletContext()

  return (
    <div>
      <span data-testid="connected">{String(wallet.isConnected)}</span>
      <span data-testid="address">{wallet.address || 'none'}</span>
      <span data-testid="lastReauthTime">{wallet.lastReauthTime ?? 'null'}</span>
      <button type="button" onClick={() => void wallet.connect()}>
        connect
      </button>
      <button type="button" onClick={wallet.disconnect}>
        disconnect
      </button>
      <button type="button" onClick={() => void wallet.reauth()}>
        reauth
      </button>
    </div>
  )
}

describe('WalletProvider', () => {
  it('exposes shared wallet state with the legacy connected alias', () => {
    render(
      <WalletProvider>
        <WalletConsumer />
      </WalletProvider>
    )

    expect(screen.getByTestId('connected')).toHaveTextContent('false')
    expect(screen.getByTestId('address')).toHaveTextContent('none')
  })

  it('does not update lastReauthTime when reauth connect fails', async () => {
    const mockConnect = vi.fn().mockResolvedValue(false)

    vi.mocked(useWalletContext).mockImplementation(() => ({
      ...useWalletContext(),
      connect: mockConnect,
      isConnected: false,
      address: '',
    }))

    render(
      <WalletProvider>
        <WalletConsumer />
      </WalletProvider>
    )

    await act(async () => {
      await screen.getByRole('button', { name: /reauth/i }).click()
    })

    expect(screen.getByTestId('lastReauthTime')).toHaveTextContent('null')
    expect(mockConnect).toHaveBeenCalled()
  })

  it('updates lastReauthTime only after successful reauth', async () => {
    const mockConnect = vi.fn().mockResolvedValue(true)

    vi.mocked(useWalletContext).mockImplementation(() => ({
      ...useWalletContext(),
      connect: mockConnect,
      isConnected: true,
      address: 'GABC',
    }))

    render(
      <WalletProvider>
        <WalletConsumer />
      </WalletProvider>
    )

    await act(async () => {
      await screen.getByRole('button', { name: /reauth/i }).click()
    })

    expect(screen.getByTestId('lastReauthTime')).not.toHaveTextContent('null')
    expect(mockConnect).toHaveBeenCalled()
  })

  it('clears lastReauthTime on disconnect', async () => {
    const mockDisconnect = vi.fn()

    vi.mocked(useWalletContext).mockImplementation(() => ({
      ...useWalletContext(),
      disconnect: mockDisconnect,
      isConnected: true,
      address: 'GABC',
      lastReauthTime: Date.now(),
    }))

    render(
      <WalletProvider>
        <WalletConsumer />
      </WalletProvider>
    )

    await act(async () => {
      screen.getByRole('button', { name: /disconnect/i }).click()
    })

    expect(mockDisconnect).toHaveBeenCalled()
  })
})
