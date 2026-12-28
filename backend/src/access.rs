use crate::{
    App, DAY,
    auth::{Actor, digest, email, hash, token, username},
    error::*,
    id,
    limits::*,
    model::*,
    now,
};
use axum::{
    Json, Router,
    extract::{FromRequestParts, State},
    http::request::Parts,
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::{SqliteConnection, types::Json as DbJson};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/access", get(directory))
        .route("/access/invite", post(invite))
        .route("/access/limits", post(set_limits))
        .route("/access/revoke", post(revoke))
        .route("/invitation", post(preview))
        .route("/register", post(register))
}
struct Owner;
impl FromRequestParts<App> for Owner {
    type Rejection = Error;
    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self> {
        let actor = Actor::from_request_parts(parts, app).await?;
        if !actor.owner {
            return Err(forbidden("Доступно только владельцу."));
        }
        Ok(Self)
    }
}

async fn directory(_: Owner, State(app): State<App>) -> Result<Json<Directory>> {
    let mut tx = app.db.begin().await?;
    let mut members =
        sqlx::query_as::<_, Member>("SELECT id,name,email,owner,limits FROM users ORDER BY rowid")
            .fetch_all(&mut *tx)
            .await?;
    for member in &mut members {
        member.usage = usage(&mut tx, &member.id).await?;
    }
    let invitations=sqlx::query_as("SELECT id,email,expires_at,limits FROM invitations WHERE email IS NOT NULL AND expires_at>?")
        .bind(now()).fetch_all(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(Directory {
        members,
        invitations,
    }))
}

#[derive(Deserialize)]
struct Change {
    id: String,
    limits: Limits,
}
async fn set_limits(
    _: Owner,
    State(app): State<App>,
    Json(c): Json<Change>,
) -> Result<Json<Value>> {
    c.limits.validate()?;
    let mut tx = app.db.begin_with("BEGIN IMMEDIATE").await?;
    if let Some(keys) = usage(&mut tx, &c.id).await?.excess(c.limits) {
        return Err(conflict(&format!("Уже занято больше: {keys}.")));
    }
    if sqlx::query("UPDATE users SET limits=? WHERE id=?")
        .bind(DbJson(c.limits))
        .bind(c.id)
        .execute(&mut *tx)
        .await?
        .rows_affected()
        == 0
    {
        return Err(missing("Пользователь не найден."));
    }
    tx.commit().await?;
    Ok(Json(json!({"ok":true})))
}

async fn issue(
    db: &mut SqliteConnection,
    address: Option<&str>,
    limits: Limits,
) -> Result<(String, i64)> {
    let raw = token();
    let expiry = now() + 7 * DAY;
    sqlx::query("INSERT INTO invitations(id,email,digest,limits,expires_at) VALUES(?,?,?,?,?)")
        .bind(id())
        .bind(address)
        .bind(digest(&raw))
        .bind(DbJson(limits))
        .bind(expiry)
        .execute(db)
        .await?;
    Ok((raw, expiry))
}

pub async fn bootstrap(app: &App) -> Result<String> {
    let mut tx = app.db.begin_with("BEGIN IMMEDIATE").await?;
    if sqlx::query("SELECT 1 FROM users WHERE owner=1")
        .fetch_optional(&mut *tx)
        .await?
        .is_some()
    {
        return Err(conflict("У этого хостинга уже есть владелец."));
    }
    sqlx::query("DELETE FROM invitations WHERE email IS NULL")
        .execute(&mut *tx)
        .await?;
    let (raw, _) = issue(
        &mut tx,
        None,
        Limits {
            cpu: 16,
            ram: 32.,
            disk: 1000,
            count: 32,
        },
    )
    .await?;
    tx.commit().await?;
    Ok(format!("{}/register#{raw}", app.origin))
}
#[derive(Deserialize)]
struct Invite {
    email: String,
    limits: Limits,
}
async fn invite(_: Owner, State(app): State<App>, Json(c): Json<Invite>) -> Result<Json<Value>> {
    let address = email(&c.email)?;
    c.limits.validate()?;
    let mut tx = app.db.begin_with("BEGIN IMMEDIATE").await?;
    sqlx::query("DELETE FROM invitations WHERE expires_at<=?")
        .bind(now())
        .execute(&mut *tx)
        .await?;
    if sqlx::query(
        "SELECT 1 FROM users WHERE email=? UNION ALL SELECT 1 FROM invitations WHERE email=?",
    )
    .bind(&address)
    .bind(&address)
    .fetch_optional(&mut *tx)
    .await?
    .is_some()
    {
        return Err(conflict("Для этой почты уже есть приглашение или аккаунт."));
    }
    let (raw, expiry) = issue(&mut tx, Some(&address), c.limits).await?;
    tx.commit().await?;
    Ok(Json(
        json!({"link":format!("{}/register#{raw}",app.origin),"expiresAt":expiry}),
    ))
}

#[derive(Deserialize)]
struct Revoke {
    id: String,
}
async fn revoke(_: Owner, State(app): State<App>, Json(c): Json<Revoke>) -> Result<Json<Value>> {
    if sqlx::query("DELETE FROM invitations WHERE id=? AND email IS NOT NULL")
        .bind(c.id)
        .execute(&app.db)
        .await?
        .rows_affected()
        == 0
    {
        return Err(missing("Приглашение уже недоступно."));
    }
    Ok(Json(json!({"ok":true})))
}
#[derive(Deserialize)]
struct Code {
    token: String,
}
fn invalid() -> Error {
    forbidden("Ссылка не действует. Попросите владельца прислать новую.")
}
async fn preview(State(app): State<App>, Json(c): Json<Code>) -> Result<Json<Value>> {
    let owner = sqlx::query_scalar::<_, bool>(
        "SELECT email IS NULL FROM invitations WHERE digest=? AND expires_at>?",
    )
    .bind(digest(&c.token))
    .bind(now())
    .fetch_optional(&app.db)
    .await?
    .ok_or_else(invalid)?;
    Ok(Json(json!({"owner":owner})))
}

#[derive(Deserialize)]
struct Register {
    name: String,
    email: String,
    password: String,
    token: String,
}
async fn register(State(app): State<App>, Json(c): Json<Register>) -> Result<Json<Value>> {
    let address = email(&c.email)?;
    let name = username(&c.name)?;
    let key = digest(&c.token);
    if sqlx::query("SELECT 1 FROM invitations WHERE digest=? AND expires_at>?")
        .bind(&key)
        .bind(now())
        .fetch_optional(&app.db)
        .await?
        .is_none()
    {
        return Err(invalid());
    }
    let password = hash(c.password).await?;
    let mut tx = app.db.begin_with("BEGIN IMMEDIATE").await?;
    let (bound, limits) = sqlx::query_as::<_, (Option<String>, String)>(
        "DELETE FROM invitations WHERE digest=? AND expires_at>? RETURNING email,limits",
    )
    .bind(key)
    .bind(now())
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(invalid)?;
    if bound.as_ref().is_some_and(|s| s != &address) {
        return Err(forbidden(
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
    Ok(Json(json!({"id":uid})))
}
