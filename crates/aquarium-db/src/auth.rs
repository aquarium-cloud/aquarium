use crate::{Error::*, Result};
use aquarium_core::{DAY, now};
use sqlx::SqlitePool;

pub async fn session(pool: &SqlitePool, key: &[u8]) -> Result<(String, bool)> {
    sqlx::query_as("SELECT user_id,owner FROM sessions JOIN users ON user_id=users.id WHERE digest=? AND expires_at>?")
        .bind(key).bind(now()).fetch_optional(pool).await?.ok_or(Unauthorized)
}

pub async fn account(pool: &SqlitePool, email: &str) -> Result<Option<(String, String)>> {
    Ok(
        sqlx::query_as("SELECT id,password FROM users WHERE email=?")
            .bind(email)
            .fetch_optional(pool)
            .await?,
    )
}

pub async fn login(pool: &SqlitePool, uid: String, encoded: String, key: Vec<u8>) -> Result<()> {
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    sqlx::query("DELETE FROM sessions WHERE expires_at<=?")
        .bind(now())
        .execute(&mut *tx)
        .await?;
    if sqlx::query("INSERT INTO sessions(digest,user_id,expires_at) SELECT ?,id,? FROM users WHERE id=? AND password=?")
        .bind(key).bind(now()+7*DAY).bind(uid).bind(encoded).execute(&mut *tx).await?.rows_affected()!=1 {
        return Err(Unauthorized);
    }
    tx.commit().await?;
    Ok(())
}

pub async fn logout(pool: &SqlitePool, key: Vec<u8>) -> Result<()> {
    sqlx::query("DELETE FROM sessions WHERE digest=?")
        .bind(key)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn update_name(pool: &SqlitePool, uid: &str, name: &str) -> Result<()> {
    sqlx::query("UPDATE users SET name=? WHERE id=?")
        .bind(name)
        .bind(uid)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn password(pool: &SqlitePool, uid: &str) -> Result<String> {
    Ok(sqlx::query_scalar("SELECT password FROM users WHERE id=?")
        .bind(uid)
        .fetch_one(pool)
        .await?)
}

pub async fn change_password(
    pool: &SqlitePool,
    uid: &str,
    key: Vec<u8>,
    old: String,
    next: String,
) -> Result<()> {
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    if sqlx::query("UPDATE users SET password=? WHERE id=? AND password=?")
        .bind(next)
        .bind(uid)
        .bind(old)
        .execute(&mut *tx)
        .await?
        .rows_affected()
        != 1
    {
        return Err(Unauthorized);
    }
    sqlx::query("DELETE FROM sessions WHERE user_id=? AND digest!=?")
        .bind(uid)
        .bind(key)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM password_resets WHERE user_id=?")
        .bind(uid)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn request_reset(
    pool: &SqlitePool,
    address: &str,
    key: Vec<u8>,
) -> Result<Option<String>> {
    Ok(sqlx::query_scalar("INSERT OR REPLACE INTO password_resets(digest,user_id,expires_at) SELECT ?,id,? FROM users WHERE email=? RETURNING user_id")
        .bind(key).bind(now()+30*60_000).bind(address).fetch_optional(pool).await?)
}

const INVALID_RESET: crate::Error = Invalid("Ссылка недействительна или уже использована.");

pub async fn check_reset(pool: &SqlitePool, key: &[u8]) -> Result<()> {
    sqlx::query("SELECT 1 FROM password_resets WHERE digest=? AND expires_at>?")
        .bind(key)
        .bind(now())
        .fetch_optional(pool)
        .await?
        .ok_or(INVALID_RESET)?;
    Ok(())
}

pub async fn reset(pool: &SqlitePool, key: Vec<u8>, next: String) -> Result<()> {
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let uid: String = sqlx::query_scalar(
        "DELETE FROM password_resets WHERE digest=? AND expires_at>? RETURNING user_id",
    )
    .bind(key)
    .bind(now())
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(INVALID_RESET)?;
    sqlx::query("UPDATE users SET password=? WHERE id=?")
        .bind(next)
        .bind(&uid)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM sessions WHERE user_id=?")
        .bind(uid)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}
