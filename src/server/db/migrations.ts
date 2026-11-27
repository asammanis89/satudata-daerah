import type { Db, Dialect } from './types';

/**
 * Versioned schema migrations.
 *
 * Spacefast only migrates schemas for its "Zero" runtime, so a Functions worker owns its tables.
 * Each migration is written once and rendered for MySQL (production on Spacefast) or SQLite
 * (local development + tests) through the small column-type helper below.
 */
interface ColumnTypes {
  pk: string;
  fk: string;
  str: (length: number) => string;
  text: string;
  longText: string;
  date: string;
  dateTime: string;
  int: string;
  bool: string;
  tableSuffix: string;
}

function columnTypes(dialect: Dialect): ColumnTypes {
  if (dialect === 'mysql') {
    return {
      pk: 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY',
      fk: 'INT UNSIGNED',
      str: (length) => `VARCHAR(${length})`,
      text: 'TEXT',
      longText: 'LONGTEXT',
      date: 'DATE',
      dateTime: 'DATETIME',
      int: 'INT',
      bool: 'TINYINT(1)',
      tableSuffix: ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
    };
  }
  return {
    pk: 'INTEGER PRIMARY KEY AUTOINCREMENT',
    fk: 'INTEGER',
    str: () => 'TEXT',
    text: 'TEXT',
    longText: 'TEXT',
    date: 'TEXT',
    dateTime: 'TEXT',
    int: 'INTEGER',
    bool: 'INTEGER',
    tableSuffix: '',
  };
}

export interface Migration {
  version: string;
  statements: (t: ColumnTypes) => string[];
}

export const migrations: Migration[] = [
  {
    version: '2026_11_28_000001_create_topics_organizations',
    statements: (t) => [
      `CREATE TABLE topics (
        id ${t.pk},
        slug ${t.str(80)} NOT NULL,
        name ${t.str(80)} NOT NULL,
        description ${t.str(300)},
        icon ${t.str(40)} NOT NULL,
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_topics_slug UNIQUE (slug),
        CONSTRAINT uq_topics_name UNIQUE (name)
      )${t.tableSuffix}`,
      `CREATE TABLE organizations (
        id ${t.pk},
        slug ${t.str(150)} NOT NULL,
        name ${t.str(150)} NOT NULL,
        acronym ${t.str(15)} NOT NULL,
        description ${t.str(500)},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_org_slug UNIQUE (slug),
        CONSTRAINT uq_org_name UNIQUE (name),
        CONSTRAINT uq_org_acronym UNIQUE (acronym)
      )${t.tableSuffix}`,
    ],
  },
  {
    version: '2026_11_28_000002_create_users_sessions_rate_limits',
    statements: (t) => [
      `CREATE TABLE users (
        id ${t.pk},
        name ${t.str(100)} NOT NULL,
        email ${t.str(150)} NOT NULL,
        password_hash ${t.str(255)} NOT NULL,
        role ${t.str(20)} NOT NULL,
        organization_id ${t.fk},
        is_active ${t.bool} NOT NULL DEFAULT 1,
        last_login_at ${t.dateTime},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_users_email UNIQUE (email),
        CONSTRAINT fk_users_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_users_role ON users (role)`,
      `CREATE TABLE sessions (
        id ${t.str(64)} NOT NULL PRIMARY KEY,
        user_id ${t.fk} NOT NULL,
        expires_at ${t.dateTime} NOT NULL,
        ip_address ${t.str(45)},
        user_agent ${t.str(255)},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )${t.tableSuffix}`,
      `CREATE INDEX idx_sessions_user ON sessions (user_id)`,
      `CREATE TABLE rate_limits (
        id ${t.pk},
        throttle_key ${t.str(191)} NOT NULL,
        attempted_at ${t.dateTime} NOT NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_rate_limits_key ON rate_limits (throttle_key, attempted_at)`,
    ],
  },
  {
    version: '2026_11_28_000003_create_datasets',
    statements: (t) => [
      `CREATE TABLE datasets (
        id ${t.pk},
        slug ${t.str(220)} NOT NULL,
        title ${t.str(200)} NOT NULL,
        description ${t.text} NOT NULL,
        topic_id ${t.fk} NOT NULL,
        organization_id ${t.fk} NOT NULL,
        keywords ${t.str(300)} NOT NULL,
        license ${t.str(20)} NOT NULL,
        frequency ${t.str(20)} NOT NULL,
        temporal_start ${t.int} NOT NULL,
        temporal_end ${t.int} NOT NULL,
        spatial_coverage ${t.str(150)} NOT NULL,
        unit ${t.str(100)},
        source ${t.str(200)} NOT NULL,
        methodology ${t.text},
        status ${t.str(20)} NOT NULL,
        review_note ${t.text},
        published_version_id ${t.fk},
        published_at ${t.dateTime},
        download_count ${t.int} NOT NULL DEFAULT 0,
        view_count ${t.int} NOT NULL DEFAULT 0,
        created_by ${t.fk},
        created_at ${t.dateTime} NOT NULL,
        updated_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_datasets_slug UNIQUE (slug),
        CONSTRAINT fk_datasets_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE RESTRICT,
        CONSTRAINT fk_datasets_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
        CONSTRAINT fk_datasets_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_datasets_public ON datasets (published_version_id, published_at)`,
      `CREATE INDEX idx_datasets_status ON datasets (status)`,
      `CREATE INDEX idx_datasets_topic ON datasets (topic_id)`,
      `CREATE INDEX idx_datasets_org ON datasets (organization_id)`,
      `CREATE TABLE dataset_versions (
        id ${t.pk},
        dataset_id ${t.fk} NOT NULL,
        version_no ${t.int} NOT NULL,
        source_filename ${t.str(255)} NOT NULL,
        source_format ${t.str(10)} NOT NULL,
        row_count ${t.int} NOT NULL,
        column_count ${t.int} NOT NULL,
        columns_json ${t.text} NOT NULL,
        report_json ${t.text} NOT NULL,
        quality ${t.int} NOT NULL,
        status ${t.str(20)} NOT NULL,
        note ${t.text},
        created_by ${t.fk},
        reviewed_by ${t.fk},
        reviewed_at ${t.dateTime},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT uq_versions_no UNIQUE (dataset_id, version_no),
        CONSTRAINT fk_versions_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
        CONSTRAINT fk_versions_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
        CONSTRAINT fk_versions_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      // Row data in JSON chunks of CHUNK_ROWS rows: a 5,000-row table is 25 database rows.
      `CREATE TABLE dataset_chunks (
        version_id ${t.fk} NOT NULL,
        chunk_no ${t.int} NOT NULL,
        rows_json ${t.longText} NOT NULL,
        PRIMARY KEY (version_id, chunk_no),
        CONSTRAINT fk_chunks_version FOREIGN KEY (version_id) REFERENCES dataset_versions(id) ON DELETE CASCADE
      )${t.tableSuffix}`,
      `CREATE TABLE dataset_events (
        id ${t.pk},
        dataset_id ${t.fk} NOT NULL,
        user_id ${t.fk},
        action ${t.str(30)} NOT NULL,
        note ${t.text},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_events_dataset FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
        CONSTRAINT fk_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_events_dataset ON dataset_events (dataset_id, created_at)`,
    ],
  },
  {
    version: '2026_11_28_000004_create_activity_logs',
    statements: (t) => [
      `CREATE TABLE activity_logs (
        id ${t.pk},
        user_id ${t.fk},
        user_name ${t.str(150)},
        action ${t.str(30)} NOT NULL,
        subject_type ${t.str(50)},
        subject_id ${t.fk},
        description ${t.str(255)} NOT NULL,
        properties ${t.text},
        ip_address ${t.str(45)},
        user_agent ${t.str(255)},
        created_at ${t.dateTime} NOT NULL,
        CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )${t.tableSuffix}`,
      `CREATE INDEX idx_activity_created ON activity_logs (created_at)`,
      `CREATE INDEX idx_activity_subject ON activity_logs (subject_type, subject_id)`,
      `CREATE INDEX idx_activity_user ON activity_logs (user_id)`,
    ],
  },
];

const MIGRATIONS_TABLE = 'schema_migrations';

/** Applies every migration that has not run yet. Returns the versions applied in this call. */
export async function migrate(db: Db, dialect: Dialect): Promise<string[]> {
  const t = columnTypes(dialect);
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (version ${t.str(191)} NOT NULL PRIMARY KEY, applied_at ${t.dateTime} NOT NULL)${t.tableSuffix}`,
    )
    .run();
  const { results } = await db.prepare(`SELECT version FROM ${MIGRATIONS_TABLE}`).all<{ version: string }>();
  const applied = new Set(results.map((row) => row.version));
  const done: string[] = [];
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    for (const sql of migration.statements(t)) {
      await db.prepare(sql).run();
    }
    await db
      .prepare(`INSERT INTO ${MIGRATIONS_TABLE} (version, applied_at) VALUES (?, ?)`)
      .bind(migration.version, nowSql())
      .run();
    done.push(migration.version);
  }
  return done;
}

/** Current UTC time as `YYYY-MM-DD HH:MM:SS`, accepted by both MySQL DATETIME and SQLite TEXT. */
export function nowSql(date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}
