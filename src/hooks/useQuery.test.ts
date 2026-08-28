import { renderHook, act, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { useQuery } from './useQuery'

const asyncSuccess = () => Promise.resolve({ id: 1 })
const asyncFailure = () => Promise.reject(new Error('fetch failed'))

describe('useQuery — resetOnDisable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('clears data and error when disabled with resetOnDisable=true', async () => {
    vi.mocked(navigator).onLine = true

    const { result, rerender } = renderHook(
      ({ enabled }) => useQuery<{ id: number }>(asyncSuccess, { enabled, resetOnDisable: true }),
      { initialProps: { enabled: true } as { enabled: boolean } }
    )

    await waitFor(() => {
      expect(result.current.data).toEqual({ id: 1 })
    })

    rerender({ enabled: false })

    await waitFor(() => {
      expect(result.current.data).toBeUndefined()
      expect(result.current.error).toBeNull()
    })
  })

  it('preserves data and error when disabled without resetOnDisable', async () => {
    vi.mocked(navigator).onLine = true

    const { result, rerender } = renderHook(
      ({ enabled }) => useQuery<{ id: number }>(asyncSuccess, { enabled }),
      { initialProps: { enabled: true } as { enabled: boolean } }
    )

    await waitFor(() => {
      expect(result.current.data).toEqual({ id: 1 })
    })

    rerender({ enabled: false })

    await waitFor(() => {
      expect(result.current.data).toEqual({ id: 1 })
      expect(result.current.error).toBeNull()
    })
  })

  it('refetches when re-enabled after resetOnDisable cleared data', async () => {
    vi.mocked(navigator).onLine = true

    const { result, rerender } = renderHook(
      ({ enabled }) => useQuery<{ id: number }>(asyncSuccess, { enabled, resetOnDisable: true }),
      { initialProps: { enabled: true } as { enabled: boolean } }
    )

    await waitFor(() => {
      expect(result.current.data).toEqual({ id: 1 })
    })

    rerender({ enabled: false })

    await waitFor(() => {
      expect(result.current.data).toBeUndefined()
    })

    rerender({ enabled: true })

    await waitFor(() => {
      expect(result.current.data).toEqual({ id: 1 })
    })
  })
})
