import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AiPlaceholder } from '../../src/features/ai/AiPlaceholder'

describe('AiPlaceholder', () => {
  it('previews the future controls without pretending to generate music', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    render(<AiPlaceholder />)

    expect(screen.getByLabelText('速度 BPM')).toBeInTheDocument()
    expect(screen.getByLabelText('生成时长')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '敲击节奏种子' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'AI 续写功能开发中' })).toBeDisabled()
    expect(screen.getByText(/后期开发/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '敲击节奏种子' }))
    expect(screen.getByText('已记录 1 次敲击')).toBeInTheDocument()
    expect(screen.getByTestId('tap-ripple')).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
})
