import { describe, expect, it } from 'vitest'
import { resolveSafeNextPath } from './authClient'

describe('authClient helpers', () => {
  it('resolves safe relative ?next= targets and blocks external redirects', () => {
    expect(resolveSafeNextPath(null)).toBe('/editor')
    expect(resolveSafeNextPath('/laboratorio')).toBe('/laboratorio')
    expect(resolveSafeNextPath('/proyectos/123')).toBe('/proyectos/123')
    expect(resolveSafeNextPath('https://evil.com')).toBe('/editor')
    expect(resolveSafeNextPath('//evil.com')).toBe('/editor')
    expect(resolveSafeNextPath('/login')).toBe('/editor')
  })
})
