import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { AuthProvider } from '../contexts/AuthContext'
import { LoginPage } from './LoginPage'

afterEach(() => {
  cleanup()
})

describe('LoginPage', () => {
  it('shows the Smart Expense name', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(screen.getByText('Smart Expense')).toBeInTheDocument()
    expect(screen.queryByText('ApprovalFlow')).not.toBeInTheDocument()
  })
})
