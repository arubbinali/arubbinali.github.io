//! Ordered, atomic upgrades for the per-user workspace database.
//!
//! Versions 0 through 5 predate a migration ledger. They are adopted as one
//! compatible baseline rather than guessing which optional tables each release
//! created. Future changes must add a new migration, never modify an applied one.

use rusqlite::{Connection, Transaction, TransactionBehavior};

pub const SCHEMA_VERSION: i64 = 6;
type Result<T> = std::result::Result<T, String>;

struct Migration {
    version: i64,
    name: &'static str,
    apply: fn(&Transaction<'_>) -> rusqlite::Result<()>,
}

const MIGRATIONS: &[Migration] = &[Migration {
    version: 6,
    name: "adopt_workspace_baseline_and_history_indexes",
    apply: workspace_baseline,
}];

fn version(db: &Connection) -> Result<i64> {
    db.pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(|error| error.to_string())
}

fn ensure_supported(version: i64) -> Result<()> {
    if version > SCHEMA_VERSION {
        return Err(
            "This workspace database was created by a newer app. Update the app before opening it."
                .into(),
        );
    }
    if version < 0 {
        return Err("This workspace database has an invalid schema version.".into());
    }
    Ok(())
}

pub fn migrate(db: &mut Connection) -> Result<()> {
    let current = version(db)?;
    ensure_supported(current)?;
    if current == SCHEMA_VERSION {
        return Ok(());
    }

    // Acquire the writer lock before inspecting the version again: another app
    // connection may have completed the same upgrade while this one waited.
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|error| format!("Could not begin workspace upgrade: {error}"))?;
    let current = version(&tx)?;
    ensure_supported(current)?;
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations(
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at INTEGER NOT NULL
        );",
    )
    .map_err(|error| error.to_string())?;

    for migration in MIGRATIONS.iter().filter(|step| step.version > current) {
        (migration.apply)(&tx).map_err(|error| {
            format!(
                "Workspace upgrade {} ({}) failed; no changes were saved: {error}",
                migration.version, migration.name
            )
        })?;
        tx.execute(
            "INSERT INTO schema_migrations(version,name,applied_at) VALUES(?1,?2,?3)",
            rusqlite::params![migration.version, migration.name, crate::model::now()],
        )
        .map_err(|error| error.to_string())?;
        // The ledger, DDL and version marker commit together. A failed upgrade
        // can be retried and cannot leave the old data claiming a newer schema.
        tx.pragma_update(None, "user_version", migration.version)
            .map_err(|error| error.to_string())?;
    }
    tx.commit()
        .map_err(|error| format!("Could not commit workspace upgrade: {error}"))
}

fn workspace_baseline(tx: &Transaction<'_>) -> rusqlite::Result<()> {
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS projects(path TEXT PRIMARY KEY,data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS ides(id TEXT PRIMARY KEY,data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS commands(project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,id TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project_path,id));
        CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,project_path TEXT,action TEXT NOT NULL,detail TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS work_sessions(id INTEGER PRIMARY KEY,project_path TEXT,app_id TEXT NOT NULL,app_name TEXT NOT NULL,executable_path TEXT NOT NULL,started_at INTEGER NOT NULL,ended_at INTEGER,goal TEXT NOT NULL DEFAULT '');
        CREATE TABLE IF NOT EXISTS context_capsules(id INTEGER PRIMARY KEY,project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,data TEXT NOT NULL,created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS workflows(project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE,id TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project_path,id));
        CREATE TABLE IF NOT EXISTS app_rules(app_id TEXT PRIMARY KEY,project_path TEXT NOT NULL REFERENCES projects(path) ON DELETE CASCADE);",
    )?;
    let columns = tx
        .prepare("PRAGMA table_info(work_sessions)")?
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    // Also repairs legacy databases whose old upgrader marked version 5 before
    // successfully adding this column. No existing values are replaced.
    if !columns.iter().any(|column| column == "goal") {
        tx.execute(
            "ALTER TABLE work_sessions ADD COLUMN goal TEXT NOT NULL DEFAULT ''",
            [],
        )?;
    }
    tx.execute_batch(
        "CREATE INDEX IF NOT EXISTS work_sessions_started ON work_sessions(started_at);
        CREATE INDEX IF NOT EXISTS work_sessions_active ON work_sessions(ended_at);
        CREATE INDEX IF NOT EXISTS capsules_project ON context_capsules(project_path,created_at DESC);
        CREATE INDEX IF NOT EXISTS activity_project_history ON activity(project_path,id DESC);
        CREATE INDEX IF NOT EXISTS sessions_project_history ON work_sessions(project_path,started_at DESC);
        CREATE INDEX IF NOT EXISTS sessions_active_app ON work_sessions(app_id,project_path) WHERE ended_at IS NULL;",
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scalar(db: &Connection, sql: &str) -> i64 {
        db.query_row(sql, [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn fresh_database_is_migrated_once_and_reopens_with_safe_connection_settings() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("workspace.db");
        for _ in 0..2 {
            let db = crate::database::connect(&path).unwrap();
            assert_eq!(version(&db).unwrap(), SCHEMA_VERSION);
            assert_eq!(scalar(&db, "SELECT count(*) FROM schema_migrations"), 1);
            assert_eq!(scalar(&db, "PRAGMA foreign_keys"), 1);
            assert_eq!(scalar(&db, "PRAGMA synchronous"), 2);
            assert_eq!(scalar(&db, "PRAGMA busy_timeout"), 5000);
            let journal: String = db
                .pragma_query_value(None, "journal_mode", |row| row.get(0))
                .unwrap();
            assert_eq!(journal, "wal");
            db.prepare("SELECT goal FROM work_sessions").unwrap();
            db.prepare("SELECT data FROM workflows").unwrap();
            db.prepare("SELECT project_path FROM app_rules").unwrap();
        }
    }

    #[test]
    fn every_legacy_version_preserves_existing_data_and_repairs_missing_goal() {
        for legacy_version in 0..=5 {
            let mut db = Connection::open_in_memory().unwrap();
            db.execute_batch(
                r#"CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
                CREATE TABLE projects(path TEXT PRIMARY KEY,data TEXT NOT NULL);
                CREATE TABLE work_sessions(id INTEGER PRIMARY KEY,project_path TEXT,app_id TEXT NOT NULL,app_name TEXT NOT NULL,executable_path TEXT NOT NULL,started_at INTEGER NOT NULL,ended_at INTEGER);
                CREATE TABLE activity(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,project_path TEXT,action TEXT NOT NULL,detail TEXT NOT NULL);
                INSERT INTO meta VALUES('settings','{"theme":"oled","recordActivity":false}');
                INSERT INTO projects VALUES('C:/work','{"notes":"Keep my project context"}');
                INSERT INTO work_sessions VALUES(12,'C:/work','code','Code','C:/code.exe',42,NULL);
                INSERT INTO activity VALUES(9,42,'C:/work','Opened project','Code');"#,
            )
            .unwrap();
            db.pragma_update(None, "user_version", legacy_version)
                .unwrap();
            migrate(&mut db).unwrap();
            assert_eq!(version(&db).unwrap(), SCHEMA_VERSION);
            let goal: String = db
                .query_row("SELECT goal FROM work_sessions WHERE id=12", [], |row| row.get(0))
                .unwrap();
            assert_eq!(goal, "");
            assert_eq!(scalar(&db, "SELECT started_at FROM work_sessions WHERE id=12"), 42);
            assert_eq!(scalar(&db, "SELECT count(*) FROM activity WHERE id=9"), 1);
            let project: String = db
                .query_row("SELECT data FROM projects", [], |row| row.get(0))
                .unwrap();
            assert_eq!(project, "{\"notes\":\"Keep my project context\"}");
            let settings: String = db
                .query_row("SELECT value FROM meta WHERE key='settings'", [], |row| row.get(0))
                .unwrap();
            assert_eq!(settings, "{\"theme\":\"oled\",\"recordActivity\":false}");
        }
    }

    #[test]
    fn upgrading_complete_v5_preserves_goals_and_project_children() {
        let mut db = Connection::open_in_memory().unwrap();
        let tx = db.transaction().unwrap();
        workspace_baseline(&tx).unwrap();
        tx.execute_batch(
            "INSERT INTO projects VALUES('project','{}');
            INSERT INTO commands VALUES('project','build','{}');
            INSERT INTO workflows VALUES('project','resume','{}');
            INSERT INTO context_capsules VALUES(7,'project','{}',42);
            INSERT INTO app_rules VALUES('code','project');
            INSERT INTO work_sessions VALUES(12,'project','code','Code','code.exe',42,NULL,'Keep this goal');
            PRAGMA user_version=5;",
        )
        .unwrap();
        tx.commit().unwrap();
        migrate(&mut db).unwrap();
        for table in ["commands", "workflows", "context_capsules", "app_rules"] {
            assert_eq!(scalar(&db, &format!("SELECT count(*) FROM {table}")), 1);
        }
        let goal: String = db
            .query_row("SELECT goal FROM work_sessions", [], |row| row.get(0))
            .unwrap();
        assert_eq!(goal, "Keep this goal");
    }

    #[test]
    fn failed_upgrade_rolls_back_schema_ledger_and_version_together() {
        let mut db = Connection::open_in_memory().unwrap();
        // A malformed legacy table forces a late failure while adding indexes.
        db.execute_batch(
            "CREATE TABLE activity(id INTEGER PRIMARY KEY,detail TEXT);
            INSERT INTO activity VALUES(2,'Do not lose this');
            PRAGMA user_version=2;",
        )
        .unwrap();
        assert!(migrate(&mut db).unwrap_err().contains("no changes were saved"));
        assert_eq!(version(&db).unwrap(), 2);
        assert_eq!(scalar(&db, "SELECT count(*) FROM activity WHERE id=2"), 1);
        assert_eq!(
            scalar(&db, "SELECT count(*) FROM sqlite_master WHERE name IN ('projects','schema_migrations')"),
            0
        );
        assert!(db.is_autocommit());
    }

    #[test]
    fn newer_database_is_rejected_without_schema_or_journal_changes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("newer.db");
        let db = Connection::open(&path).unwrap();
        db.execute_batch("CREATE TABLE future_data(value TEXT); INSERT INTO future_data VALUES('safe');")
            .unwrap();
        db.pragma_update(None, "user_version", SCHEMA_VERSION + 1).unwrap();
        drop(db);
        assert!(crate::database::connect(&path).unwrap_err().contains("newer app"));
        let db = Connection::open(&path).unwrap();
        assert_eq!(version(&db).unwrap(), SCHEMA_VERSION + 1);
        assert_eq!(scalar(&db, "SELECT count(*) FROM future_data"), 1);
        assert_eq!(scalar(&db, "SELECT count(*) FROM sqlite_master WHERE name='schema_migrations'"), 0);
        let journal: String = db
            .pragma_query_value(None, "journal_mode", |row| row.get(0))
            .unwrap();
        assert_eq!(journal, "delete");
    }
}
