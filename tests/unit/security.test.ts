import { describe, expect, it } from 'vitest'
import {
  createDatabaseKey,
  hashPassword,
  normalizeUsername,
  verifyPassword
} from '../../src/main/services/security'

describe('local security primitives', () => {
  it('hashes and verifies account passwords without storing the original value', () => {
    const encoded = hashPassword('Dentia-Test-2026')
    expect(encoded).not.toContain('Dentia-Test-2026')
    expect(verifyPassword('Dentia-Test-2026', encoded)).toBe(true)
    expect(verifyPassword('wrong-password', encoded)).toBe(false)
  })

  it('creates a 256-bit hexadecimal database key', () => {
    expect(createDatabaseKey()).toMatch(/^[a-f0-9]{64}$/)
  })

  it('normalizes account names consistently', () => {
    expect(normalizeUsername('  Docteur  ')).toBe('docteur')
  })
})
