"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// scripts/seed-demo.ts
var import_node_fs3 = __toESM(require("node:fs"));
var import_node_path3 = __toESM(require("node:path"));
var import_electron2 = require("electron");

// src/main/services/database.ts
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_path2 = __toESM(require("node:path"));
var import_node_crypto3 = require("node:crypto");
var import_electron = require("electron");

// src/shared/branding.ts
var DEFAULT_CLINIC_NAME = "Dentia Cabinet";

// src/main/services/security.ts
var import_node_crypto = require("node:crypto");
var SCRYPT_COST = 32768;
var KEY_LENGTH = 64;
function hashPassword(password) {
  const salt = (0, import_node_crypto.randomBytes)(16);
  const hash = (0, import_node_crypto.scryptSync)(password, salt, KEY_LENGTH, {
    N: SCRYPT_COST,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  });
  return [
    "scrypt",
    String(SCRYPT_COST),
    salt.toString("base64"),
    hash.toString("base64")
  ].join("$");
}
function verifyPassword(password, encoded) {
  try {
    const [algorithm, costText, saltText, hashText] = encoded.split("$");
    if (algorithm !== "scrypt") return false;
    const expected = Buffer.from(hashText, "base64");
    const actual = (0, import_node_crypto.scryptSync)(password, Buffer.from(saltText, "base64"), expected.length, {
      N: Number(costText),
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024
    });
    return (0, import_node_crypto.timingSafeEqual)(expected, actual);
  } catch {
    return false;
  }
}
function createDatabaseKey() {
  return (0, import_node_crypto.randomBytes)(32).toString("hex");
}

// src/main/services/encryptedSqlite.ts
var import_node_fs = __toESM(require("node:fs"));
var import_node_path = __toESM(require("node:path"));
var import_node_crypto2 = require("node:crypto");
var import_sql_asm = __toESM(require("sql.js/dist/sql-asm.js"));
var MAGIC = Buffer.from("DENTIADB1");
var IV_LENGTH = 12;
var TAG_LENGTH = 16;
function normalizeParams(params) {
  return params.map((value) => {
    if (value === void 0) return null;
    if (value === null || typeof value === "string" || typeof value === "number" || value instanceof Uint8Array) {
      return value;
    }
    if (typeof value === "boolean") return value ? 1 : 0;
    return String(value);
  });
}
function encryptDatabase(source, keyHex) {
  const iv = (0, import_node_crypto2.randomBytes)(IV_LENGTH);
  const cipher = (0, import_node_crypto2.createCipheriv)("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  const encrypted = Buffer.concat([cipher.update(source), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), encrypted]);
}
function decryptDatabase(source, keyHex) {
  if (!source.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error("Format de base Dentia invalide.");
  }
  const ivStart = MAGIC.length;
  const tagStart = ivStart + IV_LENGTH;
  const dataStart = tagStart + TAG_LENGTH;
  const decipher = (0, import_node_crypto2.createDecipheriv)(
    "aes-256-gcm",
    Buffer.from(keyHex, "hex"),
    source.subarray(ivStart, tagStart)
  );
  decipher.setAuthTag(source.subarray(tagStart, dataStart));
  return Buffer.concat([decipher.update(source.subarray(dataStart)), decipher.final()]);
}
var StatementAdapter = class {
  constructor(owner, sql) {
    this.owner = owner;
    this.sql = sql;
  }
  run(...params) {
    return this.owner.run(this.sql, normalizeParams(params));
  }
  get(...params) {
    return this.owner.get(this.sql, normalizeParams(params));
  }
  all(...params) {
    return this.owner.all(this.sql, normalizeParams(params));
  }
};
var EncryptedSqlite = class _EncryptedSqlite {
  constructor(sqlModule, database, filePath, keyHex) {
    this.sqlModule = sqlModule;
    this.database = database;
    this.filePath = filePath;
    this.keyHex = keyHex;
  }
  static sqlPromise = null;
  transactionDepth = 0;
  dirty = false;
  open = true;
  static async create(filePath, keyHex) {
    if (!this.sqlPromise) this.sqlPromise = (0, import_sql_asm.default)();
    const SQL = await this.sqlPromise;
    const previousPath = `${filePath}.previous`;
    let database;
    if (import_node_fs.default.existsSync(filePath) && import_node_fs.default.statSync(filePath).size > 0) {
      try {
        database = new SQL.Database(decryptDatabase(import_node_fs.default.readFileSync(filePath), keyHex));
      } catch (error) {
        if (!import_node_fs.default.existsSync(previousPath)) throw error;
        database = new SQL.Database(decryptDatabase(import_node_fs.default.readFileSync(previousPath), keyHex));
      }
    } else if (import_node_fs.default.existsSync(previousPath)) {
      database = new SQL.Database(decryptDatabase(import_node_fs.default.readFileSync(previousPath), keyHex));
    } else {
      database = new SQL.Database();
    }
    return new _EncryptedSqlite(SQL, database, filePath, keyHex);
  }
  prepare(sql) {
    this.assertOpen();
    return new StatementAdapter(this, sql);
  }
  exec(sql) {
    this.assertOpen();
    this.database.exec(sql);
    if (/\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql)) {
      this.changed();
    }
  }
  pragma(command, options) {
    this.assertOpen();
    const normalized = command.trim();
    if (/^key\s*=/i.test(normalized)) return void 0;
    if (/^journal_mode\s*=/i.test(normalized)) return "memory";
    if (/^wal_checkpoint/i.test(normalized)) {
      this.persist();
      return "ok";
    }
    const rows = this.all(`PRAGMA ${normalized}`, []);
    if (options?.simple) {
      const row = rows[0];
      return row ? Object.values(row)[0] : void 0;
    }
    return rows;
  }
  transaction(callback) {
    return (...args) => {
      const outermost = this.transactionDepth === 0;
      if (outermost) this.database.run("BEGIN");
      this.transactionDepth += 1;
      try {
        const result = callback(...args);
        this.transactionDepth -= 1;
        if (outermost) {
          this.database.run("COMMIT");
          if (this.dirty) this.persist();
        }
        return result;
      } catch (error) {
        this.transactionDepth -= 1;
        if (outermost) {
          this.database.run("ROLLBACK");
          this.dirty = false;
        }
        throw error;
      }
    };
  }
  close() {
    if (!this.open) return;
    this.persist();
    this.database.close();
    this.open = false;
  }
  run(sql, params) {
    this.assertOpen();
    this.database.run(sql, params);
    const changes = this.database.getRowsModified();
    if (/\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP)\b/i.test(sql)) {
      this.changed();
    }
    return { changes };
  }
  get(sql, params) {
    return this.all(sql, params)[0];
  }
  all(sql, params) {
    this.assertOpen();
    const statement = this.database.prepare(sql);
    try {
      statement.bind(params);
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  }
  integrityCheck() {
    const row = this.get("PRAGMA integrity_check", []);
    return Boolean(row && Object.values(row)[0] === "ok");
  }
  static async checkFile(filePath, keyHex) {
    if (!this.sqlPromise) this.sqlPromise = (0, import_sql_asm.default)();
    const SQL = await this.sqlPromise;
    const probe = new SQL.Database(decryptDatabase(import_node_fs.default.readFileSync(filePath), keyHex));
    try {
      const result = probe.exec("PRAGMA integrity_check");
      return result[0]?.values[0]?.[0] === "ok";
    } finally {
      probe.close();
    }
  }
  changed() {
    this.dirty = true;
    if (this.transactionDepth === 0) this.persist();
  }
  persist() {
    if (!this.open || !this.dirty && import_node_fs.default.existsSync(this.filePath)) return;
    const directory = import_node_path.default.dirname(this.filePath);
    const nextPath = `${this.filePath}.next`;
    const previousPath = `${this.filePath}.previous`;
    import_node_fs.default.mkdirSync(directory, { recursive: true });
    const encrypted = encryptDatabase(this.database.export(), this.keyHex);
    const descriptor = import_node_fs.default.openSync(nextPath, "w");
    try {
      import_node_fs.default.writeFileSync(descriptor, encrypted);
      import_node_fs.default.fsyncSync(descriptor);
    } finally {
      import_node_fs.default.closeSync(descriptor);
    }
    if (import_node_fs.default.existsSync(previousPath)) import_node_fs.default.rmSync(previousPath, { force: true });
    if (import_node_fs.default.existsSync(this.filePath)) import_node_fs.default.renameSync(this.filePath, previousPath);
    import_node_fs.default.renameSync(nextPath, this.filePath);
    this.dirty = false;
  }
  assertOpen() {
    if (!this.open) throw new Error("Base de donn\xE9es ferm\xE9e.");
  }
};

// src/main/services/database.ts
var DEFAULT_PROCEDURES = [
  ["CONS", "Consultation", 2e5, "none"],
  ["DETAR", "D\xE9tartrage", 4e5, "none"],
  ["SOIN", "Soin carie", 5e5, "none"],
  ["EXTR", "Extraction", 5e5, "extraction"],
  ["ENDO", "Traitement canalaire", 12e5, "root_canal"],
  ["COMP", "Composite", 6e5, "none"],
  ["COUR", "Couronne", 25e5, "crown"],
  ["PROTH", "Proth\xE8se dentaire", 3e6, "none"]
];
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function localDateIso(date = /* @__PURE__ */ new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}
function nullableText(value) {
  const cleaned = cleanText(value);
  return cleaned || null;
}
function parseBrandTheme(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
var ClinicDatabase = class {
  constructor(dataDirectory) {
    this.dataDirectory = dataDirectory;
    this.dbPath = import_node_path2.default.join(dataDirectory, "dentia.sqlite");
    this.keyPath = import_node_path2.default.join(dataDirectory, "dentia.key");
  }
  db = null;
  dbPath;
  keyPath;
  databaseKey = "";
  async open() {
    import_node_fs2.default.mkdirSync(this.dataDirectory, { recursive: true });
    this.databaseKey = this.loadOrCreateDatabaseKey();
    this.db = await EncryptedSqlite.create(this.dbPath, this.databaseKey);
    this.db.pragma("foreign_keys = ON");
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("synchronous = FULL");
    this.db.pragma("busy_timeout = 5000");
    this.migrate();
  }
  close() {
    if (!this.db?.open) return;
    try {
      this.db.pragma("wal_checkpoint(TRUNCATE)");
    } finally {
      this.db.close();
      this.db = null;
    }
  }
  async reopen() {
    this.close();
    await this.open();
  }
  getKey() {
    return this.databaseKey;
  }
  replaceKeyFile(databaseKey) {
    if (!import_electron.safeStorage.isEncryptionAvailable()) {
      throw new Error("Le chiffrement s\xE9curis\xE9 de Windows est indisponible.");
    }
    const protectedKey = import_electron.safeStorage.encryptString(databaseKey);
    import_node_fs2.default.writeFileSync(this.keyPath, protectedKey);
  }
  checkpoint() {
    this.requireDb().pragma("wal_checkpoint(TRUNCATE)");
  }
  async integrityCheck(databasePath = this.dbPath, key = this.databaseKey) {
    return EncryptedSqlite.checkFile(databasePath, key);
  }
  hasUsers() {
    const row = this.requireDb().prepare("SELECT count(*) AS count FROM users").get();
    return Number(row.count) > 0;
  }
  hasDeveloperAccess() {
    if (this.hasUsers()) return true;
    const row = this.requireDb().prepare(`
      SELECT value FROM meta WHERE key = 'developer_access_granted'
    `).get();
    return row?.value === "1";
  }
  grantDeveloperAccess() {
    this.requireDb().prepare(`
      INSERT OR REPLACE INTO meta (key, value)
      VALUES ('developer_access_granted', '1')
    `).run();
  }
  setup(input) {
    if (this.hasUsers()) throw new Error("Le cabinet est d\xE9j\xE0 configur\xE9.");
    if (!this.hasDeveloperAccess()) {
      throw new Error("Le code d\u2019acc\xE8s d\xE9veloppeur doit \xEAtre valid\xE9 avant la configuration.");
    }
    const db = this.requireDb();
    const timestamp = nowIso();
    const userId = (0, import_node_crypto3.randomUUID)();
    db.transaction(() => {
      db.prepare(`
        UPDATE clinic_settings SET
          clinic_name = ?,
          doctor_name = ?,
          phone = ?,
          address = ?,
          logo_data_url = ?,
          use_logo_colors = ?,
          brand_theme_json = ?,
          updated_at = ?
        WHERE id = 1
      `).run(
        cleanText(input.clinicName) || DEFAULT_CLINIC_NAME,
        cleanText(input.doctorName),
        cleanText(input.phone),
        cleanText(input.address),
        input.logoDataUrl || null,
        input.useLogoColors ? 1 : 0,
        input.brandTheme ? JSON.stringify(input.brandTheme) : null,
        timestamp
      );
      db.prepare(`
        INSERT INTO users (
          id, username, display_name, phone, role, password_hash,
          is_active, created_at, updated_at
        ) VALUES (?, ?, ?, '', 'chief_doctor', ?, 1, ?, ?)
      `).run(
        userId,
        userId,
        cleanText(input.doctorName),
        hashPassword(input.password),
        timestamp,
        timestamp
      );
      this.audit(userId, "cabinet.setup", "clinic", "1", {
        clinicName: cleanText(input.clinicName) || DEFAULT_CLINIC_NAME,
        customBranding: Boolean(input.logoDataUrl)
      });
    })();
    return {
      id: userId,
      displayName: cleanText(input.doctorName),
      phone: "",
      role: "chief_doctor"
    };
  }
  authenticate(userId, password) {
    const db = this.requireDb();
    const row = db.prepare(`
      SELECT id, display_name, phone, role, password_hash, is_active
      FROM users WHERE id = ?
    `).get(userId);
    if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
      return null;
    }
    db.prepare("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?").run(nowIso(), nowIso(), row.id);
    return {
      id: row.id,
      displayName: row.display_name,
      phone: row.phone || "",
      role: row.role
    };
  }
  verifyUserPassword(userId, password) {
    const row = this.requireDb().prepare(`
      SELECT password_hash, is_active FROM users WHERE id = ?
    `).get(userId);
    return Boolean(row?.is_active && verifyPassword(password, row.password_hash));
  }
  getSettings() {
    const row = this.requireDb().prepare("SELECT * FROM clinic_settings WHERE id = 1").get();
    return {
      clinicName: row.clinic_name || DEFAULT_CLINIC_NAME,
      doctorName: row.doctor_name,
      phone: row.phone,
      address: row.address,
      currency: row.currency,
      locale: row.locale,
      logoDataUrl: row.logo_data_url || null,
      useLogoColors: Boolean(row.use_logo_colors),
      brandTheme: parseBrandTheme(row.brand_theme_json),
      backupFolder: row.backup_folder,
      cloudBackupFolder: row.cloud_backup_folder || null,
      backupConfigured: Boolean(row.backup_folder && row.backup_secret_protected)
    };
  }
  getProtectedBackupSecret() {
    const row = this.requireDb().prepare("SELECT backup_secret_protected FROM clinic_settings WHERE id = 1").get();
    return row.backup_secret_protected || null;
  }
  updateSettings(input, actorId) {
    const allowed = {
      clinicName: "clinic_name",
      doctorName: "doctor_name",
      phone: "phone",
      address: "address",
      currency: "currency",
      locale: "locale",
      backupFolder: "backup_folder",
      cloudBackupFolder: "cloud_backup_folder",
      logoDataUrl: "logo_data_url",
      useLogoColors: "use_logo_colors",
      brandTheme: "brand_theme_json"
    };
    const entries = Object.entries(input).filter(([key]) => key in allowed);
    if (!entries.length) return;
    const sets = entries.map(([key]) => `${allowed[key]} = ?`);
    const values = entries.map(([key, value]) => {
      if (key === "useLogoColors") return value ? 1 : 0;
      if (key === "brandTheme") return value ? JSON.stringify(value) : null;
      return value ?? null;
    });
    this.requireDb().prepare(`
      UPDATE clinic_settings
      SET ${sets.join(", ")}, updated_at = ?
      WHERE id = 1
    `).run(...values, nowIso());
    this.audit(actorId, "settings.update", "clinic", "1", {
      fields: entries.map(([key]) => key)
    });
  }
  configureBackup(folder, cloudFolder, protectedSecret, actorId) {
    this.requireDb().prepare(`
      UPDATE clinic_settings
      SET backup_folder = ?, cloud_backup_folder = ?, backup_secret_protected = ?, updated_at = ?
      WHERE id = 1
    `).run(folder, cloudFolder, protectedSecret, nowIso());
    this.audit(actorId, "backup.configure", "clinic", "1", {
      localFolder: folder,
      cloudFolder
    });
  }
  listPatients(query = "", archived = false, actor) {
    const term = `%${query.trim()}%`;
    const doctorId = actor.role === "doctor" ? actor.id : null;
    const rows = this.requireDb().prepare(`
      SELECT
        p.*,
        COALESCE((
          SELECT SUM(c.amount_minor) FROM charges c
          LEFT JOIN visits cv ON cv.id = c.visit_id
          LEFT JOIN treatments ct ON ct.id = c.treatment_id
          WHERE c.patient_id = p.id AND c.voided_at IS NULL
            AND (? IS NULL OR COALESCE(ct.doctor_id, cv.doctor_id) = ?)
        ), 0) - COALESCE((
          SELECT SUM(pay.amount_minor) FROM payments pay
          WHERE pay.patient_id = p.id AND pay.voided_at IS NULL
            AND (? IS NULL OR pay.doctor_id = ?)
        ), 0) AS balance_minor,
        (
          SELECT a.start_at FROM appointments a
          WHERE a.patient_id = p.id
            AND a.start_at >= ?
            AND a.status IN ('scheduled', 'confirmed')
            AND (? IS NULL OR a.doctor_id = ?)
          ORDER BY a.start_at ASC LIMIT 1
        ) AS next_appointment,
        (
          SELECT d.display_name
          FROM treatments t
          JOIN users d ON d.id = t.doctor_id
          WHERE t.patient_id = p.id
            AND t.deleted_at IS NULL
            AND (? IS NULL OR t.doctor_id = ?)
          ORDER BY
            COALESCE(
              (SELECT MAX(v.visit_date) FROM visits v WHERE v.treatment_id = t.id),
              t.started_at,
              substr(t.created_at, 1, 10)
            ) DESC,
            t.created_at DESC
          LIMIT 1
        ) AS last_doctor_name
      FROM patients p
      WHERE
        (${archived ? "p.archived_at IS NOT NULL" : "p.archived_at IS NULL"})
        AND (
          ? = '%%'
          OR p.first_name LIKE ?
          OR p.last_name LIKE ?
          OR p.phone LIKE ?
          OR p.patient_number LIKE ?
          OR (p.first_name || ' ' || p.last_name) LIKE ?
        )
      ORDER BY p.last_name COLLATE NOCASE, p.first_name COLLATE NOCASE
      LIMIT 300
    `).all(
      doctorId,
      doctorId,
      doctorId,
      doctorId,
      nowIso(),
      doctorId,
      doctorId,
      doctorId,
      doctorId,
      term,
      term,
      term,
      term,
      term,
      term
    );
    return rows.map(this.mapPatientSummary);
  }
  createPatient(input, actor, forceIncomplete = false) {
    const db = this.requireDb();
    const id = (0, import_node_crypto3.randomUUID)();
    const timestamp = nowIso();
    const sequence = db.prepare(`
      SELECT COALESCE(MAX(CAST(SUBSTR(patient_number, 3) AS INTEGER)), 0) + 1 AS next
      FROM patients
    `).get();
    const patientNumber = `P-${String(sequence.next).padStart(5, "0")}`;
    db.prepare(`
      INSERT INTO patients (
        id, patient_number, first_name, last_name, phone, email,
        date_of_birth, gender, address, occupation, emergency_contact,
        allergies, chronic_conditions, medications, medical_notes, is_incomplete,
        created_by, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `).run(
      id,
      patientNumber,
      cleanText(input.firstName),
      cleanText(input.lastName),
      cleanText(input.phone),
      cleanText(input.email),
      nullableText(input.dateOfBirth),
      nullableText(input.gender),
      cleanText(input.address),
      cleanText(input.occupation),
      cleanText(input.emergencyContact),
      actor.role !== "assistant" ? cleanText(input.allergies) : "",
      actor.role !== "assistant" ? cleanText(input.chronicConditions) : "",
      actor.role !== "assistant" ? cleanText(input.medications) : "",
      actor.role !== "assistant" ? cleanText(input.medicalNotes) : "",
      forceIncomplete || input.isComplete === false ? 1 : 0,
      actor.id,
      timestamp,
      timestamp
    );
    this.audit(actor.id, "patient.create", "patient", id, {
      patientNumber,
      incomplete: forceIncomplete || input.isComplete === false
    });
    return id;
  }
  updatePatient(id, input, actor) {
    const commonFields = [
      ["first_name", cleanText(input.firstName)],
      ["last_name", cleanText(input.lastName)],
      ["phone", cleanText(input.phone)],
      ["email", cleanText(input.email)],
      ["date_of_birth", nullableText(input.dateOfBirth)],
      ["gender", nullableText(input.gender)],
      ["address", cleanText(input.address)],
      ["occupation", cleanText(input.occupation)],
      ["emergency_contact", cleanText(input.emergencyContact)]
    ];
    const clinicalFields = actor.role !== "assistant" ? [
      ["allergies", cleanText(input.allergies)],
      ["chronic_conditions", cleanText(input.chronicConditions)],
      ["medications", cleanText(input.medications)],
      ["medical_notes", cleanText(input.medicalNotes)]
    ] : [];
    const fields = [...commonFields, ...clinicalFields];
    const result = this.requireDb().prepare(`
      UPDATE patients SET
        ${fields.map(([column]) => `${column} = ?`).join(", ")},
        is_incomplete = ?,
        updated_at = ?
      WHERE id = ? AND archived_at IS NULL
    `).run(...fields.map(([, value]) => value), input.isComplete === false ? 1 : 0, nowIso(), id);
    if (!result.changes) throw new Error("Patient introuvable ou archiv\xE9.");
    this.audit(actor.id, "patient.update", "patient", id, {
      fields: fields.map(([field]) => field)
    });
  }
  archivePatient(id, reason, restore, actorId) {
    const timestamp = nowIso();
    const result = restore ? this.requireDb().prepare(`
          UPDATE patients
          SET archived_at = NULL, archived_by = NULL, archive_reason = NULL, updated_at = ?
          WHERE id = ?
        `).run(timestamp, id) : this.requireDb().prepare(`
          UPDATE patients
          SET archived_at = ?, archived_by = ?, archive_reason = ?, updated_at = ?
          WHERE id = ?
        `).run(timestamp, actorId, cleanText(reason), timestamp, id);
    if (!result.changes) throw new Error("Patient introuvable.");
    this.audit(actorId, restore ? "patient.restore" : "patient.archive", "patient", id, {
      reason: cleanText(reason)
    });
  }
  getPatient(id, actor) {
    const db = this.requireDb();
    const doctorId = actor.role === "doctor" ? actor.id : null;
    const row = db.prepare(`
      SELECT
        p.*,
        COALESCE((
          SELECT SUM(c.amount_minor) FROM charges c
          LEFT JOIN visits cv ON cv.id = c.visit_id
          LEFT JOIN treatments ct ON ct.id = c.treatment_id
          WHERE c.patient_id = p.id AND c.voided_at IS NULL
            AND (? IS NULL OR COALESCE(ct.doctor_id, cv.doctor_id) = ?)
        ), 0) - COALESCE((
          SELECT SUM(pay.amount_minor) FROM payments pay
          WHERE pay.patient_id = p.id AND pay.voided_at IS NULL
            AND (? IS NULL OR pay.doctor_id = ?)
        ), 0) AS balance_minor,
        (
          SELECT a.start_at FROM appointments a
          WHERE a.patient_id = p.id
            AND a.start_at >= ?
            AND a.status IN ('scheduled', 'confirmed')
            AND (? IS NULL OR a.doctor_id = ?)
          ORDER BY a.start_at ASC LIMIT 1
        ) AS next_appointment,
        (
          SELECT d.display_name
          FROM treatments t
          JOIN users d ON d.id = t.doctor_id
          WHERE t.patient_id = p.id
            AND t.deleted_at IS NULL
            AND (? IS NULL OR t.doctor_id = ?)
          ORDER BY
            COALESCE(
              (SELECT MAX(v.visit_date) FROM visits v WHERE v.treatment_id = t.id),
              t.started_at,
              substr(t.created_at, 1, 10)
            ) DESC,
            t.created_at DESC
          LIMIT 1
        ) AS last_doctor_name
      FROM patients p WHERE p.id = ?
    `).get(
      doctorId,
      doctorId,
      doctorId,
      doctorId,
      nowIso(),
      doctorId,
      doctorId,
      doctorId,
      doctorId,
      id
    );
    if (!row) throw new Error("Patient introuvable.");
    const appointments = this.listAppointmentsForPatient(id, actor);
    const payments = this.listPaymentsForPatient(id, actor);
    const charges = this.listChargesForPatient(id, actor);
    const treatments = this.listTreatmentsForPatient(id, actor);
    const careTeam = this.listPatientCareTeam(id, actor);
    return {
      ...this.mapPatientSummary(row),
      email: row.email,
      address: row.address,
      occupation: row.occupation,
      emergencyContact: row.emergency_contact,
      allergies: actor.role !== "assistant" ? row.allergies : "",
      chronicConditions: actor.role !== "assistant" ? row.chronic_conditions : "",
      medications: actor.role !== "assistant" ? row.medications : "",
      medicalNotes: actor.role !== "assistant" ? row.medical_notes : "",
      careTeam,
      appointments,
      treatments,
      payments,
      charges
    };
  }
  listAppointments(from, to, actor, requestedDoctorId) {
    const doctorId = actor.role === "doctor" ? actor.id : requestedDoctorId ? this.resolveDoctor(actor, requestedDoctorId) : null;
    const rows = this.requireDb().prepare(`
      SELECT
        a.*,
        COALESCE(p.first_name || ' ' || p.last_name, a.guest_name) AS patient_name,
        CASE WHEN a.patient_id IS NULL THEN 'Sans dossier' ELSE p.patient_number END AS patient_number,
        COALESCE(p.phone, a.guest_phone, '') AS phone,
        COALESCE(p.is_incomplete, 0) AS patient_incomplete,
        d.display_name AS doctor_name
      FROM appointments a
      LEFT JOIN patients p ON p.id = a.patient_id
      JOIN users d ON d.id = a.doctor_id
      WHERE a.start_at >= ? AND a.start_at < ?
        AND (? IS NULL OR a.doctor_id = ?)
      ORDER BY a.start_at ASC
    `).all(from, to, doctorId, doctorId);
    return rows.map(this.mapAppointment);
  }
  saveAppointment(input, actor) {
    const db = this.requireDb();
    const id = input.id || (0, import_node_crypto3.randomUUID)();
    const existing = input.id ? db.prepare("SELECT id, doctor_id, start_at, calendar_order, status FROM appointments WHERE id = ?").get(input.id) : null;
    if (existing && actor.role === "doctor" && existing.doctor_id !== actor.id) {
      throw new Error("Vous ne pouvez modifier que vos propres rendez-vous.");
    }
    const doctorId = this.resolveDoctor(actor, input.doctorId || existing?.doctor_id);
    const duration = Math.max(10, Math.min(480, Number(input.durationMinutes) || 30));
    let patientId = input.patientId || null;
    const legacyNameParts = cleanText(input.guestName).split(/\s+/).filter(Boolean);
    const guestFirstName = cleanText(input.guestFirstName) || legacyNameParts[0] || "";
    const guestLastName = cleanText(input.guestLastName) || legacyNameParts.slice(1).join(" ");
    const guestPhone = cleanText(input.guestPhone);
    if (!patientId && (!guestFirstName || !guestLastName || !existing && !guestPhone)) {
      throw new Error("Indiquez le pr\xE9nom, le nom et le t\xE9l\xE9phone du patient.");
    }
    this.ensureNoAppointmentConflict(id, doctorId, input.startAt, duration);
    const targetDate = input.startAt.slice(0, 10);
    const calendarOrder = existing && existing.start_at.slice(0, 10) === targetDate ? Number(existing.calendar_order || 0) : this.nextAppointmentOrder(targetDate);
    db.transaction(() => {
      const createdIncompleteRecord = !patientId;
      if (!patientId) {
        patientId = this.createPatient({
          firstName: guestFirstName,
          lastName: guestLastName,
          phone: guestPhone
        }, actor, true);
      }
      if (existing) {
        db.prepare(`
          UPDATE appointments SET
            doctor_id = ?, patient_id = ?, guest_name = NULL, guest_phone = NULL,
            start_at = ?, duration_minutes = ?,
            reason = ?, notes = ?, calendar_order = ?, updated_by = ?, updated_at = ?
          WHERE id = ?
        `).run(
          doctorId,
          patientId,
          input.startAt,
          duration,
          cleanText(input.reason),
          cleanText(input.notes),
          calendarOrder,
          actor.id,
          nowIso(),
          id
        );
        this.audit(actor.id, "appointment.update", "appointment", id, {
          fields: ["patient", "schedule", "reason", "notes"]
        });
      } else {
        const timestamp = nowIso();
        db.prepare(`
          INSERT INTO appointments (
            id, doctor_id, patient_id, guest_name, guest_phone,
            start_at, duration_minutes, reason, notes, calendar_order,
            status, created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)
        `).run(
          id,
          doctorId,
          patientId,
          input.startAt,
          duration,
          cleanText(input.reason),
          cleanText(input.notes),
          calendarOrder,
          actor.id,
          actor.id,
          timestamp,
          timestamp
        );
        db.prepare(`
          INSERT INTO appointment_status_history (
            id, appointment_id, from_status, to_status, reason, changed_by, changed_at
          ) VALUES (?, ?, NULL, 'scheduled', '', ?, ?)
        `).run((0, import_node_crypto3.randomUUID)(), id, actor.id, timestamp);
        this.audit(actor.id, "appointment.create", "appointment", id, {
          startAt: input.startAt,
          doctorId,
          patientType: createdIncompleteRecord ? "incomplete_record" : "registered"
        });
      }
    })();
    return id;
  }
  setAppointmentStatus(id, status, reason, actor) {
    const db = this.requireDb();
    const row = db.prepare("SELECT status, doctor_id FROM appointments WHERE id = ?").get(id);
    if (!row) throw new Error("Rendez-vous introuvable.");
    if (actor.role === "doctor" && row.doctor_id !== actor.id) {
      throw new Error("Vous ne pouvez modifier que vos propres rendez-vous.");
    }
    const timestamp = nowIso();
    db.transaction(() => {
      db.prepare(`
        UPDATE appointments SET
          status = ?, cancellation_reason = ?, updated_by = ?, updated_at = ?
        WHERE id = ?
      `).run(
        status,
        ["cancelled", "missed"].includes(status) ? cleanText(reason) : null,
        actor.id,
        timestamp,
        id
      );
      db.prepare(`
        INSERT INTO appointment_status_history (
          id, appointment_id, from_status, to_status, reason, changed_by, changed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run((0, import_node_crypto3.randomUUID)(), id, row.status, status, cleanText(reason), actor.id, timestamp);
      this.audit(actor.id, "appointment.status", "appointment", id, {
        from: row.status,
        to: status,
        reason: cleanText(reason)
      });
    })();
  }
  saveTreatment(input, actor) {
    const db = this.requireDb();
    const id = input.id || (0, import_node_crypto3.randomUUID)();
    const existing = input.id ? db.prepare(`
          SELECT id, doctor_id, scope, procedure_id, procedure_name, planned_price_minor
          FROM treatments
          WHERE id = ? AND deleted_at IS NULL
        `).get(input.id) : null;
    if (input.id && !existing) throw new Error("Traitement introuvable.");
    if (existing && actor.role === "doctor" && existing.doctor_id !== actor.id) {
      throw new Error("Vous ne pouvez modifier que vos propres traitements.");
    }
    const hasHistory = existing ? Boolean(db.prepare(`
        SELECT 1 AS used FROM visits WHERE treatment_id = ?
        UNION ALL
        SELECT 1 AS used FROM charges WHERE treatment_id = ?
        UNION ALL
        SELECT 1 AS used FROM payment_allocations WHERE treatment_id = ?
        LIMIT 1
      `).get(existing.id, existing.id, existing.id)) : false;
    const hasClinicalOrPaymentHistory = existing ? Boolean(db.prepare(`
        SELECT 1 AS used FROM visits WHERE treatment_id = ?
        UNION ALL
        SELECT 1 AS used FROM payment_allocations WHERE treatment_id = ?
        LIMIT 1
      `).get(existing.id, existing.id)) : false;
    if (existing && existing.scope !== input.scope && hasHistory) {
      throw new Error("La port\xE9e ne peut plus \xEAtre modifi\xE9e apr\xE8s un avancement, une facture ou un paiement.");
    }
    const uniqueTeeth = new Set(input.teeth.map((tooth) => tooth.toothCode));
    if (uniqueTeeth.size !== input.teeth.length) {
      throw new Error("Une dent ne peut appara\xEEtre qu\u2019une fois dans un traitement.");
    }
    if (input.scope === "all" && !cleanText(input.procedureName)) {
      throw new Error("S\xE9lectionnez un acte pour le traitement global.");
    }
    if (input.scope === "selected" && input.teeth.length !== 1) {
      throw new Error("S\xE9lectionnez exactement une dent pour ce traitement.");
    }
    const derivedTitle = input.scope === "all" ? cleanText(input.procedureName) : cleanText(input.teeth[0]?.procedureName);
    if (!derivedTitle) throw new Error("S\xE9lectionnez un acte pour ce traitement.");
    if (existing && hasClinicalOrPaymentHistory) {
      const currentTooth = existing.scope === "selected" ? db.prepare(`
            SELECT tooth_code, procedure_id, procedure_name, planned_price_minor
            FROM treatment_teeth WHERE treatment_id = ? LIMIT 1
          `).get(existing.id) : null;
      const financialPlanChanged = input.scope === "all" ? existing.scope !== "all" || existing.procedure_id !== (input.procedureId || null) || existing.procedure_name !== cleanText(input.procedureName) || Number(existing.planned_price_minor) !== Math.max(0, Math.round(input.plannedPriceMinor || 0)) : existing.scope !== "selected" || currentTooth?.tooth_code !== input.teeth[0]?.toothCode || currentTooth?.procedure_id !== (input.teeth[0]?.procedureId || null) || currentTooth?.procedure_name !== cleanText(input.teeth[0]?.procedureName) || Number(currentTooth?.planned_price_minor || 0) !== Math.max(0, Math.round(input.teeth[0]?.plannedPriceMinor || 0));
      if (financialPlanChanged) {
        throw new Error("L\u2019acte, la dent et le prix ne peuvent plus \xEAtre modifi\xE9s apr\xE8s un avancement ou un paiement.");
      }
    }
    const timestamp = nowIso();
    const doctorId = existing ? actor.role !== "doctor" ? this.resolveDoctor(actor, input.doctorId || existing.doctor_id) : actor.id : this.resolveDoctor(actor, input.doctorId);
    if (existing && doctorId !== existing.doctor_id && hasHistory) {
      throw new Error("Le docteur ne peut plus \xEAtre modifi\xE9 apr\xE8s un avancement, une facture ou un paiement.");
    }
    const status = input.status || (existing ? void 0 : "in_progress");
    if (input.nextAppointment && status !== "in_progress") {
      throw new Error("Un rendez-vous ne peut \xEAtre planifi\xE9 ici que pour un traitement en cours.");
    }
    const procedureEffectStatement = db.prepare(`
      SELECT odontogram_effect FROM procedures WHERE id = ? AND archived_at IS NULL
    `);
    const odontogramEffectFor = (procedureId) => {
      if (!procedureId) return "none";
      const procedure = procedureEffectStatement.get(procedureId);
      return procedure?.odontogram_effect || "none";
    };
    let nextAppointmentId = null;
    db.transaction(() => {
      if (existing) {
        db.prepare(`
          UPDATE treatments SET
            doctor_id = ?, title = ?, diagnosis = ?, description = ?, scope = ?,
            procedure_id = ?, procedure_name = ?, planned_price_minor = ?,
            status = COALESCE(?, status),
            completed_at = CASE
              WHEN ? = 'completed' THEN COALESCE(completed_at, ?)
              WHEN ? IS NOT NULL THEN NULL
              ELSE completed_at
            END,
            started_at = ?, updated_at = ?
          WHERE id = ?
        `).run(
          doctorId,
          derivedTitle,
          cleanText(input.diagnosis),
          cleanText(input.description),
          input.scope,
          input.scope === "all" ? input.procedureId || null : null,
          input.scope === "all" ? cleanText(input.procedureName) : "",
          input.scope === "all" ? Math.max(0, Math.round(input.plannedPriceMinor || 0)) : 0,
          status || null,
          status || null,
          timestamp,
          status || null,
          input.startedAt,
          timestamp,
          id
        );
      } else {
        db.prepare(`
          INSERT INTO treatments (
            id, patient_id, doctor_id, title, diagnosis, description, scope,
            procedure_id, procedure_name, planned_price_minor,
            status, started_at, completed_at, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          input.patientId,
          doctorId,
          derivedTitle,
          cleanText(input.diagnosis),
          cleanText(input.description),
          input.scope,
          input.scope === "all" ? input.procedureId || null : null,
          input.scope === "all" ? cleanText(input.procedureName) : "",
          input.scope === "all" ? Math.max(0, Math.round(input.plannedPriceMinor || 0)) : 0,
          status || "in_progress",
          input.startedAt,
          status === "completed" ? timestamp : null,
          actor.id,
          timestamp,
          timestamp
        );
      }
      const currentTeeth = db.prepare(`
        SELECT id, tooth_code, procedure_id, odontogram_effect
        FROM treatment_teeth
        WHERE treatment_id = ?
      `).all(id);
      const currentByCode = new Map(currentTeeth.map((tooth) => [tooth.tooth_code, tooth]));
      for (const tooth of input.teeth) {
        const current = currentByCode.get(tooth.toothCode);
        if (current) {
          db.prepare(`
            UPDATE treatment_teeth SET
              procedure_id = ?, procedure_name = ?, odontogram_effect = ?, planned_price_minor = ?,
              notes = ?, updated_at = ?
            WHERE id = ?
          `).run(
            tooth.procedureId || null,
            cleanText(tooth.procedureName),
            current.procedure_id === (tooth.procedureId || null) ? current.odontogram_effect || "none" : odontogramEffectFor(tooth.procedureId),
            Math.max(0, Math.round(tooth.plannedPriceMinor)),
            cleanText(tooth.notes),
            timestamp,
            current.id
          );
          currentByCode.delete(tooth.toothCode);
        } else {
          db.prepare(`
            INSERT INTO treatment_teeth (
              id, treatment_id, tooth_code, procedure_id, procedure_name, odontogram_effect,
              planned_price_minor, status, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            (0, import_node_crypto3.randomUUID)(),
            id,
            tooth.toothCode,
            tooth.procedureId || null,
            cleanText(tooth.procedureName),
            odontogramEffectFor(tooth.procedureId),
            Math.max(0, Math.round(tooth.plannedPriceMinor)),
            status === "completed" ? "completed" : status === "in_progress" ? "in_progress" : "planned",
            cleanText(tooth.notes),
            timestamp,
            timestamp
          );
        }
      }
      for (const removed of currentByCode.values()) {
        const used = db.prepare(`
          SELECT 1 AS used FROM visit_teeth WHERE treatment_tooth_id = ?
          UNION ALL
          SELECT 1 AS used FROM charges WHERE treatment_tooth_id = ?
          LIMIT 1
        `).get(removed.id, removed.id);
        if (used && input.scope === "selected") {
          throw new Error(`La dent ${removed.tooth_code} poss\xE8de d\xE9j\xE0 un historique et ne peut pas \xEAtre retir\xE9e.`);
        }
        if (!used) db.prepare("DELETE FROM treatment_teeth WHERE id = ?").run(removed.id);
      }
      if (status === "completed") {
        db.prepare(`
          UPDATE treatment_teeth SET status = 'completed', updated_at = ?
          WHERE treatment_id = ?
        `).run(timestamp, id);
      }
      if (!existing) {
        if (input.scope === "all") {
          const amount = Math.max(0, Math.round(input.plannedPriceMinor || 0));
          if (amount > 0) {
            db.prepare(`
              INSERT INTO charges (
                id, patient_id, visit_id, treatment_id, treatment_tooth_id,
                tooth_code, description, amount_minor, created_by, created_at
              ) VALUES (?, ?, NULL, ?, NULL, NULL, ?, ?, ?, ?)
            `).run(
              (0, import_node_crypto3.randomUUID)(),
              input.patientId,
              id,
              cleanText(input.procedureName) || derivedTitle,
              amount,
              actor.id,
              timestamp
            );
          }
        } else {
          const tooth = db.prepare(`
            SELECT id, tooth_code, procedure_name, planned_price_minor
            FROM treatment_teeth WHERE treatment_id = ? LIMIT 1
          `).get(id);
          if (tooth && Number(tooth.planned_price_minor) > 0) {
            db.prepare(`
              INSERT INTO charges (
                id, patient_id, visit_id, treatment_id, treatment_tooth_id,
                tooth_code, description, amount_minor, created_by, created_at
              ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              (0, import_node_crypto3.randomUUID)(),
              input.patientId,
              id,
              tooth.id,
              tooth.tooth_code,
              `${tooth.procedure_name} \xB7 Dent ${tooth.tooth_code}`,
              Number(tooth.planned_price_minor),
              actor.id,
              timestamp
            );
          }
        }
      } else if (!hasClinicalOrPaymentHistory) {
        const tooth = input.scope === "selected" ? db.prepare(`
              SELECT id, tooth_code, procedure_name, planned_price_minor
              FROM treatment_teeth WHERE treatment_id = ? LIMIT 1
            `).get(id) : null;
        const desiredAmount = input.scope === "all" ? Math.max(0, Math.round(input.plannedPriceMinor || 0)) : Number(tooth?.planned_price_minor || 0);
        const desiredDescription = input.scope === "all" ? cleanText(input.procedureName) || derivedTitle : `${tooth?.procedure_name || derivedTitle} \xB7 Dent ${tooth?.tooth_code || ""}`;
        const activeCharges = db.prepare(`
          SELECT id FROM charges
          WHERE treatment_id = ? AND voided_at IS NULL
          ORDER BY created_at, id
        `).all(id);
        if (desiredAmount <= 0) {
          db.prepare(`
            UPDATE charges SET
              voided_at = ?, voided_by = ?, void_reason = 'Facture remplac\xE9e lors de la modification du traitement'
            WHERE treatment_id = ? AND voided_at IS NULL
          `).run(timestamp, actor.id, id);
        } else if (activeCharges.length === 1) {
          db.prepare(`
            UPDATE charges SET
              treatment_tooth_id = ?, tooth_code = ?, description = ?, amount_minor = ?
            WHERE id = ?
          `).run(
            tooth?.id || null,
            tooth?.tooth_code || null,
            desiredDescription,
            desiredAmount,
            activeCharges[0].id
          );
        } else {
          db.prepare(`
            UPDATE charges SET
              voided_at = ?, voided_by = ?, void_reason = 'Facture remplac\xE9e lors de la modification du traitement'
            WHERE treatment_id = ? AND voided_at IS NULL
          `).run(timestamp, actor.id, id);
          db.prepare(`
            INSERT INTO charges (
              id, patient_id, visit_id, treatment_id, treatment_tooth_id,
              tooth_code, description, amount_minor, created_by, created_at
            ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            (0, import_node_crypto3.randomUUID)(),
            input.patientId,
            id,
            tooth?.id || null,
            tooth?.tooth_code || null,
            desiredDescription,
            desiredAmount,
            actor.id,
            timestamp
          );
        }
      }
      if (input.nextAppointment) {
        nextAppointmentId = this.saveAppointment({
          doctorId,
          patientId: input.patientId,
          startAt: input.nextAppointment.startAt,
          durationMinutes: input.nextAppointment.durationMinutes,
          reason: input.nextAppointment.reason,
          notes: input.nextAppointment.notes || `Planifi\xE9 depuis le traitement : ${derivedTitle}`
        }, actor);
      }
      this.audit(actor.id, existing ? "treatment.update" : "treatment.create", "treatment", id, {
        patientId: input.patientId,
        doctorId,
        scope: input.scope,
        procedureName: input.scope === "all" ? cleanText(input.procedureName) : null,
        teethCount: input.teeth.length,
        status: status || null,
        nextAppointmentId
      });
    })();
    return id;
  }
  deleteTreatment(id, actor) {
    const db = this.requireDb();
    const treatment = db.prepare(`
      SELECT id, patient_id, doctor_id, title
      FROM treatments
      WHERE id = ? AND deleted_at IS NULL
    `).get(id);
    if (!treatment) throw new Error("Traitement introuvable.");
    if (actor.role === "doctor" && treatment.doctor_id !== actor.id) {
      throw new Error("Vous ne pouvez supprimer que vos propres traitements.");
    }
    const timestamp = nowIso();
    db.transaction(() => {
      db.prepare(`
        UPDATE treatments SET
          deleted_at = ?, deleted_by = ?, status = 'cancelled', updated_at = ?
        WHERE id = ? AND deleted_at IS NULL
      `).run(timestamp, actor.id, timestamp, id);
      this.audit(actor.id, "treatment.delete", "treatment", id, {
        patientId: treatment.patient_id,
        doctorId: treatment.doctor_id,
        title: treatment.title,
        clinicalAndFinancialHistoryPreserved: true
      });
    })();
  }
  addTreatmentProgress(input, actor) {
    const db = this.requireDb();
    const treatment = db.prepare(`
      SELECT * FROM treatments WHERE id = ? AND deleted_at IS NULL
    `).get(input.treatmentId);
    if (!treatment) throw new Error("Traitement introuvable.");
    if (actor.role === "doctor" && treatment.doctor_id !== actor.id) {
      throw new Error("Vous ne pouvez avancer que vos propres traitements.");
    }
    if (["completed", "cancelled"].includes(treatment.status)) {
      throw new Error("Ce traitement est cl\xF4tur\xE9. Modifiez son statut avant d\u2019ajouter un avancement.");
    }
    if (input.appointmentId) {
      const appointment = db.prepare(`
        SELECT patient_id, doctor_id FROM appointments WHERE id = ?
      `).get(input.appointmentId);
      if (!appointment || appointment.patient_id !== treatment.patient_id || appointment.doctor_id !== treatment.doctor_id) {
        throw new Error("Le rendez-vous s\xE9lectionn\xE9 ne correspond pas au patient et au docteur du traitement.");
      }
    }
    const progressId = (0, import_node_crypto3.randomUUID)();
    const timestamp = nowIso();
    let nextAppointmentId = null;
    db.transaction(() => {
      if (input.nextAppointment) {
        nextAppointmentId = this.saveAppointment({
          doctorId: treatment.doctor_id,
          patientId: treatment.patient_id,
          startAt: input.nextAppointment.startAt,
          durationMinutes: input.nextAppointment.durationMinutes,
          reason: input.nextAppointment.reason,
          notes: input.nextAppointment.notes || `Suivi du traitement : ${treatment.title}`
        }, actor);
      }
      db.prepare(`
        INSERT INTO visits (
          id, doctor_id, patient_id, appointment_id, visit_date,
          symptoms, diagnosis, clinical_notes, follow_up_date,
          follow_up_appointment_id, treatment_id, treatment_status_after,
          status, created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?)
      `).run(
        progressId,
        treatment.doctor_id,
        treatment.patient_id,
        input.appointmentId || null,
        input.progressDate,
        treatment.diagnosis,
        cleanText(input.generalNotes),
        input.nextAppointment?.startAt.slice(0, 10) || null,
        nextAppointmentId,
        treatment.id,
        input.statusAfter,
        actor.id,
        actor.id,
        timestamp,
        timestamp
      );
      const treatmentTeeth = db.prepare(`
        SELECT * FROM treatment_teeth WHERE treatment_id = ?
      `).all(treatment.id);
      const teethById = new Map(treatmentTeeth.map((tooth) => [tooth.id, tooth]));
      const teethByCode = new Map(treatmentTeeth.map((tooth) => [tooth.tooth_code, tooth]));
      const updates = new Map(input.teeth.map((tooth) => [tooth.toothCode, tooth]));
      for (const update of input.teeth) {
        const tooth = update.treatmentToothId ? teethById.get(update.treatmentToothId) : teethByCode.get(update.toothCode);
        if (!tooth || tooth.treatment_id !== treatment.id) {
          throw new Error(`La dent ${update.toothCode} ne fait pas partie de ce traitement.`);
        }
        db.prepare(`
          UPDATE treatment_teeth SET status = ?, updated_at = ? WHERE id = ?
        `).run(update.statusAfter, timestamp, tooth.id);
        db.prepare(`
          INSERT INTO visit_teeth (
            id, visit_id, tooth_code, treatment_tooth_id,
            condition, treatment, status_after, notes
          ) VALUES (?, ?, ?, ?, '', ?, ?, ?)
        `).run(
          (0, import_node_crypto3.randomUUID)(),
          progressId,
          tooth.tooth_code,
          tooth.id,
          tooth.procedure_name,
          update.statusAfter,
          cleanText(update.notes)
        );
      }
      const allTeethCompleted = treatment.scope === "selected" && treatmentTeeth.length > 0 && treatmentTeeth.every((tooth) => {
        const update = updates.get(tooth.tooth_code);
        return update ? update.statusAfter === "completed" : tooth.status === "completed";
      });
      const effectiveStatus = input.statusAfter === "completed" || allTeethCompleted ? "completed" : input.statusAfter;
      db.prepare(`
        UPDATE visits SET treatment_status_after = ?, updated_at = ? WHERE id = ?
      `).run(effectiveStatus, timestamp, progressId);
      if (effectiveStatus === "completed") {
        db.prepare(`
          UPDATE treatment_teeth SET status = 'completed', updated_at = ?
          WHERE treatment_id = ?
        `).run(timestamp, treatment.id);
      }
      if (treatment.scope === "all") {
        const existingCharges = db.prepare(`
          SELECT COALESCE(SUM(amount_minor), 0) AS total FROM charges
          WHERE treatment_id = ? AND voided_at IS NULL
        `).get(treatment.id);
        const amountToCharge = Math.max(
          0,
          Number(treatment.planned_price_minor) - Number(existingCharges.total || 0)
        );
        if (effectiveStatus === "completed" && amountToCharge > 0) {
          db.prepare(`
            INSERT INTO charges (
              id, patient_id, visit_id, treatment_id, treatment_tooth_id,
              tooth_code, description, amount_minor, created_by, created_at
            ) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)
          `).run(
            (0, import_node_crypto3.randomUUID)(),
            treatment.patient_id,
            progressId,
            treatment.id,
            treatment.procedure_name || treatment.title,
            amountToCharge,
            actor.id,
            timestamp
          );
        }
      } else {
        const teethToCharge = effectiveStatus === "completed" ? treatmentTeeth : treatmentTeeth.filter((tooth) => updates.get(tooth.tooth_code)?.statusAfter === "completed");
        for (const tooth of teethToCharge) {
          if (Number(tooth.planned_price_minor) <= 0) continue;
          const charged = db.prepare(`
            SELECT id FROM charges
            WHERE treatment_tooth_id = ? AND voided_at IS NULL LIMIT 1
          `).get(tooth.id);
          if (!charged) {
            db.prepare(`
              INSERT INTO charges (
                id, patient_id, visit_id, treatment_id, treatment_tooth_id,
                tooth_code, description, amount_minor, created_by, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              (0, import_node_crypto3.randomUUID)(),
              treatment.patient_id,
              progressId,
              treatment.id,
              tooth.id,
              tooth.tooth_code,
              `${tooth.procedure_name} \xB7 Dent ${tooth.tooth_code}`,
              tooth.planned_price_minor,
              actor.id,
              timestamp
            );
          }
        }
      }
      db.prepare(`
        UPDATE treatments SET
          status = ?, completed_at = ?, updated_at = ?
        WHERE id = ?
      `).run(
        effectiveStatus,
        effectiveStatus === "completed" ? timestamp : null,
        timestamp,
        treatment.id
      );
      if (input.appointmentId) {
        const appointment = db.prepare("SELECT status FROM appointments WHERE id = ?").get(input.appointmentId);
        if (appointment && appointment.status !== "completed") {
          db.prepare(`
            UPDATE appointments SET status = 'completed', updated_by = ?, updated_at = ?
            WHERE id = ?
          `).run(actor.id, timestamp, input.appointmentId);
          db.prepare(`
            INSERT INTO appointment_status_history (
              id, appointment_id, from_status, to_status, reason, changed_by, changed_at
            ) VALUES (?, ?, ?, 'completed', 'Avancement du traitement enregistr\xE9', ?, ?)
          `).run((0, import_node_crypto3.randomUUID)(), input.appointmentId, appointment.status, actor.id, timestamp);
          this.audit(actor.id, "appointment.status", "appointment", input.appointmentId, {
            from: appointment.status,
            to: "completed",
            reason: "Avancement du traitement enregistr\xE9"
          });
        }
      }
      this.audit(actor.id, "treatment.progress", "treatment", treatment.id, {
        progressId,
        doctorId: treatment.doctor_id,
        statusAfter: effectiveStatus,
        teethCount: input.teeth.length,
        nextAppointmentId
      });
      if (effectiveStatus === "completed") {
        this.audit(actor.id, "treatment.complete", "treatment", treatment.id, { progressId });
      }
    })();
    return progressId;
  }
  saveVisit(input, actor) {
    const db = this.requireDb();
    const id = input.id || (0, import_node_crypto3.randomUUID)();
    const timestamp = nowIso();
    db.transaction(() => {
      const exists = input.id ? db.prepare("SELECT id, doctor_id, follow_up_appointment_id FROM visits WHERE id = ?").get(input.id) : null;
      if (exists && actor.role === "doctor" && exists.doctor_id !== actor.id) {
        throw new Error("Vous ne pouvez modifier que vos propres visites.");
      }
      const doctorId = exists?.doctor_id || actor.id;
      let followUpAppointmentId = exists?.follow_up_appointment_id || null;
      if (input.followUpAppointment) {
        followUpAppointmentId = this.saveAppointment({
          id: followUpAppointmentId || void 0,
          doctorId,
          patientId: input.patientId,
          startAt: input.followUpAppointment.startAt,
          durationMinutes: input.followUpAppointment.durationMinutes,
          reason: input.followUpAppointment.reason,
          notes: input.followUpAppointment.notes || ""
        }, actor);
      }
      if (exists) {
        db.prepare(`
          UPDATE visits SET
            doctor_id = ?, appointment_id = ?, visit_date = ?, symptoms = ?, diagnosis = ?,
            clinical_notes = ?, follow_up_date = ?, follow_up_appointment_id = ?, status = ?,
            updated_by = ?, updated_at = ?
          WHERE id = ?
        `).run(
          doctorId,
          input.appointmentId || null,
          input.visitDate,
          cleanText(input.symptoms),
          cleanText(input.diagnosis),
          cleanText(input.clinicalNotes),
          nullableText(input.followUpDate),
          followUpAppointmentId,
          input.status,
          actor.id,
          timestamp,
          id
        );
        db.prepare("DELETE FROM visit_teeth WHERE visit_id = ?").run(id);
        db.prepare("DELETE FROM visit_procedures WHERE visit_id = ?").run(id);
        db.prepare(`
          UPDATE charges SET
            voided_at = ?, voided_by = ?, void_reason = 'Recalcul de la visite'
          WHERE visit_id = ? AND voided_at IS NULL
        `).run(timestamp, actor.id, id);
      } else {
        db.prepare(`
          INSERT INTO visits (
            id, doctor_id, patient_id, appointment_id, visit_date, symptoms, diagnosis,
            clinical_notes, follow_up_date, follow_up_appointment_id,
            status, created_by, updated_by,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          doctorId,
          input.patientId,
          input.appointmentId || null,
          input.visitDate,
          cleanText(input.symptoms),
          cleanText(input.diagnosis),
          cleanText(input.clinicalNotes),
          nullableText(input.followUpDate),
          followUpAppointmentId,
          input.status,
          actor.id,
          actor.id,
          timestamp,
          timestamp
        );
      }
      const toothInsert = db.prepare(`
        INSERT INTO visit_teeth (
          id, visit_id, tooth_code, condition, treatment, notes
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const tooth of input.teeth) {
        toothInsert.run(
          (0, import_node_crypto3.randomUUID)(),
          id,
          cleanText(tooth.toothCode),
          cleanText(tooth.condition),
          cleanText(tooth.treatment),
          cleanText(tooth.notes)
        );
      }
      const procedureInsert = db.prepare(`
        INSERT INTO visit_procedures (
          id, visit_id, procedure_id, description, quantity, unit_price_minor
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      const chargeInsert = db.prepare(`
        INSERT INTO charges (
          id, patient_id, visit_id, description, amount_minor,
          created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const procedure of input.procedures) {
        const procedureId = (0, import_node_crypto3.randomUUID)();
        const quantity = Math.max(1, Number(procedure.quantity) || 1);
        const unitPrice = Math.max(0, Math.round(procedure.unitPriceMinor));
        procedureInsert.run(
          procedureId,
          id,
          procedure.procedureId || null,
          cleanText(procedure.description),
          quantity,
          unitPrice
        );
        if (input.status === "completed" && unitPrice > 0) {
          chargeInsert.run(
            (0, import_node_crypto3.randomUUID)(),
            input.patientId,
            id,
            `${cleanText(procedure.description)} \xD7 ${quantity}`,
            unitPrice * quantity,
            actor.id,
            timestamp
          );
        }
      }
      if (input.status === "completed" && input.appointmentId) {
        const current = db.prepare("SELECT status FROM appointments WHERE id = ?").get(input.appointmentId);
        if (current && current.status !== "completed") {
          db.prepare(`
            UPDATE appointments
            SET status = 'completed', updated_by = ?, updated_at = ?
            WHERE id = ?
          `).run(actor.id, timestamp, input.appointmentId);
          db.prepare(`
            INSERT INTO appointment_status_history (
              id, appointment_id, from_status, to_status, reason, changed_by, changed_at
            ) VALUES (?, ?, ?, 'completed', 'Visite enregistr\xE9e', ?, ?)
          `).run((0, import_node_crypto3.randomUUID)(), input.appointmentId, current.status, actor.id, timestamp);
        }
      }
      this.audit(actor.id, exists ? "visit.update" : "visit.create", "visit", id, {
        patientId: input.patientId,
        doctorId,
        status: input.status,
        teethCount: input.teeth.length,
        proceduresCount: input.procedures.length,
        followUpAppointmentId
      });
    })();
    return id;
  }
  recordPayment(patientId, requestedDoctorId, amountMinor, paidAt, note, allocations, actor) {
    const db = this.requireDb();
    const doctorId = this.resolveDoctor(actor, requestedDoctorId);
    const amount = Math.round(amountMinor);
    if (allocations.some((allocation) => Boolean(allocation.toothCode))) {
      throw new Error("Les paiements doivent \xEAtre affect\xE9s au traitement, pas \xE0 une dent.");
    }
    if (amount <= 0) throw new Error("Le montant doit \xEAtre sup\xE9rieur \xE0 z\xE9ro.");
    const doctorFinancials = db.prepare(`
      SELECT
        COALESCE((
          SELECT SUM(c.amount_minor)
          FROM charges c
          LEFT JOIN treatments t ON t.id = c.treatment_id
          LEFT JOIN visits v ON v.id = c.visit_id
          WHERE c.patient_id = ? AND c.voided_at IS NULL
            AND COALESCE(t.doctor_id, v.doctor_id) = ?
        ), 0) AS charged,
        COALESCE((
          SELECT SUM(p.amount_minor)
          FROM payments p
          WHERE p.patient_id = ? AND p.doctor_id = ? AND p.voided_at IS NULL
        ), 0) AS paid
    `).get(patientId, doctorId, patientId, doctorId);
    const doctorBalance = Math.max(
      0,
      Number(doctorFinancials.charged) - Number(doctorFinancials.paid)
    );
    if (amount > doctorBalance) {
      throw new Error("Le paiement ne peut pas d\xE9passer le montant factur\xE9 restant pour ce docteur.");
    }
    if (allocations.length) {
      const allocationTotal = allocations.reduce(
        (sum, allocation) => sum + Math.round(allocation.amountMinor),
        0
      );
      if (allocationTotal !== amount) {
        throw new Error("Le total r\xE9parti doit correspondre au montant re\xE7u.");
      }
      const uniqueTargets = new Set(
        allocations.map((allocation) => `${allocation.treatmentId}:${allocation.toothCode || "treatment"}`)
      );
      if (uniqueTargets.size !== allocations.length) {
        throw new Error("Une m\xEAme cible ne peut recevoir qu\u2019une seule allocation par paiement.");
      }
      const allocatedByTreatment = /* @__PURE__ */ new Map();
      for (const allocation of allocations) {
        allocatedByTreatment.set(
          allocation.treatmentId,
          (allocatedByTreatment.get(allocation.treatmentId) || 0) + Math.round(allocation.amountMinor)
        );
        const target = allocation.toothCode ? db.prepare(`
              SELECT
                tt.id,
                COALESCE((
                  SELECT SUM(c.amount_minor) FROM charges c
                  WHERE c.treatment_tooth_id = tt.id AND c.voided_at IS NULL
                ), 0) AS charged,
                COALESCE((
                  SELECT SUM(pa.amount_minor)
                  FROM payment_allocations pa
                  JOIN payments p ON p.id = pa.payment_id
                  WHERE pa.treatment_id = tt.treatment_id
                    AND pa.tooth_code = tt.tooth_code
                    AND p.voided_at IS NULL
                ), 0) AS paid
              FROM treatment_teeth tt
              JOIN treatments t ON t.id = tt.treatment_id
              WHERE tt.treatment_id = ? AND tt.tooth_code = ?
                AND t.patient_id = ? AND t.doctor_id = ? AND t.deleted_at IS NULL
            `).get(allocation.treatmentId, allocation.toothCode, patientId, doctorId) : db.prepare(`
              SELECT id FROM treatments
              WHERE id = ? AND patient_id = ? AND doctor_id = ? AND deleted_at IS NULL
            `).get(allocation.treatmentId, patientId, doctorId);
        if (!target) {
          throw new Error(allocation.toothCode ? `La dent ${allocation.toothCode} ne correspond pas au traitement s\xE9lectionn\xE9.` : "Le traitement s\xE9lectionn\xE9 ne correspond pas au patient et au docteur.");
        }
        if (allocation.toothCode && Math.round(allocation.amountMinor) > Number(target.charged) - Number(target.paid)) {
          throw new Error(`Le paiement de la dent ${allocation.toothCode} d\xE9passe son reste factur\xE9.`);
        }
      }
      for (const [treatmentId, allocatedAmount] of allocatedByTreatment) {
        const financials = db.prepare(`
          SELECT
            COALESCE((
              SELECT SUM(c.amount_minor) FROM charges c
              WHERE c.treatment_id = t.id AND c.voided_at IS NULL
            ), 0) AS charged,
            COALESCE((
              SELECT SUM(pa.amount_minor)
              FROM payment_allocations pa
              JOIN payments p ON p.id = pa.payment_id
              WHERE pa.treatment_id = t.id AND p.voided_at IS NULL
            ), 0) AS paid
          FROM treatments t
          WHERE t.id = ? AND t.patient_id = ? AND t.doctor_id = ? AND t.deleted_at IS NULL
        `).get(treatmentId, patientId, doctorId);
        if (!financials || allocatedAmount > Number(financials.charged) - Number(financials.paid)) {
          throw new Error("Le paiement d\xE9passe le reste factur\xE9 du traitement s\xE9lectionn\xE9.");
        }
      }
    }
    const year = new Date(paidAt).getFullYear() || (/* @__PURE__ */ new Date()).getFullYear();
    const count = db.prepare(`
      SELECT count(*) AS count FROM payments
      WHERE receipt_number LIKE ?
    `).get(`REC-${year}-%`);
    const receiptNumber = `REC-${year}-${String(Number(count.count) + 1).padStart(5, "0")}`;
    const id = (0, import_node_crypto3.randomUUID)();
    db.transaction(() => {
      db.prepare(`
        INSERT INTO payments (
          id, doctor_id, patient_id, amount_minor, paid_at, note, receipt_number,
          created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        doctorId,
        patientId,
        amount,
        paidAt,
        cleanText(note),
        receiptNumber,
        actor.id,
        nowIso()
      );
      const insertAllocation = db.prepare(`
        INSERT INTO payment_allocations (
          id, payment_id, treatment_id, tooth_code, amount_minor
        ) VALUES (?, ?, ?, ?, ?)
      `);
      for (const allocation of allocations) {
        insertAllocation.run(
          (0, import_node_crypto3.randomUUID)(),
          id,
          allocation.treatmentId,
          allocation.toothCode || null,
          Math.round(allocation.amountMinor)
        );
      }
      this.audit(actor.id, "payment.create", "payment", id, {
        patientId,
        doctorId,
        amountMinor: amount,
        receiptNumber,
        allocatedTargets: allocations.map((allocation) => allocation.toothCode || "treatment")
      });
    })();
    return { id, receiptNumber };
  }
  getPaymentHistory(actor, requestedDoctorId) {
    if (!["chief_doctor", "doctor"].includes(actor.role)) {
      throw new Error("Acc\xE8s r\xE9serv\xE9 aux docteurs.");
    }
    const db = this.requireDb();
    const doctorId = actor.role === "doctor" ? actor.id : requestedDoctorId || null;
    if (doctorId) {
      const doctor = db.prepare(`
        SELECT id FROM users
        WHERE id = ? AND role IN ('chief_doctor', 'doctor')
      `).get(doctorId);
      if (!doctor) throw new Error("Docteur introuvable.");
    }
    const estimated = db.prepare(`
      SELECT COALESCE(SUM(
        CASE
          WHEN t.scope = 'all' THEN t.planned_price_minor
          ELSE COALESCE((
            SELECT SUM(tt.planned_price_minor)
            FROM treatment_teeth tt
            WHERE tt.treatment_id = t.id
          ), 0)
        END
      ), 0) AS total
      FROM treatments t
      WHERE t.status <> 'cancelled' AND t.deleted_at IS NULL
        AND (? IS NULL OR t.doctor_id = ?)
    `).get(doctorId, doctorId);
    const charged = db.prepare(`
      SELECT COALESCE(SUM(c.amount_minor), 0) AS total
      FROM charges c
      LEFT JOIN treatments t ON t.id = c.treatment_id
      LEFT JOIN visits v ON v.id = c.visit_id
      WHERE c.voided_at IS NULL
        AND (? IS NULL OR COALESCE(t.doctor_id, v.doctor_id) = ?)
    `).get(doctorId, doctorId);
    const paid = db.prepare(`
      SELECT COALESCE(SUM(p.amount_minor), 0) AS total
      FROM payments p
      WHERE p.voided_at IS NULL AND (? IS NULL OR p.doctor_id = ?)
    `).get(doctorId, doctorId);
    const rows = db.prepare(`
      SELECT
        p.*,
        patient.first_name || ' ' || patient.last_name AS patient_name,
        patient.patient_number,
        creator.display_name AS created_by_name,
        doctor.display_name AS doctor_name
      FROM payments p
      JOIN patients patient ON patient.id = p.patient_id
      LEFT JOIN users creator ON creator.id = p.created_by
      JOIN users doctor ON doctor.id = p.doctor_id
      WHERE (? IS NULL OR p.doctor_id = ?)
      ORDER BY p.paid_at DESC, p.created_at DESC
    `).all(doctorId, doctorId);
    const allocationStatement = db.prepare(`
      SELECT
        pa.*,
        t.title AS treatment_title,
        COALESCE(pa.tooth_code, (
          SELECT tt.tooth_code
          FROM treatment_teeth tt
          WHERE tt.treatment_id = t.id
          ORDER BY tt.id LIMIT 1
        )) AS display_tooth_code,
        CASE WHEN t.id IS NULL THEN NULL ELSE MAX(0,
          COALESCE((
            SELECT SUM(c.amount_minor)
            FROM charges c
            WHERE c.treatment_id = t.id AND c.voided_at IS NULL
          ), 0) - COALESCE((
            SELECT SUM(other.amount_minor)
            FROM payment_allocations other
            JOIN payments paid ON paid.id = other.payment_id
            WHERE other.treatment_id = t.id AND paid.voided_at IS NULL
          ), 0)
        ) END AS treatment_balance_minor
      FROM payment_allocations pa
      LEFT JOIN treatments t ON t.id = pa.treatment_id
      WHERE pa.payment_id = ?
      ORDER BY pa.id
    `);
    const paidTotalMinor = Number(paid.total || 0);
    const chargedTotalMinor = Number(charged.total || 0);
    return {
      estimatedTotalMinor: Number(estimated.total || 0),
      paidTotalMinor,
      remainingTotalMinor: Math.max(0, chargedTotalMinor - paidTotalMinor),
      payments: rows.map((row) => ({
        id: row.id,
        patientId: row.patient_id,
        patientName: row.patient_name,
        patientNumber: row.patient_number,
        doctorId: row.doctor_id,
        doctorName: row.doctor_name,
        amountMinor: Number(row.amount_minor),
        paidAt: row.paid_at,
        note: row.note,
        receiptNumber: row.receipt_number,
        voidedAt: row.voided_at,
        voidReason: row.void_reason,
        createdByName: row.created_by_name || "\u2014",
        allocations: allocationStatement.all(row.id).map((allocation) => ({
          id: allocation.id,
          treatmentId: allocation.treatment_id || null,
          treatmentTitle: allocation.treatment_title || null,
          toothCode: allocation.display_tooth_code || null,
          amountMinor: Number(allocation.amount_minor),
          treatmentBalanceMinor: allocation.treatment_balance_minor === null ? null : Number(allocation.treatment_balance_minor)
        }))
      }))
    };
  }
  listProcedures(includeArchived = false) {
    const rows = this.requireDb().prepare(`
      SELECT * FROM procedures
      ${includeArchived ? "" : "WHERE archived_at IS NULL"}
      ORDER BY name COLLATE NOCASE
    `).all();
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      defaultPriceMinor: row.default_price_minor,
      odontogramEffect: row.odontogram_effect || "none",
      archivedAt: row.archived_at
    }));
  }
  saveProcedure(input, actorId) {
    const db = this.requireDb();
    const id = input.id || (0, import_node_crypto3.randomUUID)();
    const normalizedName = cleanText(input.name);
    const duplicate = db.prepare(`
      SELECT id FROM procedures
      WHERE name = ? COLLATE NOCASE AND id <> ?
    `).get(normalizedName, id);
    if (duplicate) throw new Error("Un acte portant ce nom existe d\xE9j\xE0.");
    if (input.id) {
      db.prepare(`
        UPDATE procedures SET
          name = ?, default_price_minor = ?, odontogram_effect = ?, updated_at = ?
        WHERE id = ?
      `).run(
        normalizedName,
        Math.max(0, Math.round(input.defaultPriceMinor)),
        input.odontogramEffect,
        nowIso(),
        id
      );
    } else {
      db.prepare(`
        INSERT INTO procedures (
          id, code, name, default_price_minor, odontogram_effect, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        `ACT-${id}`,
        normalizedName,
        Math.max(0, Math.round(input.defaultPriceMinor)),
        input.odontogramEffect,
        nowIso(),
        nowIso()
      );
    }
    this.audit(actorId, input.id ? "procedure.update" : "procedure.create", "procedure", id, {});
    return id;
  }
  archiveProcedure(id, restore, actorId) {
    const result = this.requireDb().prepare(`
      UPDATE procedures SET archived_at = ?, updated_at = ? WHERE id = ?
    `).run(restore ? null : nowIso(), nowIso(), id);
    if (!result.changes) throw new Error("Acte introuvable.");
    this.audit(actorId, restore ? "procedure.restore" : "procedure.archive", "procedure", id, {});
  }
  listUsers() {
    const rows = this.requireDb().prepare(`
      SELECT id, display_name, phone, role, is_active, last_login_at, created_at
      FROM users ORDER BY role DESC, display_name COLLATE NOCASE
    `).all();
    return rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      phone: row.phone || "",
      role: row.role,
      isActive: Boolean(row.is_active),
      lastLoginAt: row.last_login_at,
      createdAt: row.created_at
    }));
  }
  listDoctors() {
    const rows = this.requireDb().prepare(`
      SELECT id, display_name, role
      FROM users
      WHERE is_active = 1 AND role IN ('chief_doctor', 'doctor')
      ORDER BY CASE role WHEN 'chief_doctor' THEN 0 ELSE 1 END, display_name COLLATE NOCASE
    `).all();
    return rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      role: row.role
    }));
  }
  listPublicUsers() {
    const rows = this.requireDb().prepare(`
      SELECT id, display_name, role
      FROM users WHERE is_active = 1
      ORDER BY role DESC, display_name COLLATE NOCASE
    `).all();
    return rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      role: row.role
    }));
  }
  createUser(input, actorId) {
    const id = (0, import_node_crypto3.randomUUID)();
    const timestamp = nowIso();
    const displayName = cleanText(input.displayName);
    const existing = this.requireDb().prepare(`
      SELECT id FROM users WHERE display_name = ? COLLATE NOCASE
    `).get(displayName);
    if (existing) throw new Error("Un compte utilise d\xE9j\xE0 ce nom.");
    this.requireDb().prepare(`
      INSERT INTO users (
        id, username, display_name, phone, role, password_hash,
        is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      id,
      displayName,
      cleanText(input.phone),
      input.role,
      hashPassword(input.password),
      timestamp,
      timestamp
    );
    this.audit(actorId, "user.create", "user", id, {
      displayName,
      role: input.role
    });
    return id;
  }
  updateOwnProfile(id, input) {
    const displayName = cleanText(input.displayName);
    const phone = cleanText(input.phone);
    const existing = this.requireDb().prepare(`
      SELECT id FROM users
      WHERE display_name = ? COLLATE NOCASE AND id <> ?
    `).get(displayName, id);
    if (existing) throw new Error("Un compte utilise d\xE9j\xE0 ce nom.");
    const result = this.requireDb().prepare(`
      UPDATE users
      SET display_name = ?, phone = ?, updated_at = ?
      WHERE id = ? AND is_active = 1
    `).run(displayName, phone, nowIso(), id);
    if (!result.changes) throw new Error("Compte introuvable ou d\xE9sactiv\xE9.");
    const row = this.requireDb().prepare(`
      SELECT id, display_name, phone, role FROM users WHERE id = ?
    `).get(id);
    this.audit(id, "user.profile_update", "user", id, {
      fields: ["displayName", "phone"]
    });
    return {
      id: row.id,
      displayName: row.display_name,
      phone: row.phone || "",
      role: row.role
    };
  }
  toggleUser(id, isActive, actorId) {
    if (id === actorId && !isActive) throw new Error("Vous ne pouvez pas d\xE9sactiver votre compte.");
    const result = this.requireDb().prepare(`
      UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?
    `).run(isActive ? 1 : 0, nowIso(), id);
    if (!result.changes) throw new Error("Compte introuvable.");
    this.audit(actorId, isActive ? "user.enable" : "user.disable", "user", id, {});
  }
  changeUserPassword(id, newPassword, actorId) {
    const result = this.requireDb().prepare(`
      UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?
    `).run(hashPassword(newPassword), nowIso(), id);
    if (!result.changes) throw new Error("Compte introuvable.");
    this.audit(actorId, "user.password_change", "user", id, {});
  }
  dashboard(actor) {
    const db = this.requireDb();
    const today = localDateIso();
    const tomorrowDate = /* @__PURE__ */ new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const appointments = this.listAppointments(
      `${today}T00:00`,
      `${localDateIso(tomorrowDate)}T00:00`,
      actor
    );
    const backup = db.prepare(`
      SELECT status, created_at
      FROM backup_history
      ORDER BY created_at DESC LIMIT 1
    `).get();
    const settings = this.getSettings();
    const lastAppointmentEndTime = appointments.filter((appointment) => !["cancelled", "missed"].includes(appointment.status)).map((appointment) => new Date(
      new Date(appointment.startAt).getTime() + appointment.durationMinutes * 6e4
    )).sort((a, b) => b.getTime() - a.getTime())[0];
    return {
      todayLabel: today,
      appointments,
      counts: {
        today: appointments.length,
        waiting: appointments.filter((a) => a.status === "scheduled").length,
        confirmed: appointments.filter((a) => a.status === "confirmed").length,
        completed: appointments.filter((a) => a.status === "completed").length,
        missed: appointments.filter((a) => a.status === "missed").length,
        lastAppointmentEndTime: lastAppointmentEndTime ? `${String(lastAppointmentEndTime.getHours()).padStart(2, "0")}:${String(lastAppointmentEndTime.getMinutes()).padStart(2, "0")}` : null
      },
      backup: {
        configured: settings.backupConfigured,
        lastSuccessAt: backup?.status === "success" ? backup.created_at : null,
        lastStatus: backup?.status || null
      }
    };
  }
  audit(actorUserId, action, entityType, entityId, details) {
    const tracked = action.startsWith("appointment.") || action.startsWith("treatment.") || action.startsWith("payment.") || ["auth.login", "auth.logout", "auth.lock", "auth.login_failed"].includes(action);
    if (!tracked) return;
    this.requireDb().prepare(`
      INSERT INTO audit_events (
        actor_user_id, action, entity_type, entity_id, details_json, occurred_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      actorUserId,
      action,
      entityType,
      entityId,
      JSON.stringify(details),
      nowIso()
    );
  }
  listAudit(query = "", limit = 300) {
    const term = `%${query.trim()}%`;
    const rows = this.requireDb().prepare(`
      SELECT
        a.*,
        u.display_name AS actor_name,
        u.role AS actor_role
      FROM audit_events a
      LEFT JOIN users u ON u.id = a.actor_user_id
      WHERE (
        a.action LIKE 'appointment.%'
        OR a.action LIKE 'treatment.%'
        OR a.action LIKE 'payment.%'
        OR a.action IN ('auth.login', 'auth.logout', 'auth.lock', 'auth.login_failed')
      ) AND (
        ? = '%%'
        OR a.action LIKE ?
        OR a.entity_type LIKE ?
        OR u.display_name LIKE ?
      )
      ORDER BY a.id DESC
      LIMIT ?
    `).all(term, term, term, term, Math.max(1, Math.min(1e3, limit)));
    return rows.map((row) => ({
      id: row.id,
      actorName: row.actor_name || "Syst\xE8me",
      actorRole: row.actor_role || null,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      details: JSON.parse(row.details_json || "{}"),
      occurredAt: row.occurred_at
    }));
  }
  addBackupRecord(type, status, filePath, sizeBytes, verifiedAt, actorId, errorMessage) {
    const record = {
      id: (0, import_node_crypto3.randomUUID)(),
      type,
      status,
      filePath,
      sizeBytes,
      verifiedAt,
      createdAt: nowIso(),
      errorMessage
    };
    this.requireDb().prepare(`
      INSERT INTO backup_history (
        id, type, status, file_path, size_bytes, verified_at,
        created_by, created_at, error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.id,
      type,
      status,
      filePath,
      sizeBytes,
      verifiedAt,
      actorId,
      record.createdAt,
      errorMessage
    );
    return record;
  }
  listBackups() {
    const rows = this.requireDb().prepare(`
      SELECT * FROM backup_history ORDER BY created_at DESC LIMIT 100
    `).all();
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      status: row.status,
      filePath: row.file_path,
      sizeBytes: row.size_bytes,
      verifiedAt: row.verified_at,
      createdAt: row.created_at,
      errorMessage: row.error_message
    }));
  }
  clearMachineBoundBackupSecret() {
    this.requireDb().prepare(`
      UPDATE clinic_settings
      SET backup_secret_protected = NULL,
          backup_folder = NULL,
          cloud_backup_folder = NULL,
          updated_at = ?
      WHERE id = 1
    `).run(nowIso());
  }
  resetOperationalDataKeepingPrimaryChief() {
    const db = this.requireDb();
    const chief = db.prepare(`
      SELECT id, display_name
      FROM users
      WHERE role = 'chief_doctor'
      ORDER BY created_at ASC, id ASC
      LIMIT 1
    `).get();
    if (!chief) throw new Error("Aucun compte chef docteur \xE0 conserver.");
    const userCount = db.prepare("SELECT count(*) AS count FROM users").get();
    db.transaction(() => {
      db.exec(`
        DELETE FROM payment_allocations;
        DELETE FROM payments;
        DELETE FROM charges;
        DELETE FROM visit_procedures;
        DELETE FROM visit_teeth;
        DELETE FROM visits;
        DELETE FROM appointment_status_history;
        DELETE FROM treatment_teeth;
        DELETE FROM treatments;
        DELETE FROM appointments;
        DELETE FROM patients;
        DELETE FROM backup_history;
        DELETE FROM audit_events;
      `);
      db.prepare("DELETE FROM users WHERE id <> ?").run(chief.id);
      db.prepare(`
        UPDATE users
        SET is_active = 1, last_login_at = NULL, updated_at = ?
        WHERE id = ?
      `).run(nowIso(), chief.id);
    })();
    return {
      chiefId: chief.id,
      chiefName: chief.display_name,
      removedUsers: Math.max(0, Number(userCount.count) - 1)
    };
  }
  listPatientCareTeam(patientId, actor) {
    const doctorId = actor.role === "doctor" ? actor.id : null;
    const rows = this.requireDb().prepare(`
      SELECT
        d.id,
        d.display_name,
        d.role,
        COUNT(t.id) AS treatment_count,
        SUM(CASE
          WHEN t.status NOT IN ('completed', 'cancelled') THEN 1
          ELSE 0
        END) AS active_treatment_count,
        MAX(COALESCE(
          (SELECT MAX(v.visit_date) FROM visits v WHERE v.treatment_id = t.id),
          t.started_at,
          substr(t.created_at, 1, 10)
        )) AS last_treatment_at
      FROM treatments t
      JOIN users d ON d.id = t.doctor_id
      WHERE t.patient_id = ? AND t.deleted_at IS NULL
        AND (? IS NULL OR t.doctor_id = ?)
      GROUP BY d.id, d.display_name, d.role
      ORDER BY
        active_treatment_count DESC,
        treatment_count DESC,
        last_treatment_at DESC,
        d.display_name COLLATE NOCASE
    `).all(patientId, doctorId, doctorId);
    return rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      role: row.role,
      treatmentCount: Number(row.treatment_count),
      activeTreatmentCount: Number(row.active_treatment_count),
      lastTreatmentAt: row.last_treatment_at
    }));
  }
  listAppointmentsForPatient(patientId, actor) {
    const doctorId = actor.role === "doctor" ? actor.id : null;
    const rows = this.requireDb().prepare(`
      SELECT
        a.*,
        p.first_name || ' ' || p.last_name AS patient_name,
        p.patient_number,
        p.phone,
        p.is_incomplete AS patient_incomplete,
        d.display_name AS doctor_name
      FROM appointments a
      JOIN patients p ON p.id = a.patient_id
      JOIN users d ON d.id = a.doctor_id
      WHERE a.patient_id = ? AND (? IS NULL OR a.doctor_id = ?)
      ORDER BY a.start_at DESC LIMIT 100
    `).all(patientId, doctorId, doctorId);
    return rows.map(this.mapAppointment);
  }
  listTreatmentsForPatient(patientId, actor) {
    const db = this.requireDb();
    const doctorId = actor.role === "doctor" ? actor.id : null;
    const treatments = db.prepare(`
      SELECT
        t.*,
        d.display_name AS doctor_name,
        (
          SELECT MAX(v.visit_date) FROM visits v WHERE v.treatment_id = t.id
        ) AS last_progress_at
      FROM treatments t
      JOIN users d ON d.id = t.doctor_id
      WHERE t.patient_id = ? AND t.deleted_at IS NULL
        AND (? IS NULL OR t.doctor_id = ?)
      ORDER BY
        t.created_at DESC,
        t.rowid DESC
    `).all(patientId, doctorId, doctorId);
    const toothStatement = db.prepare(`
      SELECT
        tt.*,
        COALESCE((
          SELECT SUM(c.amount_minor) FROM charges c
          WHERE c.treatment_tooth_id = tt.id AND c.voided_at IS NULL
        ), 0) AS charged_minor,
        COALESCE((
          SELECT SUM(pa.amount_minor)
          FROM payment_allocations pa
          JOIN payments p ON p.id = pa.payment_id
          WHERE pa.treatment_id = tt.treatment_id
            AND pa.tooth_code = tt.tooth_code
            AND p.voided_at IS NULL
        ), 0) AS paid_minor
      FROM treatment_teeth tt
      WHERE tt.treatment_id = ?
      ORDER BY CAST(tt.tooth_code AS INTEGER)
    `);
    const progressStatement = db.prepare(`
      SELECT v.*, d.display_name AS doctor_name
      FROM visits v
      JOIN users d ON d.id = v.doctor_id
      WHERE v.treatment_id = ?
      ORDER BY v.visit_date DESC, v.created_at DESC
    `);
    const progressTeethStatement = db.prepare(`
      SELECT * FROM visit_teeth WHERE visit_id = ? ORDER BY tooth_code
    `);
    const generalChargeStatement = db.prepare(`
      SELECT COALESCE(SUM(amount_minor), 0) AS total
      FROM charges
      WHERE treatment_id = ? AND treatment_tooth_id IS NULL AND voided_at IS NULL
    `);
    const treatmentPaymentStatement = db.prepare(`
      SELECT COALESCE(SUM(pa.amount_minor), 0) AS total
      FROM payment_allocations pa
      JOIN payments p ON p.id = pa.payment_id
      WHERE pa.treatment_id = ? AND p.voided_at IS NULL
    `);
    return treatments.map((treatment) => {
      const toothRows = toothStatement.all(treatment.id);
      const teeth = toothRows.map((tooth) => ({
        id: tooth.id,
        toothCode: tooth.tooth_code,
        procedureId: tooth.procedure_id || null,
        procedureName: tooth.procedure_name,
        odontogramEffect: tooth.odontogram_effect || "none",
        plannedPriceMinor: Number(tooth.planned_price_minor),
        status: tooth.status,
        notes: tooth.notes,
        chargedMinor: Number(tooth.charged_minor),
        paidMinor: Number(tooth.paid_minor),
        balanceMinor: Math.max(0, Number(tooth.charged_minor) - Number(tooth.paid_minor))
      }));
      const progressRows = progressStatement.all(treatment.id);
      const progress = progressRows.map((entry) => ({
        id: entry.id,
        appointmentId: entry.appointment_id || null,
        progressDate: entry.visit_date,
        generalNotes: entry.clinical_notes,
        statusAfter: entry.treatment_status_after || treatment.status,
        doctorId: entry.doctor_id,
        doctorName: entry.doctor_name,
        teeth: progressTeethStatement.all(entry.id).map((tooth) => ({
          id: tooth.id,
          treatmentToothId: tooth.treatment_tooth_id || null,
          toothCode: tooth.tooth_code,
          notes: tooth.notes,
          statusAfter: tooth.status_after || "in_progress"
        })),
        createdAt: entry.created_at
      }));
      const estimatedTotal = treatment.scope === "all" ? Number(treatment.planned_price_minor || 0) : teeth.reduce((sum, tooth) => sum + tooth.plannedPriceMinor, 0);
      const toothCharges = teeth.reduce((sum, tooth) => sum + tooth.chargedMinor, 0);
      const generalCharges = generalChargeStatement.get(treatment.id);
      const treatmentPayments = treatmentPaymentStatement.get(treatment.id);
      const chargedMinor = toothCharges + Number(generalCharges.total || 0);
      const paidMinor = Number(treatmentPayments.total || 0);
      return {
        id: treatment.id,
        patientId: treatment.patient_id,
        doctorId: treatment.doctor_id,
        doctorName: treatment.doctor_name,
        title: treatment.title,
        diagnosis: treatment.diagnosis,
        description: treatment.description,
        scope: treatment.scope,
        procedureId: treatment.procedure_id || null,
        procedureName: treatment.procedure_name,
        plannedPriceMinor: Number(treatment.planned_price_minor || 0),
        status: treatment.status,
        startedAt: treatment.started_at,
        completedAt: treatment.completed_at || null,
        lastProgressAt: treatment.last_progress_at || null,
        estimatedTotalMinor: estimatedTotal,
        chargedMinor,
        paidMinor,
        balanceMinor: Math.max(0, chargedMinor - paidMinor),
        teeth,
        progress,
        createdAt: treatment.created_at,
        updatedAt: treatment.updated_at
      };
    });
  }
  listVisitsForPatient(patientId, actor) {
    const db = this.requireDb();
    const doctorId = actor.role === "doctor" ? actor.id : null;
    const rows = db.prepare(`
      SELECT v.*, d.display_name AS doctor_name
      FROM visits v
      JOIN users d ON d.id = v.doctor_id
      WHERE v.patient_id = ? AND (? IS NULL OR v.doctor_id = ?)
      ORDER BY v.visit_date DESC, v.created_at DESC
    `).all(patientId, doctorId, doctorId);
    const teethStatement = db.prepare(`
      SELECT * FROM visit_teeth WHERE visit_id = ? ORDER BY tooth_code
    `);
    const proceduresStatement = db.prepare(`
      SELECT * FROM visit_procedures WHERE visit_id = ? ORDER BY rowid
    `);
    return rows.map((row) => {
      const teeth = teethStatement.all(row.id);
      const procedures = proceduresStatement.all(row.id);
      return {
        id: row.id,
        doctorId: row.doctor_id,
        doctorName: row.doctor_name,
        patientId: row.patient_id,
        appointmentId: row.appointment_id,
        visitDate: row.visit_date,
        symptoms: row.symptoms,
        diagnosis: row.diagnosis,
        clinicalNotes: row.clinical_notes,
        followUpDate: row.follow_up_date,
        followUpAppointmentId: row.follow_up_appointment_id || null,
        status: row.status,
        teeth: teeth.map((tooth) => ({
          id: tooth.id,
          toothCode: tooth.tooth_code,
          condition: tooth.condition,
          treatment: tooth.treatment,
          notes: tooth.notes
        })),
        procedures: procedures.map((procedure) => ({
          id: procedure.id,
          procedureId: procedure.procedure_id,
          description: procedure.description,
          quantity: procedure.quantity,
          unitPriceMinor: procedure.unit_price_minor
        })),
        createdAt: row.created_at,
        updatedAt: row.updated_at
      };
    });
  }
  listPaymentsForPatient(patientId, actor) {
    const doctorId = actor.role === "doctor" ? actor.id : null;
    const rows = this.requireDb().prepare(`
      SELECT p.*, creator.display_name AS created_by_name, doctor.display_name AS doctor_name
      FROM payments p
      LEFT JOIN users creator ON creator.id = p.created_by
      JOIN users doctor ON doctor.id = p.doctor_id
      WHERE p.patient_id = ? AND (? IS NULL OR p.doctor_id = ?)
      ORDER BY p.paid_at DESC, p.created_at DESC
    `).all(patientId, doctorId, doctorId);
    const allocationStatement = this.requireDb().prepare(`
      SELECT
        pa.*,
        t.title AS treatment_title,
        COALESCE(pa.tooth_code, (
          SELECT tt.tooth_code
          FROM treatment_teeth tt
          WHERE tt.treatment_id = t.id
          ORDER BY tt.id LIMIT 1
        )) AS display_tooth_code
      FROM payment_allocations pa
      LEFT JOIN treatments t ON t.id = pa.treatment_id
      WHERE pa.payment_id = ?
      ORDER BY pa.tooth_code
    `);
    return rows.map((row) => ({
      id: row.id,
      doctorId: row.doctor_id,
      doctorName: row.doctor_name,
      amountMinor: row.amount_minor,
      paidAt: row.paid_at,
      note: row.note,
      receiptNumber: row.receipt_number,
      voidedAt: row.voided_at,
      voidReason: row.void_reason,
      createdByName: row.created_by_name || "\u2014",
      allocations: allocationStatement.all(row.id).map((allocation) => ({
        id: allocation.id,
        treatmentId: allocation.treatment_id || null,
        treatmentTitle: allocation.treatment_title || null,
        toothCode: allocation.display_tooth_code || null,
        amountMinor: Number(allocation.amount_minor),
        treatmentBalanceMinor: null
      }))
    }));
  }
  listChargesForPatient(patientId, actor) {
    const doctorId = actor.role === "doctor" ? actor.id : null;
    const rows = this.requireDb().prepare(`
      SELECT c.* FROM charges c
      LEFT JOIN visits v ON v.id = c.visit_id
      LEFT JOIN treatments t ON t.id = c.treatment_id
      WHERE c.patient_id = ? AND (? IS NULL OR COALESCE(t.doctor_id, v.doctor_id) = ?)
      ORDER BY c.created_at DESC
    `).all(patientId, doctorId, doctorId);
    return rows.map((row) => ({
      id: row.id,
      visitId: row.visit_id,
      description: row.description,
      amountMinor: row.amount_minor,
      createdAt: row.created_at,
      voidedAt: row.voided_at
    }));
  }
  resolveDoctor(actor, requestedDoctorId) {
    const doctorId = actor.role === "doctor" ? actor.id : requestedDoctorId || (actor.role === "chief_doctor" ? actor.id : "");
    if (!doctorId) throw new Error("S\xE9lectionnez le docteur concern\xE9.");
    const doctor = this.requireDb().prepare(`
      SELECT id FROM users
      WHERE id = ? AND is_active = 1 AND role IN ('chief_doctor', 'doctor')
    `).get(doctorId);
    if (!doctor) throw new Error("Le docteur s\xE9lectionn\xE9 est introuvable ou d\xE9sactiv\xE9.");
    return doctorId;
  }
  ensureNoAppointmentConflict(id, doctorId, startAt, durationMinutes) {
    const date = startAt.slice(0, 10);
    const rows = this.requireDb().prepare(`
      SELECT id, start_at, duration_minutes
      FROM appointments
      WHERE id <> ?
        AND doctor_id = ?
        AND substr(start_at, 1, 10) = ?
        AND status NOT IN ('cancelled', 'missed', 'completed')
    `).all(id, doctorId, date);
    const start = new Date(startAt).getTime();
    const end = start + durationMinutes * 6e4;
    const conflict = rows.some((row) => {
      const otherStart = new Date(row.start_at).getTime();
      const otherEnd = otherStart + Number(row.duration_minutes) * 6e4;
      return start < otherEnd && end > otherStart;
    });
    if (conflict) throw new Error("Ce cr\xE9neau chevauche un autre rendez-vous.");
  }
  nextAppointmentOrder(date) {
    const row = this.requireDb().prepare(`
      SELECT COALESCE(MAX(calendar_order), -1) + 1 AS next_order
      FROM appointments
      WHERE substr(start_at, 1, 10) = ?
    `).get(date);
    return Number(row.next_order || 0);
  }
  mapPatientSummary = (row) => ({
    id: row.id,
    patientNumber: row.patient_number,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    dateOfBirth: row.date_of_birth,
    gender: row.gender,
    hasMedicalAlert: Boolean(row.allergies || row.chronic_conditions || row.medications),
    balanceMinor: Number(row.balance_minor || 0),
    nextAppointment: row.next_appointment || null,
    lastDoctorName: row.last_doctor_name || null,
    isIncomplete: Boolean(row.is_incomplete),
    archivedAt: row.archived_at || null
  });
  mapAppointment = (row) => ({
    id: row.id,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    patientId: row.patient_id || null,
    patientName: row.patient_name,
    patientNumber: row.patient_number,
    phone: row.phone,
    patientIncomplete: Boolean(row.patient_incomplete),
    startAt: row.start_at,
    durationMinutes: row.duration_minutes,
    reason: row.reason,
    notes: row.notes,
    status: row.status,
    cancellationReason: row.cancellation_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    calendarOrder: Number(row.calendar_order || 0)
  });
  loadOrCreateDatabaseKey() {
    if (import_node_fs2.default.existsSync(this.keyPath)) {
      if (!import_electron.safeStorage.isEncryptionAvailable()) {
        throw new Error("Le coffre de chiffrement Windows est indisponible.");
      }
      return import_electron.safeStorage.decryptString(import_node_fs2.default.readFileSync(this.keyPath));
    }
    if (import_node_fs2.default.existsSync(this.dbPath) && import_node_fs2.default.statSync(this.dbPath).size > 0) {
      throw new Error("La cl\xE9 locale de la base est manquante. Restaurez une sauvegarde.");
    }
    if (!import_electron.safeStorage.isEncryptionAvailable()) {
      throw new Error("Le coffre de chiffrement Windows est indisponible.");
    }
    const key = createDatabaseKey();
    this.replaceKeyFile(key);
    return key;
  }
  requireDb() {
    if (!this.db) throw new Error("Base de donn\xE9es non ouverte.");
    return this.db;
  }
  migrate() {
    const db = this.requireDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clinic_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        clinic_name TEXT NOT NULL DEFAULT '',
        doctor_name TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        currency TEXT NOT NULL DEFAULT 'DZD',
        locale TEXT NOT NULL DEFAULT 'fr-DZ',
        logo_data_url TEXT,
        use_logo_colors INTEGER NOT NULL DEFAULT 0,
        brand_theme_json TEXT,
        backup_folder TEXT,
        cloud_backup_folder TEXT,
        backup_secret_protected TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL CHECK (role IN ('chief_doctor', 'doctor', 'assistant')),
        password_hash TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        last_login_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS patients (
        id TEXT PRIMARY KEY,
        patient_number TEXT NOT NULL UNIQUE,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        date_of_birth TEXT,
        gender TEXT,
        address TEXT NOT NULL DEFAULT '',
        occupation TEXT NOT NULL DEFAULT '',
        emergency_contact TEXT NOT NULL DEFAULT '',
        allergies TEXT NOT NULL DEFAULT '',
        chronic_conditions TEXT NOT NULL DEFAULT '',
        medications TEXT NOT NULL DEFAULT '',
        medical_notes TEXT NOT NULL DEFAULT '',
        is_incomplete INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL REFERENCES users(id),
        archived_at TEXT,
        archived_by TEXT REFERENCES users(id),
        archive_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS appointments (
        id TEXT PRIMARY KEY,
        doctor_id TEXT NOT NULL REFERENCES users(id),
        patient_id TEXT REFERENCES patients(id),
        guest_name TEXT,
        guest_phone TEXT,
        start_at TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        reason TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        calendar_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (
          status IN ('scheduled','confirmed','arrived','in_progress','completed','cancelled','missed')
        ),
        cancellation_reason TEXT,
        created_by TEXT NOT NULL REFERENCES users(id),
        updated_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_appointments_start ON appointments(start_at);
      CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);

      CREATE TABLE IF NOT EXISTS appointment_status_history (
        id TEXT PRIMARY KEY,
        appointment_id TEXT NOT NULL REFERENCES appointments(id),
        from_status TEXT,
        to_status TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        changed_by TEXT NOT NULL REFERENCES users(id),
        changed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS treatments (
        id TEXT PRIMARY KEY,
        patient_id TEXT NOT NULL REFERENCES patients(id),
        doctor_id TEXT NOT NULL REFERENCES users(id),
        title TEXT NOT NULL,
        diagnosis TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        scope TEXT NOT NULL CHECK (scope IN ('all', 'selected')),
        procedure_id TEXT REFERENCES procedures(id),
        procedure_name TEXT NOT NULL DEFAULT '',
        planned_price_minor INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (
          status IN ('planned', 'in_progress', 'paused', 'monitoring', 'completed', 'cancelled')
        ),
        started_at TEXT NOT NULL,
        completed_at TEXT,
        created_by TEXT NOT NULL REFERENCES users(id),
        deleted_at TEXT,
        deleted_by TEXT REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_treatments_patient ON treatments(patient_id);
      CREATE INDEX IF NOT EXISTS idx_treatments_doctor ON treatments(doctor_id);

      CREATE TABLE IF NOT EXISTS treatment_teeth (
        id TEXT PRIMARY KEY,
        treatment_id TEXT NOT NULL REFERENCES treatments(id),
        tooth_code TEXT NOT NULL,
        procedure_id TEXT REFERENCES procedures(id),
        procedure_name TEXT NOT NULL,
        odontogram_effect TEXT NOT NULL DEFAULT 'none',
        planned_price_minor INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('planned', 'in_progress', 'completed')),
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(treatment_id, tooth_code)
      );

      CREATE TABLE IF NOT EXISTS visits (
        id TEXT PRIMARY KEY,
        doctor_id TEXT NOT NULL REFERENCES users(id),
        patient_id TEXT NOT NULL REFERENCES patients(id),
        appointment_id TEXT REFERENCES appointments(id),
        visit_date TEXT NOT NULL,
        symptoms TEXT NOT NULL DEFAULT '',
        diagnosis TEXT NOT NULL DEFAULT '',
        clinical_notes TEXT NOT NULL DEFAULT '',
        follow_up_date TEXT,
        follow_up_appointment_id TEXT REFERENCES appointments(id),
        treatment_id TEXT REFERENCES treatments(id),
        treatment_status_after TEXT,
        status TEXT NOT NULL CHECK (status IN ('draft', 'completed')),
        created_by TEXT NOT NULL REFERENCES users(id),
        updated_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patient_id);

      CREATE TABLE IF NOT EXISTS visit_teeth (
        id TEXT PRIMARY KEY,
        visit_id TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
        tooth_code TEXT NOT NULL,
        treatment_tooth_id TEXT REFERENCES treatment_teeth(id),
        condition TEXT NOT NULL DEFAULT '',
        treatment TEXT NOT NULL DEFAULT '',
        status_after TEXT,
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS procedures (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE COLLATE NOCASE,
        name TEXT NOT NULL,
        default_price_minor INTEGER NOT NULL DEFAULT 0,
        odontogram_effect TEXT NOT NULL DEFAULT 'none',
        archived_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS visit_procedures (
        id TEXT PRIMARY KEY,
        visit_id TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
        procedure_id TEXT REFERENCES procedures(id),
        description TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_price_minor INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS charges (
        id TEXT PRIMARY KEY,
        patient_id TEXT NOT NULL REFERENCES patients(id),
        visit_id TEXT REFERENCES visits(id),
        treatment_id TEXT REFERENCES treatments(id),
        treatment_tooth_id TEXT REFERENCES treatment_teeth(id),
        tooth_code TEXT,
        description TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        created_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        voided_at TEXT,
        voided_by TEXT REFERENCES users(id),
        void_reason TEXT
      );

      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        doctor_id TEXT NOT NULL REFERENCES users(id),
        patient_id TEXT NOT NULL REFERENCES patients(id),
        amount_minor INTEGER NOT NULL,
        paid_at TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        receipt_number TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        voided_at TEXT,
        voided_by TEXT REFERENCES users(id),
        void_reason TEXT
      );

      CREATE TABLE IF NOT EXISTS payment_allocations (
        id TEXT PRIMARY KEY,
        payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
        treatment_id TEXT REFERENCES treatments(id),
        tooth_code TEXT,
        amount_minor INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_payment_allocations_treatment
      ON payment_allocations(treatment_id, tooth_code);

      CREATE TABLE IF NOT EXISTS audit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_user_id TEXT REFERENCES users(id),
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        details_json TEXT NOT NULL DEFAULT '{}',
        occurred_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_audit_occurred ON audit_events(occurred_at DESC);

      CREATE TABLE IF NOT EXISTS backup_history (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        status TEXT NOT NULL,
        file_path TEXT,
        size_bytes INTEGER,
        verified_at TEXT,
        created_by TEXT REFERENCES users(id),
        created_at TEXT NOT NULL,
        error_message TEXT
      );
    `);
    const clinicSettingColumns = db.pragma("table_info(clinic_settings)");
    if (!clinicSettingColumns.some((column) => column.name === "logo_data_url")) {
      db.exec(`ALTER TABLE clinic_settings ADD COLUMN logo_data_url TEXT`);
    }
    if (!clinicSettingColumns.some((column) => column.name === "use_logo_colors")) {
      db.exec(`ALTER TABLE clinic_settings ADD COLUMN use_logo_colors INTEGER NOT NULL DEFAULT 0`);
    }
    if (!clinicSettingColumns.some((column) => column.name === "brand_theme_json")) {
      db.exec(`ALTER TABLE clinic_settings ADD COLUMN brand_theme_json TEXT`);
    }
    if (!clinicSettingColumns.some((column) => column.name === "cloud_backup_folder")) {
      db.exec(`ALTER TABLE clinic_settings ADD COLUMN cloud_backup_folder TEXT`);
    }
    const usersTable = db.prepare(`
      SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'
    `).get();
    if (!String(usersTable?.sql || "").includes("chief_doctor")) {
      db.pragma("foreign_keys = OFF");
      try {
        db.transaction(() => {
          db.exec(`
            CREATE TABLE users_v4 (
              id TEXT PRIMARY KEY,
              username TEXT NOT NULL UNIQUE COLLATE NOCASE,
              display_name TEXT NOT NULL,
              role TEXT NOT NULL CHECK (role IN ('chief_doctor', 'doctor', 'assistant')),
              password_hash TEXT NOT NULL,
              is_active INTEGER NOT NULL DEFAULT 1,
              last_login_at TEXT,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            INSERT INTO users_v4 (
              id, username, display_name, role, password_hash, is_active,
              last_login_at, created_at, updated_at
            )
            SELECT
              id, username, display_name,
              CASE
                WHEN role = 'doctor' AND id = (
                  SELECT id FROM users
                  WHERE role = 'doctor'
                  ORDER BY created_at ASC, id ASC LIMIT 1
                ) THEN 'chief_doctor'
                ELSE role
              END,
              password_hash, is_active, last_login_at, created_at, updated_at
            FROM users;

            DROP TABLE users;
            ALTER TABLE users_v4 RENAME TO users;
          `);
        })();
      } finally {
        db.pragma("foreign_keys = ON");
      }
    }
    const userColumns = db.pragma("table_info(users)");
    if (!userColumns.some((column) => column.name === "phone")) {
      db.exec(`ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''`);
    }
    const patientColumns = db.pragma("table_info(patients)");
    if (!patientColumns.some((column) => column.name === "is_incomplete")) {
      db.exec(`ALTER TABLE patients ADD COLUMN is_incomplete INTEGER NOT NULL DEFAULT 0`);
    }
    const procedureColumns = db.pragma("table_info(procedures)");
    const addedProcedureEffect = !procedureColumns.some((column) => column.name === "odontogram_effect");
    if (addedProcedureEffect) {
      db.exec(`ALTER TABLE procedures ADD COLUMN odontogram_effect TEXT NOT NULL DEFAULT 'none'`);
      db.exec(`
        UPDATE procedures
        SET odontogram_effect = CASE UPPER(code)
          WHEN 'EXTR' THEN 'extraction'
          WHEN 'ENDO' THEN 'root_canal'
          WHEN 'COUR' THEN 'crown'
          ELSE 'none'
        END
      `);
    }
    const treatmentToothColumns = db.pragma("table_info(treatment_teeth)");
    if (!treatmentToothColumns.some((column) => column.name === "odontogram_effect")) {
      db.exec(`ALTER TABLE treatment_teeth ADD COLUMN odontogram_effect TEXT NOT NULL DEFAULT 'none'`);
      db.exec(`
        UPDATE treatment_teeth
        SET odontogram_effect = COALESCE(
          (SELECT p.odontogram_effect FROM procedures p WHERE p.id = treatment_teeth.procedure_id),
          'none'
        )
      `);
    }
    const treatmentColumns = db.pragma("table_info(treatments)");
    if (!treatmentColumns.some((column) => column.name === "procedure_id")) {
      db.exec(`ALTER TABLE treatments ADD COLUMN procedure_id TEXT REFERENCES procedures(id)`);
    }
    if (!treatmentColumns.some((column) => column.name === "procedure_name")) {
      db.exec(`ALTER TABLE treatments ADD COLUMN procedure_name TEXT NOT NULL DEFAULT ''`);
    }
    if (!treatmentColumns.some((column) => column.name === "planned_price_minor")) {
      db.exec(`ALTER TABLE treatments ADD COLUMN planned_price_minor INTEGER NOT NULL DEFAULT 0`);
    }
    if (!treatmentColumns.some((column) => column.name === "deleted_at")) {
      db.exec(`ALTER TABLE treatments ADD COLUMN deleted_at TEXT`);
    }
    if (!treatmentColumns.some((column) => column.name === "deleted_by")) {
      db.exec(`ALTER TABLE treatments ADD COLUMN deleted_by TEXT REFERENCES users(id)`);
    }
    db.exec(`
      UPDATE treatments
      SET
        procedure_id = COALESCE(
          procedure_id,
          (SELECT tt.procedure_id FROM treatment_teeth tt
           WHERE tt.treatment_id = treatments.id ORDER BY tt.rowid LIMIT 1)
        ),
        procedure_name = CASE
          WHEN procedure_name = '' THEN COALESCE(
            (SELECT tt.procedure_name FROM treatment_teeth tt
             WHERE tt.treatment_id = treatments.id ORDER BY tt.rowid LIMIT 1),
            title
          )
          ELSE procedure_name
        END,
        planned_price_minor = CASE
          WHEN planned_price_minor = 0 THEN COALESCE(
            (SELECT MAX(tt.planned_price_minor) FROM treatment_teeth tt
             WHERE tt.treatment_id = treatments.id),
            0
          )
          ELSE planned_price_minor
        END
      WHERE scope = 'all'
    `);
    const appointmentColumns = db.pragma("table_info(appointments)");
    const hasGuestColumns = appointmentColumns.some((column) => column.name === "guest_name");
    const hasAppointmentDoctor = appointmentColumns.some((column) => column.name === "doctor_id");
    if (!hasGuestColumns || !hasAppointmentDoctor) {
      const guestNameSource = hasGuestColumns ? "guest_name" : "NULL";
      const guestPhoneSource = hasGuestColumns ? "guest_phone" : "NULL";
      const doctorSource = hasAppointmentDoctor ? "doctor_id" : `(SELECT id FROM users WHERE role = 'chief_doctor' ORDER BY created_at ASC LIMIT 1)`;
      db.pragma("foreign_keys = OFF");
      try {
        db.transaction(() => {
          db.exec(`
            CREATE TABLE appointments_v4 (
              id TEXT PRIMARY KEY,
              doctor_id TEXT NOT NULL REFERENCES users(id),
              patient_id TEXT REFERENCES patients(id),
              guest_name TEXT,
              guest_phone TEXT,
              start_at TEXT NOT NULL,
              duration_minutes INTEGER NOT NULL,
              reason TEXT NOT NULL,
              notes TEXT NOT NULL DEFAULT '',
              calendar_order INTEGER NOT NULL DEFAULT 0,
              status TEXT NOT NULL CHECK (
                status IN ('scheduled','confirmed','arrived','in_progress','completed','cancelled','missed')
              ),
              cancellation_reason TEXT,
              created_by TEXT NOT NULL REFERENCES users(id),
              updated_by TEXT NOT NULL REFERENCES users(id),
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            INSERT INTO appointments_v4 (
              id, doctor_id, patient_id, guest_name, guest_phone, start_at, duration_minutes,
              reason, notes, calendar_order, status, cancellation_reason, created_by, updated_by,
              created_at, updated_at
            )
            SELECT
              id, ${doctorSource}, patient_id, ${guestNameSource}, ${guestPhoneSource},
              start_at, duration_minutes,
              reason, notes, 0, status, cancellation_reason, created_by, updated_by,
              created_at, updated_at
            FROM appointments;

            DROP TABLE appointments;
            ALTER TABLE appointments_v4 RENAME TO appointments;
            CREATE INDEX idx_appointments_start ON appointments(start_at);
            CREATE INDEX idx_appointments_patient ON appointments(patient_id);
            CREATE INDEX idx_appointments_doctor ON appointments(doctor_id);
          `);
        })();
      } finally {
        db.pragma("foreign_keys = ON");
      }
    }
    const currentAppointmentColumns = db.pragma("table_info(appointments)");
    if (!currentAppointmentColumns.some((column) => column.name === "calendar_order")) {
      db.exec(`ALTER TABLE appointments ADD COLUMN calendar_order INTEGER NOT NULL DEFAULT 0`);
    }
    db.exec(`
      UPDATE appointments
      SET status = 'scheduled'
      WHERE status IN ('arrived', 'in_progress')
    `);
    const visitColumns = db.pragma("table_info(visits)");
    if (!visitColumns.some((column) => column.name === "follow_up_appointment_id")) {
      db.exec(`
        ALTER TABLE visits
        ADD COLUMN follow_up_appointment_id TEXT REFERENCES appointments(id)
      `);
    }
    if (!visitColumns.some((column) => column.name === "doctor_id")) {
      db.exec(`ALTER TABLE visits ADD COLUMN doctor_id TEXT REFERENCES users(id)`);
      db.exec(`
        UPDATE visits
        SET doctor_id = COALESCE(
          (SELECT a.doctor_id FROM appointments a WHERE a.id = visits.appointment_id),
          (SELECT id FROM users WHERE role = 'chief_doctor' ORDER BY created_at ASC LIMIT 1)
        )
      `);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_visits_doctor ON visits(doctor_id)`);
    }
    if (!visitColumns.some((column) => column.name === "treatment_id")) {
      db.exec(`ALTER TABLE visits ADD COLUMN treatment_id TEXT REFERENCES treatments(id)`);
    }
    if (!visitColumns.some((column) => column.name === "treatment_status_after")) {
      db.exec(`ALTER TABLE visits ADD COLUMN treatment_status_after TEXT`);
    }
    const visitToothColumns = db.pragma("table_info(visit_teeth)");
    if (!visitToothColumns.some((column) => column.name === "treatment_tooth_id")) {
      db.exec(`
        ALTER TABLE visit_teeth
        ADD COLUMN treatment_tooth_id TEXT REFERENCES treatment_teeth(id)
      `);
    }
    if (!visitToothColumns.some((column) => column.name === "status_after")) {
      db.exec(`ALTER TABLE visit_teeth ADD COLUMN status_after TEXT`);
    }
    const chargeColumns = db.pragma("table_info(charges)");
    if (!chargeColumns.some((column) => column.name === "treatment_id")) {
      db.exec(`ALTER TABLE charges ADD COLUMN treatment_id TEXT REFERENCES treatments(id)`);
    }
    if (!chargeColumns.some((column) => column.name === "treatment_tooth_id")) {
      db.exec(`
        ALTER TABLE charges
        ADD COLUMN treatment_tooth_id TEXT REFERENCES treatment_teeth(id)
      `);
    }
    if (!chargeColumns.some((column) => column.name === "tooth_code")) {
      db.exec(`ALTER TABLE charges ADD COLUMN tooth_code TEXT`);
    }
    const paymentColumns = db.pragma("table_info(payments)");
    if (!paymentColumns.some((column) => column.name === "doctor_id")) {
      db.exec(`ALTER TABLE payments ADD COLUMN doctor_id TEXT REFERENCES users(id)`);
      db.exec(`
        UPDATE payments
        SET doctor_id = (
          SELECT id FROM users WHERE role = 'chief_doctor' ORDER BY created_at ASC LIMIT 1
        )
      `);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_payments_doctor ON payments(doctor_id)`);
    }
    const legacyVisits = db.prepare(`
      SELECT v.*
      FROM visits v
      WHERE v.treatment_id IS NULL
      ORDER BY v.visit_date ASC, v.created_at ASC
    `).all();
    if (legacyVisits.length) {
      db.transaction(() => {
        for (const visit of legacyVisits) {
          const treatmentId = (0, import_node_crypto3.randomUUID)();
          const treatmentStatus = visit.status === "completed" ? "completed" : "in_progress";
          const legacyTeeth = db.prepare(`
            SELECT * FROM visit_teeth WHERE visit_id = ? ORDER BY tooth_code
          `).all(visit.id);
          db.prepare(`
            INSERT INTO treatments (
              id, patient_id, doctor_id, title, diagnosis, description, scope,
              status, started_at, completed_at, created_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'selected', ?, ?, ?, ?, ?, ?)
          `).run(
            treatmentId,
            visit.patient_id,
            visit.doctor_id,
            visit.diagnosis || "Traitement historique",
            visit.diagnosis || "",
            visit.clinical_notes || "",
            treatmentStatus,
            visit.visit_date,
            treatmentStatus === "completed" ? visit.visit_date : null,
            visit.created_by,
            visit.created_at,
            visit.updated_at
          );
          db.prepare(`
            UPDATE visits
            SET treatment_id = ?, treatment_status_after = ?
            WHERE id = ?
          `).run(treatmentId, treatmentStatus, visit.id);
          for (const tooth of legacyTeeth) {
            const treatmentToothId = (0, import_node_crypto3.randomUUID)();
            const toothStatus = visit.status === "completed" ? "completed" : "in_progress";
            db.prepare(`
              INSERT INTO treatment_teeth (
                id, treatment_id, tooth_code, procedure_id, procedure_name,
                planned_price_minor, status, notes, created_at, updated_at
              ) VALUES (?, ?, ?, NULL, ?, 0, ?, ?, ?, ?)
            `).run(
              treatmentToothId,
              treatmentId,
              tooth.tooth_code,
              tooth.treatment || "Soin historique",
              toothStatus,
              tooth.notes || tooth.condition || "",
              visit.created_at,
              visit.updated_at
            );
            db.prepare(`
              UPDATE visit_teeth
              SET treatment_tooth_id = ?, status_after = ?
              WHERE id = ?
            `).run(treatmentToothId, toothStatus, tooth.id);
          }
        }
        db.exec(`
          UPDATE charges
          SET treatment_id = (
            SELECT v.treatment_id FROM visits v WHERE v.id = charges.visit_id
          )
          WHERE treatment_id IS NULL AND visit_id IS NOT NULL
        `);
      })();
    }
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON appointments(doctor_id);
      CREATE INDEX IF NOT EXISTS idx_visits_doctor ON visits(doctor_id);
      CREATE INDEX IF NOT EXISTS idx_payments_doctor ON payments(doctor_id);
    `);
    const timestamp = nowIso();
    db.prepare(`
      INSERT OR IGNORE INTO clinic_settings (id, updated_at) VALUES (1, ?)
    `).run(timestamp);
    db.prepare(`
      INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', '11')
    `).run();
    const procedureCount = db.prepare("SELECT count(*) AS count FROM procedures").get();
    if (!procedureCount.count) {
      const insert = db.prepare(`
        INSERT INTO procedures (
          id, code, name, default_price_minor, odontogram_effect, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      db.transaction(() => {
        for (const [code, name, price, odontogramEffect] of DEFAULT_PROCEDURES) {
          insert.run((0, import_node_crypto3.randomUUID)(), code, name, price, odontogramEffect, timestamp, timestamp);
        }
      })();
    }
  }
};

// scripts/seed-demo.ts
var CONFIRMATION = "RESET_AND_SEED_DEMO";
var DEMO_PASSWORD = "1234";
var targetDataDirectory = process.env.DENTIA_DATA_DIR;
if (targetDataDirectory) import_electron2.app.setPath("userData", targetDataDirectory);
function localDate(offsetDays = 0) {
  const date = /* @__PURE__ */ new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}
function at(offsetDays, time) {
  return `${localDate(offsetDays)}T${time}`;
}
function archiveActiveDatabase(dataDirectory) {
  const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const archiveDirectory = import_node_path3.default.join(dataDirectory, `pre-demo-seed-${timestamp}`);
  import_node_fs3.default.mkdirSync(archiveDirectory, { recursive: true });
  for (const filename of ["dentia.sqlite", "dentia.sqlite.previous", "dentia.key"]) {
    const source = import_node_path3.default.join(dataDirectory, filename);
    if (import_node_fs3.default.existsSync(source)) import_node_fs3.default.copyFileSync(source, import_node_path3.default.join(archiveDirectory, filename));
  }
  return archiveDirectory;
}
async function seed() {
  if (process.env.DENTIA_SEED_CONFIRM !== CONFIRMATION) {
    throw new Error(`Set DENTIA_SEED_CONFIRM=${CONFIRMATION} to authorize the demo reset.`);
  }
  const dataDirectory = targetDataDirectory;
  if (!dataDirectory) throw new Error("DENTIA_DATA_DIR must point to the active Dentia data folder.");
  const archiveDirectory = archiveActiveDatabase(dataDirectory);
  const database = new ClinicDatabase(dataDirectory);
  await database.open();
  try {
    const beforeUsers = database.listUsers();
    const primaryChief = beforeUsers.filter((user) => user.role === "chief_doctor").sort((left, right) => left.createdAt.localeCompare(right.createdAt))[0];
    if (!primaryChief) throw new Error("No chief-doctor account is available to preserve.");
    const reset = database.resetOperationalDataKeepingPrimaryChief();
    const chiefAccount = database.listUsers().find((user) => user.id === reset.chiefId);
    if (!chiefAccount) throw new Error("The preserved chief-doctor account could not be loaded.");
    const chief = {
      id: chiefAccount.id,
      displayName: chiefAccount.displayName,
      phone: chiefAccount.phone,
      role: "chief_doctor"
    };
    const staffName = (preferred) => preferred.localeCompare(chief.displayName, "fr", { sensitivity: "base" }) === 0 ? `${preferred} (D\xE9mo)` : preferred;
    const linaId = database.createUser({
      displayName: staffName("Dr. Lina Bensalem"),
      phone: "0550 10 20 30",
      password: DEMO_PASSWORD,
      role: "doctor"
    }, chief.id);
    const karimId = database.createUser({
      displayName: staffName("Dr. Karim Mansouri"),
      phone: "0550 40 50 60",
      password: DEMO_PASSWORD,
      role: "doctor"
    }, chief.id);
    const assistantId = database.createUser({
      displayName: "Amel Accueil",
      phone: "0550 70 80 90",
      password: DEMO_PASSWORD,
      role: "assistant"
    }, chief.id);
    const lina = { id: linaId, displayName: staffName("Dr. Lina Bensalem"), phone: "0550 10 20 30", role: "doctor" };
    const karim = { id: karimId, displayName: staffName("Dr. Karim Mansouri"), phone: "0550 40 50 60", role: "doctor" };
    const assistant = { id: assistantId, displayName: "Amel Accueil", phone: "0550 70 80 90", role: "assistant" };
    const ensureProcedure = (name, defaultPriceMinor, odontogramEffect) => {
      const existing = database.listProcedures(true).find((procedure) => procedure.name.localeCompare(name, "fr", { sensitivity: "base" }) === 0);
      if (existing) {
        if (existing.archivedAt) database.archiveProcedure(existing.id, true, chief.id);
        return { ...existing, archivedAt: null };
      }
      const id = database.saveProcedure({ name, defaultPriceMinor, odontogramEffect }, chief.id);
      const created = database.listProcedures(true).find((procedure) => procedure.id === id);
      if (!created) throw new Error(`Procedure ${name} could not be created.`);
      return created;
    };
    const procedures = {
      consultation: ensureProcedure("Consultation", 2e5, "none"),
      scaling: ensureProcedure("D\xE9tartrage", 4e5, "none"),
      whitening: ensureProcedure("Blanchiment dentaire", 25e5, "none"),
      rootCanal: ensureProcedure("Traitement canalaire", 12e5, "root_canal"),
      postCore: ensureProcedure("Tenon et faux-moignon", 8e5, "post_core"),
      crown: ensureProcedure("Couronne c\xE9ramique", 25e5, "crown"),
      implant: ensureProcedure("Implant dentaire", 7e6, "implant"),
      extraction: ensureProcedure("Extraction", 5e5, "extraction"),
      composite: ensureProcedure("Obturation composite", 6e5, "composite_filling"),
      orthodontic: ensureProcedure("Appareil orthodontique", 15e5, "orthodontic"),
      bridge: ensureProcedure("Bridge c\xE9ramique", 35e5, "bridge"),
      veneer: ensureProcedure("Facette c\xE9ramique", 18e5, "veneer")
    };
    const patient = (input) => database.createPatient({ isComplete: true, ...input }, chief);
    const patients = {
      nadia: patient({
        firstName: "Nadia",
        lastName: "Bensalem",
        phone: "0550 00 00 01",
        email: "nadia.demo@example.test",
        dateOfBirth: "1987-03-14",
        gender: "female",
        address: "Hydra, Alger",
        occupation: "Architecte",
        emergencyContact: "Sofiane \u2014 0550 00 10 01",
        allergies: "P\xE9nicilline",
        chronicConditions: "Hypertension l\xE9g\xE8re",
        medications: "Amlodipine 5 mg",
        medicalNotes: "Pr\xE9venir avant toute prescription antibiotique."
      }),
      mourad: patient({
        firstName: "Mourad",
        lastName: "A\xEFt Ali",
        phone: "0550 00 00 02",
        dateOfBirth: "1978-11-02",
        gender: "male",
        address: "El Biar, Alger",
        occupation: "Enseignant",
        allergies: "",
        chronicConditions: "Diab\xE8te type 2",
        medications: "Metformine",
        medicalNotes: "Contr\xF4le glyc\xE9mique avant acte invasif."
      }),
      samira: patient({
        firstName: "Samira",
        lastName: "Cherif",
        phone: "0550 00 00 03",
        dateOfBirth: "1991-07-22",
        gender: "female",
        address: "Kouba, Alger",
        occupation: "Comptable",
        allergies: "",
        chronicConditions: "",
        medications: "",
        medicalNotes: ""
      }),
      walid: patient({ firstName: "Walid", lastName: "Benamar", phone: "0550 00 00 04", dateOfBirth: "1984-05-09", gender: "male", address: "Bab Ezzouar, Alger" }),
      leila: patient({ firstName: "Leila", lastName: "Saadi", phone: "0550 00 00 05", dateOfBirth: "1995-01-17", gender: "female", address: "Bir Mourad Ra\xEFs, Alger" }),
      youcef: patient({ firstName: "Youcef", lastName: "Bouzid", phone: "0550 00 00 06", dateOfBirth: "1989-09-28", gender: "male", address: "D\xE9ly Ibrahim, Alger" }),
      ines: patient({ firstName: "In\xE8s", lastName: "Rahmani", phone: "0550 00 00 07", dateOfBirth: "2002-12-05", gender: "female", address: "Draria, Alger" }),
      lyna: patient({ firstName: "Lyna", lastName: "Amrane", phone: "0550 00 00 08", dateOfBirth: "1993-06-30", gender: "female", address: "Cheraga, Alger" }),
      amina: patient({ firstName: "Amina", lastName: "Touati", phone: "0550 00 00 09", dateOfBirth: "1969-04-12", gender: "female", address: "Birkhadem, Alger", chronicConditions: "Asthme" }),
      mehdi: patient({ firstName: "Mehdi", lastName: "Zerrouki", phone: "0550 00 00 10", dateOfBirth: "1982-08-19", gender: "male", address: "Bordj El Kiffan, Alger" }),
      farid: patient({ firstName: "Farid", lastName: "Meziane", phone: "0550 00 00 11", dateOfBirth: "1975-02-23", gender: "male", address: "Alger Centre" }),
      sofia: patient({ firstName: "Sofia", lastName: "Khelifi", phone: "0550 00 00 12", dateOfBirth: "1998-10-08", gender: "female", address: "B\xE9ni Messous, Alger" }),
      karimPatient: patient({ firstName: "Karim", lastName: "Ouahab", phone: "0550 00 00 13", dateOfBirth: "1990-03-03", gender: "male", address: "Hussein Dey, Alger" })
    };
    const makeAppointment = ({
      patientId,
      doctor,
      day,
      time,
      duration = 30,
      reason = "",
      status = "scheduled",
      notes = ""
    }) => {
      const id = database.saveAppointment({
        doctorId: doctor.id,
        patientId,
        startAt: at(day, time),
        durationMinutes: duration,
        reason,
        notes
      }, assistant);
      if (status !== "scheduled") {
        database.setAppointmentStatus(id, status, status === "missed" ? "Patient non pr\xE9sent\xE9" : status === "cancelled" ? "Annul\xE9 par t\xE9l\xE9phone" : "", assistant);
      }
      return id;
    };
    const createToothTreatment = ({
      patientId,
      doctor,
      procedure,
      toothCode,
      startedDay,
      diagnosis = "",
      status = "in_progress"
    }) => database.saveTreatment({
      patientId,
      doctorId: doctor.id,
      diagnosis,
      scope: "selected",
      startedAt: localDate(startedDay),
      status,
      teeth: [{
        toothCode,
        procedureId: procedure.id,
        procedureName: procedure.name,
        plannedPriceMinor: procedure.defaultPriceMinor
      }]
    }, assistant);
    const createGlobalTreatment = ({
      patientId,
      doctor,
      procedure,
      startedDay,
      diagnosis = ""
    }) => database.saveTreatment({
      patientId,
      doctorId: doctor.id,
      diagnosis,
      scope: "all",
      procedureId: procedure.id,
      procedureName: procedure.name,
      plannedPriceMinor: procedure.defaultPriceMinor,
      startedAt: localDate(startedDay),
      status: "in_progress",
      teeth: []
    }, assistant);
    const addProgress = ({
      patientId,
      treatmentId,
      doctor,
      day,
      notes,
      statusAfter,
      appointmentId,
      nextAppointment
    }) => {
      const treatment = database.getPatient(patientId, chief).treatments.find((item) => item.id === treatmentId);
      if (!treatment) throw new Error(`Treatment ${treatmentId} could not be loaded.`);
      database.addTreatmentProgress({
        treatmentId,
        appointmentId: appointmentId || null,
        progressDate: localDate(day),
        generalNotes: notes,
        statusAfter,
        teeth: treatment.teeth.map((tooth) => ({
          treatmentToothId: tooth.id,
          toothCode: tooth.toothCode,
          notes: "",
          statusAfter: statusAfter === "completed" ? "completed" : "in_progress"
        })),
        nextAppointment: nextAppointment ? {
          startAt: at(nextAppointment.day, nextAppointment.time),
          durationMinutes: nextAppointment.duration,
          reason: nextAppointment.reason
        } : void 0
      }, doctor);
    };
    const pay = (patientId, doctor, treatmentId, amountMinor, day, note) => database.recordPayment(
      patientId,
      doctor.id,
      amountMinor,
      localDate(day),
      note,
      [{ treatmentId, amountMinor }],
      assistant
    );
    const nadiaRoot = createToothTreatment({ patientId: patients.nadia, doctor: lina, procedure: procedures.rootCanal, toothCode: "36", startedDay: -70, diagnosis: "Pulpite irr\xE9versible" });
    addProgress({ patientId: patients.nadia, treatmentId: nadiaRoot, doctor: lina, day: -62, notes: "Mise en forme et obturation canalaire termin\xE9es.", statusAfter: "completed" });
    const nadiaPost = createToothTreatment({ patientId: patients.nadia, doctor: lina, procedure: procedures.postCore, toothCode: "36", startedDay: -45 });
    addProgress({ patientId: patients.nadia, treatmentId: nadiaPost, doctor: lina, day: -38, notes: "Tenon pos\xE9, reconstitution du faux-moignon termin\xE9e.", statusAfter: "completed" });
    const nadiaCrown = createToothTreatment({ patientId: patients.nadia, doctor: lina, procedure: procedures.crown, toothCode: "36", startedDay: -20 });
    addProgress({ patientId: patients.nadia, treatmentId: nadiaCrown, doctor: lina, day: -14, notes: "Pr\xE9paration p\xE9riph\xE9rique et empreinte num\xE9rique r\xE9alis\xE9es.", statusAfter: "in_progress", nextAppointment: { day: 7, time: "09:15", duration: 45, reason: "Pose de la couronne 36" } });
    pay(patients.nadia, lina, nadiaRoot, 6e5, -60, "Premier acompte endodontie");
    pay(patients.nadia, lina, nadiaRoot, 6e5, -48, "Solde endodontie");
    pay(patients.nadia, lina, nadiaPost, 2e5, -36, "Acompte tenon");
    pay(patients.nadia, lina, nadiaPost, 2e5, -22, "Deuxi\xE8me acompte tenon");
    const nadiaToday = makeAppointment({ patientId: patients.nadia, doctor: lina, day: 0, time: "09:15", duration: 45, reason: "Essayage couronne 36", status: "confirmed" });
    void nadiaToday;
    const mouradTreatment = createGlobalTreatment({ patientId: patients.mourad, doctor: chief, procedure: procedures.scaling, startedDay: 0, diagnosis: "Tartre supra-gingival g\xE9n\xE9ralis\xE9" });
    const mouradAppointment = makeAppointment({ patientId: patients.mourad, doctor: chief, day: 0, time: "08:30", duration: 45, reason: "D\xE9tartrage complet", status: "confirmed" });
    addProgress({ patientId: patients.mourad, treatmentId: mouradTreatment, doctor: chief, day: 0, notes: "D\xE9tartrage ultrasonique et polissage termin\xE9s.", statusAfter: "completed", appointmentId: mouradAppointment });
    pay(patients.mourad, chief, mouradTreatment, 4e5, 0, "R\xE8glement int\xE9gral");
    const samiraImplant = createToothTreatment({ patientId: patients.samira, doctor: chief, procedure: procedures.implant, toothCode: "46", startedDay: -90, diagnosis: "\xC9dentement unitaire 46" });
    addProgress({ patientId: patients.samira, treatmentId: samiraImplant, doctor: chief, day: -75, notes: "Implant pos\xE9, stabilit\xE9 primaire satisfaisante.", statusAfter: "in_progress" });
    addProgress({ patientId: patients.samira, treatmentId: samiraImplant, doctor: chief, day: -30, notes: "Contr\xF4le d\u2019ost\xE9oint\xE9gration favorable.", statusAfter: "in_progress" });
    pay(patients.samira, chief, samiraImplant, 1e6, -89, "Acompte implant");
    pay(patients.samira, chief, samiraImplant, 1e6, -60, "Deuxi\xE8me versement implant");
    pay(patients.samira, chief, samiraImplant, 1e6, -30, "Troisi\xE8me versement implant");
    makeAppointment({ patientId: patients.samira, doctor: chief, day: 0, time: "09:30", duration: 30, reason: "Contr\xF4le implant 46", status: "confirmed" });
    const walidExtraction = createToothTreatment({ patientId: patients.walid, doctor: karim, procedure: procedures.extraction, toothCode: "18", startedDay: -28, diagnosis: "Dent de sagesse enclav\xE9e" });
    const walidPastAppointment = makeAppointment({ patientId: patients.walid, doctor: karim, day: -28, time: "11:00", duration: 45, reason: "Extraction 18", status: "confirmed" });
    addProgress({ patientId: patients.walid, treatmentId: walidExtraction, doctor: karim, day: -28, notes: "Extraction r\xE9alis\xE9e sans complication.", statusAfter: "completed", appointmentId: walidPastAppointment });
    pay(patients.walid, karim, walidExtraction, 5e5, -28, "R\xE8glement extraction");
    const leilaComposite = createToothTreatment({ patientId: patients.leila, doctor: lina, procedure: procedures.composite, toothCode: "11", startedDay: -12, diagnosis: "Carie proximale d\xE9butante" });
    addProgress({ patientId: patients.leila, treatmentId: leilaComposite, doctor: lina, day: -12, notes: "\xC9viction carieuse et restauration composite.", statusAfter: "completed" });
    pay(patients.leila, lina, leilaComposite, 2e5, -12, "Premier versement composite");
    pay(patients.leila, lina, leilaComposite, 2e5, -5, "Deuxi\xE8me versement composite");
    makeAppointment({ patientId: patients.leila, doctor: lina, day: 0, time: "10:30", duration: 30, reason: "Contr\xF4le composite 11" });
    const youcefWhitening = createGlobalTreatment({ patientId: patients.youcef, doctor: karim, procedure: procedures.whitening, startedDay: -8, diagnosis: "" });
    addProgress({ patientId: patients.youcef, treatmentId: youcefWhitening, doctor: karim, day: -8, notes: "Premi\xE8re s\xE9ance r\xE9alis\xE9e, teinte initiale document\xE9e.", statusAfter: "in_progress" });
    pay(patients.youcef, karim, youcefWhitening, 5e5, -8, "Acompte blanchiment");
    pay(patients.youcef, karim, youcefWhitening, 5e5, -2, "Deuxi\xE8me versement blanchiment");
    makeAppointment({ patientId: patients.youcef, doctor: karim, day: 0, time: "10:30", duration: 45, reason: "Deuxi\xE8me s\xE9ance de blanchiment", status: "confirmed" });
    const inesOrtho = createToothTreatment({ patientId: patients.ines, doctor: chief, procedure: procedures.orthodontic, toothCode: "13", startedDay: -40, diagnosis: "Encombrement ant\xE9rieur l\xE9ger" });
    addProgress({ patientId: patients.ines, treatmentId: inesOrtho, doctor: chief, day: -35, notes: "Bracket pos\xE9 et arc initial install\xE9.", statusAfter: "in_progress" });
    pay(patients.ines, chief, inesOrtho, 3e5, -35, "Acompte orthodontie");
    makeAppointment({ patientId: patients.ines, doctor: chief, day: 0, time: "15:00", duration: 30, reason: "Activation orthodontique", status: "confirmed" });
    const lynaBridge = createToothTreatment({ patientId: patients.lyna, doctor: lina, procedure: procedures.bridge, toothCode: "24", startedDay: -55, diagnosis: "\xC9dentement secteur 24" });
    const lynaPastAppointment = makeAppointment({ patientId: patients.lyna, doctor: lina, day: -14, time: "16:00", duration: 60, reason: "Pose bridge secteur 24", status: "confirmed" });
    addProgress({ patientId: patients.lyna, treatmentId: lynaBridge, doctor: lina, day: -14, notes: "Bridge essay\xE9, ajust\xE9 puis scell\xE9.", statusAfter: "completed", appointmentId: lynaPastAppointment });
    pay(patients.lyna, lina, lynaBridge, 1e6, -50, "Acompte bridge");
    pay(patients.lyna, lina, lynaBridge, 1e6, -30, "Deuxi\xE8me versement bridge");
    pay(patients.lyna, lina, lynaBridge, 15e5, -14, "Solde bridge");
    makeAppointment({ patientId: patients.lyna, doctor: lina, day: 0, time: "16:00", duration: 30, reason: "Contr\xF4le du bridge 24" });
    const sofiaVeneer = createToothTreatment({ patientId: patients.sofia, doctor: karim, procedure: procedures.veneer, toothCode: "21", startedDay: -6, diagnosis: "Dyschromie de 21" });
    addProgress({ patientId: patients.sofia, treatmentId: sofiaVeneer, doctor: karim, day: -6, notes: "Pr\xE9paration minimale et empreinte r\xE9alis\xE9es.", statusAfter: "in_progress" });
    makeAppointment({ patientId: patients.sofia, doctor: karim, day: 0, time: "16:00", duration: 45, reason: "Essayage facette 21" });
    makeAppointment({ patientId: patients.amina, doctor: chief, day: 0, time: "11:00", duration: 30, reason: "Douleur molaire", status: "missed" });
    makeAppointment({ patientId: patients.mehdi, doctor: lina, day: 0, time: "13:30", duration: 30, reason: "Consultation", status: "cancelled" });
    makeAppointment({ patientId: patients.farid, doctor: chief, day: 1, time: "09:00", duration: 30, reason: "Bilan dentaire", status: "confirmed" });
    makeAppointment({ patientId: patients.karimPatient, doctor: lina, day: 1, time: "09:00", duration: 30, reason: "Sensibilit\xE9 au froid" });
    makeAppointment({ patientId: patients.sofia, doctor: karim, day: 2, time: "14:15", duration: 45, reason: "Pose facette 21", status: "confirmed" });
    database.saveAppointment({
      doctorId: karim.id,
      patientId: null,
      guestFirstName: "Riad",
      guestLastName: "Kaci",
      guestPhone: "0550 00 00 14",
      startAt: at(0, "14:00"),
      durationMinutes: 30,
      reason: "",
      notes: "Premier contact \u2014 compl\xE9ter le dossier \xE0 l\u2019arriv\xE9e."
    }, assistant);
    database.checkpoint();
    const allPatients = database.listPatients("", false, chief);
    const payments = database.getPaymentHistory(chief);
    const appointments = database.listAppointments(
      `${localDate(-120)}T00:00`,
      `${localDate(30)}T23:59`,
      chief
    );
    const dashboard = database.dashboard(chief);
    process.stdout.write(`${JSON.stringify({
      ok: true,
      dataDirectory,
      recoveryArchive: archiveDirectory,
      preservedClinic: database.getSettings().clinicName,
      preservedChief: chief.displayName,
      demoPassword: DEMO_PASSWORD,
      demoAccounts: [lina.displayName, karim.displayName, assistant.displayName],
      counts: {
        users: database.listUsers().length,
        patients: allPatients.length,
        incompletePatients: allPatients.filter((item) => item.isIncomplete).length,
        appointments: appointments.length,
        todayAppointments: dashboard.appointments.length,
        payments: payments.payments.length,
        procedures: database.listProcedures().length
      }
    }, null, 2)}
`);
  } finally {
    database.close();
  }
}
import_electron2.app.whenReady().then(seed).then(() => import_electron2.app.quit()).catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack || error.message : String(error)}
`);
  import_electron2.app.exit(1);
});
