import { describe, expect, it } from 'vitest'
import { validateAuthForm, validateField } from './LoginPage'

describe('LoginPage form validation', () => {
  it('validates login email and password in Spanish', () => {
    expect(
      validateAuthForm('login', { name: '', email: 'mal', password: '123', confirmPassword: '' }),
    ).toEqual({
      email: 'Usa un formato válido: nombre@dominio.com',
      password: 'Mínimo 6 caracteres.',
    })
    expect(
      validateAuthForm('login', {
        name: '',
        email: 'usuario@circuitforge.dev',
        password: 'password123',
        confirmPassword: '',
      }),
    ).toEqual({})
  })

  it('validates register name, email, password and confirmation match', () => {
    expect(
      validateField('register', 'name', {
        name: 'A',
        email: 'a@b.com',
        password: 'password1',
        confirmPassword: 'password1',
      }),
    ).toContain('mínimo 2 caracteres')

    expect(
      validateField('register', 'confirmPassword', {
        name: 'Sofía',
        email: 'a@b.com',
        password: 'password1',
        confirmPassword: 'otra',
      }),
    ).toBe('Las contraseñas no coinciden. Revísalas.')

    expect(
      validateAuthForm('register', {
        name: 'Sofía Ruiz',
        email: 'sofia@circuitforge.dev',
        password: 'password1',
        confirmPassword: 'password1',
      }),
    ).toEqual({})
  })
})
