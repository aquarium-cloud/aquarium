pub mod access;
pub mod auth;
pub mod projects;

use aquarium_core::{
    limits::{self, Kind, Limits},
    model::Profile,
};
pub use sqlx::SqlitePool;
use sqlx::{
    Row, SqliteConnection,
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteRow},
    types::Text,
};
use std::time::Duration;

type Result<T> = std::result::Result<T, Error>;

#[derive(Debug)]
pub enum Error {
    Invalid(&'static str),
    Forbidden(&'static str),
    Missing(&'static str),
    Conflict(String),
    Unauthorized,
    Database(sqlx::Error),
}

impl From<sqlx::Error> for Error {
    fn from(err: sqlx::Error) -> Self {
        Self::Database(err)
    }
}

impl From<&'static str> for Error {
    fn from(msg: &'static str) -> Self {
        Self::Invalid(msg)
    }
}

pub async fn connect(path: &str) -> std::result::Result<SqlitePool, Box<dyn std::error::Error>> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .foreign_keys(true)
        .busy_timeout(Duration::from_secs(5));
    let pool = SqlitePoolOptions::new()
        .max_connections(if path == ":memory:" { 1 } else { 5 })
        .connect_with(options)
        .await?;
    if sqlx::query("SELECT 1 FROM sqlite_master WHERE name='__drizzle_migrations' OR name='user'")
        .fetch_optional(&pool)
        .await?
        .is_some()
    {
        return Err("Legacy database detected. Use a new DATABASE_PATH.".into());
    }
    sqlx::migrate!().run(&pool).await?;
    Ok(pool)
}

fn profile(row: &SqliteRow) -> sqlx::Result<Profile> {
    Ok(Profile {
        name: row.try_get("name")?,
        email: row.try_get("email")?,
        owner: row.try_get("owner")?,
    })
}

async fn usage(db: &mut SqliteConnection, id: &str) -> Result<Limits> {
    let rows = sqlx::query_as::<_, (Text<Kind>, i32)>(
        "SELECT kind,plan FROM resources JOIN projects ON project_id=projects.id WHERE owner=?",
    )
    .bind(id)
    .fetch_all(db)
    .await?;
    Ok(limits::usage(
        rows.into_iter().map(|(Text(kind), plan)| (kind, plan)),
    )?)
}
