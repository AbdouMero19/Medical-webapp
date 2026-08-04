import fs from 'node:fs'
import path from 'node:path'
import {
  createCipheriv,
  createDecipheriv,
  randomBytes
} from 'node:crypto'
import initSqlJs from 'sql.js/dist/sql-asm.js'
import type { Database, SqlJsStatic } from 'sql.js'

const MAGIC = Buffer.from('DENTIADB1')
const IV_LENGTH = 12
const TAG_LENGTH = 16

type Params = Array<string | number | null | Uint8Array>
type Row = Record<string, unknown>

function normalizeParams(params: unknown[]): Params {
  return params.map((value) => {
    if (value === undefined) return null
    if (
      value === null
      || typeof value === 'string'
      || typeof value === 'number'
      || value instanceof Uint8Array
    ) {
      return value
    }
    if (typeof value === 'boolean') return value ? 1 : 0
    return String(value)
  })
}

function encryptDatabase(source: Uint8Array, keyHex: string): Buffer {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv)
  const encrypted = Buffer.concat([cipher.update(source), cipher.final()])
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), encrypted])
}

function decryptDatabase(source: Buffer, keyHex: string): Uint8Array {
  if (!source.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Format de base Meridja invalide.')
  }
  const ivStart = MAGIC.length
  const tagStart = ivStart + IV_LENGTH
  const dataStart = tagStart + TAG_LENGTH
  const decipher = createDecipheriv(
    'aes-256-gcm',
    Buffer.from(keyHex, 'hex'),
    source.subarray(ivStart, tagStart)
  )
  decipher.setAuthTag(source.subarray(tagStart, dataStart))
  return Buffer.concat([decipher.update(source.subarray(dataStart)), decipher.final()])
}

class StatementAdapter {
  constructor(
    private readonly owner: EncryptedSqlite,
    private readonly sql: string
  ) {}

  run(...params: unknown[]): { changes: number } {
    return this.owner.run(this.sql, normalizeParams(params))
  }

  get(...params: unknown[]): Row | undefined {
    return this.owner.get(this.sql, normalizeParams(params))
  }

  all(...params: unknown[]): Row[] {
    return this.owner.all(this.sql, normalizeParams(params))
  }
}

export class EncryptedSqlite {
  private static sqlPromise: Promise<SqlJsStatic> | null = null
  private transactionDepth = 0
  private dirty = false
  open = true

  private constructor(
    private readonly sqlModule: SqlJsStatic,
    private readonly database: Database,
    private readonly filePath: string,
    private readonly keyHex: string
  ) {}

  static async create(filePath: string, keyHex: string): Promise<EncryptedSqlite> {
    if (!this.sqlPromise) this.sqlPromise = initSqlJs()
    const SQL = await this.sqlPromise
    const previousPath = `${filePath}.previous`
    let database: Database

    if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) {
      try {
        database = new SQL.Database(decryptDatabase(fs.readFileSync(filePath), keyHex))
      } catch (error) {
        if (!fs.existsSync(previousPath)) throw error
        database = new SQL.Database(decryptDatabase(fs.readFileSync(previousPath), keyHex))
      }
    } else if (fs.existsSync(previousPath)) {
      database = new SQL.Database(decryptDatabase(fs.readFileSync(previousPath), keyHex))
    } else {
      database = new SQL.Database()
    }

    return new EncryptedSqlite(SQL, database, filePath, keyHex)
  }

  prepare(sql: string): StatementAdapter {
    this.assertOpen()
    return new StatementAdapter(this, sql)
  }

  exec(sql: string): void {
    this.assertOpen()
    this.database.exec(sql)
    if (/\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql)) {
      this.changed()
    }
  }

  pragma(command: string, options?: { simple?: boolean }): unknown {
    this.assertOpen()
    const normalized = command.trim()
    if (/^key\s*=/i.test(normalized)) return undefined
    if (/^journal_mode\s*=/i.test(normalized)) return 'memory'
    if (/^wal_checkpoint/i.test(normalized)) {
      this.persist()
      return 'ok'
    }
    const rows = this.all(`PRAGMA ${normalized}`, [])
    if (options?.simple) {
      const row = rows[0]
      return row ? Object.values(row)[0] : undefined
    }
    return rows
  }

  transaction<TArgs extends unknown[], TResult>(
    callback: (...args: TArgs) => TResult
  ): (...args: TArgs) => TResult {
    return (...args: TArgs): TResult => {
      const outermost = this.transactionDepth === 0
      if (outermost) this.database.run('BEGIN')
      this.transactionDepth += 1
      try {
        const result = callback(...args)
        this.transactionDepth -= 1
        if (outermost) {
          this.database.run('COMMIT')
          if (this.dirty) this.persist()
        }
        return result
      } catch (error) {
        this.transactionDepth -= 1
        if (outermost) {
          this.database.run('ROLLBACK')
          this.dirty = false
        }
        throw error
      }
    }
  }

  close(): void {
    if (!this.open) return
    this.persist()
    this.database.close()
    this.open = false
  }

  run(sql: string, params: Params): { changes: number } {
    this.assertOpen()
    this.database.run(sql, params)
    const changes = this.database.getRowsModified()
    if (/\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP)\b/i.test(sql)) {
      this.changed()
    }
    return { changes }
  }

  get(sql: string, params: Params): Row | undefined {
    return this.all(sql, params)[0]
  }

  all(sql: string, params: Params): Row[] {
    this.assertOpen()
    const statement = this.database.prepare(sql)
    try {
      statement.bind(params)
      const rows: Row[] = []
      while (statement.step()) rows.push(statement.getAsObject())
      return rows
    } finally {
      statement.free()
    }
  }

  integrityCheck(): boolean {
    const row = this.get('PRAGMA integrity_check', [])
    return Boolean(row && Object.values(row)[0] === 'ok')
  }

  static async checkFile(filePath: string, keyHex: string): Promise<boolean> {
    if (!this.sqlPromise) this.sqlPromise = initSqlJs()
    const SQL = await this.sqlPromise
    const probe = new SQL.Database(decryptDatabase(fs.readFileSync(filePath), keyHex))
    try {
      const result = probe.exec('PRAGMA integrity_check')
      return result[0]?.values[0]?.[0] === 'ok'
    } finally {
      probe.close()
    }
  }

  private changed(): void {
    this.dirty = true
    if (this.transactionDepth === 0) this.persist()
  }

  private persist(): void {
    if (!this.open || (!this.dirty && fs.existsSync(this.filePath))) return
    const directory = path.dirname(this.filePath)
    const nextPath = `${this.filePath}.next`
    const previousPath = `${this.filePath}.previous`
    fs.mkdirSync(directory, { recursive: true })

    const encrypted = encryptDatabase(this.database.export(), this.keyHex)
    const descriptor = fs.openSync(nextPath, 'w')
    try {
      fs.writeFileSync(descriptor, encrypted)
      fs.fsyncSync(descriptor)
    } finally {
      fs.closeSync(descriptor)
    }

    if (fs.existsSync(previousPath)) fs.rmSync(previousPath, { force: true })
    if (fs.existsSync(this.filePath)) fs.renameSync(this.filePath, previousPath)
    fs.renameSync(nextPath, this.filePath)
    this.dirty = false
  }

  private assertOpen(): void {
    if (!this.open) throw new Error('Base de données fermée.')
  }
}
