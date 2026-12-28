use crate::{Error, Error::*, Result, profile, usage};
use aquarium_core::{DAY, id, limits::Limits, model::*, now};
use sqlx::{Row, SqliteConnection, SqlitePool, sqlite::SqliteRow, types::Json};

pub async fn directory(pool: &SqlitePool) -> Result<Directory> {
    let mut tx = pool.begin().await?;
    let mut members = sqlx::query("SELECT id,name,email,owner,limits FROM users ORDER BY rowid")
        .try_map(|row: SqliteRow| {
            Ok(Member {
                id: row.try_get("id")?,
                profile: profile(&row)?,
                limits: row.try_get::<Json<Limits>, _>("limits")?.0,
                usage: Limits::default(),
            })
        })
        .fetch_all(&mut *tx)
        .await?;
    for member in &mut members {
        member.usage = usage(&mut tx, &member.id).await?;
    }
    let invitations=sqlx::query("SELECT id,email,expires_at,limits FROM invitations WHERE email IS NOT NULL AND expires_at>?")
        .bind(now())
        .try_map(|row: SqliteRow| Ok(Invitation {
            id: row.try_get("id")?,
            email: row.try_get("email")?,
            expires_at: row.try_get("expires_at")?,
            limits: row.try_get::<Json<Limits>, _>("limits")?.0,
        }))
        .fetch_all(&mut *tx).await?;
    tx.commit().await?;
    Ok(Directory {
        members,
        invitations,
    })
}

pub async fn set_limits(pool: &SqlitePool, uid: &str, limits: Limits) -> Result<()> {
    limits.validate()?;
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    if let Some(keys) = usage(&mut tx, uid).await?.excess(limits) {
        return Err(Conflict(format!("Уже занято больше: {keys}.")));
    }
    if sqlx::query("UPDATE users SET limits=? WHERE id=?")
        .bind(Json(limits))
        .bind(uid)
        .execute(&mut *tx)
        .await?
        .rows_affected()
        == 0
    {
        return Err(Missing("Пользователь не найден."));
    }
    tx.commit().await?;
    Ok(())
}

async fn issue(
    db: &mut SqliteConnection,
    address: Option<&str>,
    limits: Limits,
    key: Vec<u8>,
) -> Result<i64> {
    let expiry = now() + 7 * DAY;
    sqlx::query("INSERT INTO invitations(id,email,digest,limits,expires_at) VALUES(?,?,?,?,?)")
        .bind(id())
        .bind(address)
        .bind(key)
        .bind(Json(limits))
        .bind(expiry)
        .execute(db)
        .await?;
    Ok(expiry)
}

pub async fn bootstrap(pool: &SqlitePool, key: Vec<u8>) -> Result<()> {
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    if sqlx::query("SELECT 1 FROM users WHERE owner=1")
        .fetch_optional(&mut *tx)
        .await?
        .is_some()
    {
        return Err(Conflict("У этого хостинга уже есть владелец.".into()));
    }
    sqlx::query("DELETE FROM invitations WHERE email IS NULL")
        .execute(&mut *tx)
        .await?;
    issue(
        &mut tx,
        None,
        Limits {
            cpu: 16,
            ram: 32.,
            disk: 1000,
            count: 32,
        },
        key,
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn invite(pool: &SqlitePool, address: &str, limits: Limits, key: Vec<u8>) -> Result<i64> {
    limits.validate()?;
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    sqlx::query("DELETE FROM invitations WHERE expires_at<=?")
        .bind(now())
        .execute(&mut *tx)
        .await?;
    if sqlx::query(
        "SELECT 1 FROM users WHERE email=? UNION ALL SELECT 1 FROM invitations WHERE email=?",
    )
    .bind(address)
    .bind(address)
    .fetch_optional(&mut *tx)
    .await?
    .is_some()
    {
        return Err(Conflict(
            "Для этой почты уже есть приглашение или аккаунт.".into(),
        ));
    }
    let expiry = issue(&mut tx, Some(address), limits, key).await?;
    tx.commit().await?;
    Ok(expiry)
}

pub async fn revoke(pool: &SqlitePool, id: &str) -> Result<()> {
    if sqlx::query("DELETE FROM invitations WHERE id=? AND email IS NOT NULL")
        .bind(id)
        .execute(pool)
        .await?
        .rows_affected()
        == 0
    {
        return Err(Missing("Приглашение уже недоступно."));
    }
    Ok(())
}

fn invalid() -> Error {
    Forbidden("Ссылка не действует. Попросите владельца прислать новую.")
}
pub async fn preview(pool: &SqlitePool, key: &[u8]) -> Result<bool> {
    sqlx::query_scalar("SELECT email IS NULL FROM invitations WHERE digest=? AND expires_at>?")
        .bind(key)
        .bind(now())
        .fetch_optional(pool)
        .await?
        .ok_or_else(invalid)
}

pub async fn register(
    pool: &SqlitePool,
    key: Vec<u8>,
    name: &str,
    address: &str,
    password: String,
) -> Result<String> {
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let (bound, limits) = sqlx::query_as::<_, (Option<String>, String)>(
        "DELETE FROM invitations WHERE digest=? AND expires_at>? RETURNING email,limits",
    )
    .bind(key)
    .bind(now())
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(invalid)?;
    if bound.as_ref().is_some_and(|s| s != address) {
        return Err(Forbidden(
            "Проверьте почту. Приглашение оформлено для другого адреса.",
        ));
    }
    let uid = id();
    sqlx::query("INSERT INTO users(id,name,email,password,owner,limits) VALUES(?,?,?,?,?,?)")
        .bind(&uid)
        .bind(name)
        .bind(address)
        .bind(password)
        .bind(bound.is_none())
        .bind(limits)
        .execute(&mut *tx)
        .await?;
    sqlx::query("INSERT INTO projects(id,name,owner) VALUES(?,'Мой проект',?)")
        .bind(id())
        .bind(&uid)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(uid)
}
