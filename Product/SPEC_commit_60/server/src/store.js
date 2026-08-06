'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function hashAccessCode(accessCode = '') {
  return createHash('sha256').update(String(accessCode), 'utf8').digest('hex');
}

function accessCodeMatches(expectedHash, candidate = '') {
  const expected = Buffer.from(String(expectedHash), 'hex');
  const actual = Buffer.from(hashAccessCode(candidate), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

class ClassroomStore {
  constructor(filename = ':memory:') {
    if (filename !== ':memory:') {
      mkdirSync(dirname(filename), { recursive: true });
    }
    this.db = new DatabaseSync(filename);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    this.migrate();
  }

  migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS classes (
        id TEXT PRIMARY KEY,
        access_code_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
        created_at TEXT NOT NULL,
        ended_at TEXT,
        last_sequence INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS code_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
        sequence INTEGER NOT NULL,
        path TEXT NOT NULL,
        file_name TEXT,
        language_id TEXT,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (class_id, sequence)
      );

      CREATE TABLE IF NOT EXISTS transcripts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
        item_id TEXT NOT NULL,
        sequence INTEGER NOT NULL,
        elapsed_seconds REAL,
        text TEXT NOT NULL,
        is_final INTEGER NOT NULL CHECK (is_final = 1),
        speech_final INTEGER NOT NULL DEFAULT 0,
        words_json TEXT NOT NULL,
        code_version_id INTEGER REFERENCES code_versions(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        UNIQUE (class_id, item_id)
      );

      CREATE TABLE IF NOT EXISTS ai_explanations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
        code_version_id INTEGER REFERENCES code_versions(id) ON DELETE SET NULL,
        student_key TEXT,
        sequence INTEGER,
        content TEXT NOT NULL,
        profile_json TEXT,
        created_at TEXT NOT NULL
      );

      PRAGMA user_version = 1;
    `);

    this.queries = {
      getClass: this.db.prepare('SELECT * FROM classes WHERE id = ?'),
      insertClass: this.db.prepare(`
        INSERT INTO classes (id, access_code_hash, status, created_at, last_sequence)
        VALUES (?, ?, 'active', ?, 0)
      `),
      updateSequence: this.db.prepare(`
        UPDATE classes SET last_sequence = CASE WHEN last_sequence < ? THEN ? ELSE last_sequence END
        WHERE id = ?
      `),
      endClass: this.db.prepare(`
        UPDATE classes SET status = 'ended', ended_at = COALESCE(ended_at, ?)
        WHERE id = ? AND status != 'ended'
      `),
      insertCodeVersion: this.db.prepare(`
        INSERT INTO code_versions
          (class_id, sequence, path, file_name, language_id, content, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `),
      latestCodeVersion: this.db.prepare(`
        SELECT * FROM code_versions WHERE class_id = ? ORDER BY sequence DESC LIMIT 1
      `),
      insertTranscript: this.db.prepare(`
        INSERT OR IGNORE INTO transcripts
          (class_id, item_id, sequence, elapsed_seconds, text, is_final,
           speech_final, words_json, code_version_id, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
      `),
      transcriptCount: this.db.prepare('SELECT COUNT(*) AS count FROM transcripts WHERE class_id = ?')
    };
  }

  getClass(sessionId) {
    return this.queries.getClass.get(sessionId) || null;
  }

  ensureClass(sessionId, accessCode, now = new Date().toISOString()) {
    const existing = this.getClass(sessionId);
    if (existing) {
      if (!accessCodeMatches(existing.access_code_hash, accessCode)) {
        const error = new Error('invalid access code');
        error.code = 'INVALID_ACCESS_CODE';
        throw error;
      }
      return existing;
    }
    this.queries.insertClass.run(sessionId, hashAccessCode(accessCode), now);
    return this.getClass(sessionId);
  }

  updateSequence(sessionId, sequence) {
    this.queries.updateSequence.run(sequence, sequence, sessionId);
  }

  endClass(sessionId, now = new Date().toISOString()) {
    return Number(this.queries.endClass.run(now, sessionId).changes) > 0;
  }

  saveCodeVersion(event) {
    const result = this.queries.insertCodeVersion.run(
      event.sessionId,
      event.sequence,
      event.path,
      event.fileName || null,
      event.languageId || null,
      event.content,
      event.timestamp
    );
    return Number(result.lastInsertRowid);
  }

  latestCodeVersion(sessionId) {
    return this.queries.latestCodeVersion.get(sessionId) || null;
  }

  saveFinalTranscript(event, codeVersionId = null) {
    if (event.type !== 'transcript.final' || event.is_final !== true) {
      return false;
    }
    const result = this.queries.insertTranscript.run(
      event.sessionId,
      event.itemId,
      event.sequence,
      event.elapsedSeconds ?? null,
      event.text,
      event.speech_final ? 1 : 0,
      JSON.stringify(event.words || []),
      codeVersionId,
      event.timestamp
    );
    return Number(result.changes) > 0;
  }

  countTranscripts(sessionId) {
    return Number(this.queries.transcriptCount.get(sessionId).count);
  }

  close() {
    this.db.close();
  }
}

module.exports = {
  ClassroomStore,
  accessCodeMatches,
  hashAccessCode
};
