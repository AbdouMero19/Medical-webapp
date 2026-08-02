import {
  randomBytes,
  scryptSync,
  timingSafeEqual
} from 'node:crypto'

const SCRYPT_COST = 32768
const KEY_LENGTH = 64

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, KEY_LENGTH, {
    N: SCRYPT_COST,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  })

  return [
    'scrypt',
    String(SCRYPT_COST),
    salt.toString('base64'),
    hash.toString('base64')
  ].join('$')
}

export function verifyPassword(password: string, encoded: string): boolean {
  try {
    const [algorithm, costText, saltText, hashText] = encoded.split('$')
    if (algorithm !== 'scrypt') return false

    const expected = Buffer.from(hashText, 'base64')
    const actual = scryptSync(password, Buffer.from(saltText, 'base64'), expected.length, {
      N: Number(costText),
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024
    })
    return timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

export function createDatabaseKey(): string {
  return randomBytes(32).toString('hex')
}

export function normalizeUsername(value: string): string {
  return value.trim().toLocaleLowerCase('fr-DZ')
}
