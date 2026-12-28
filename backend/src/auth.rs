use crate::{App, DAY, error::*, mail, now};
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::SaltString};
use axum::{
    Json, Router,
    extract::{FromRequestParts, State},
    http::{header, request::Parts},
    routing::post,
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use rand_core::{OsRng, RngCore};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use tokio::sync::Semaphore;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/auth/sign-in/email", post(login))
        .route("/auth/sign-out", post(logout))
        .route("/auth/update-user", post(update))
        .route("/auth/change-password", post(change))
        .route("/auth/request-password-reset", post(request_reset))
        .route("/auth/reset-password", post(reset))
}

pub fn token() -> String {
    let mut bytes = [0; 32];
    OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}
pub fn digest(value: &str) -> Vec<u8> {
    Sha256::digest(value).to_vec()
}
pub fn email(value: &str) -> Result<String> {
    let email = value.trim().to_lowercase();
    if email.len() > 254 || email.parse::<lettre::Address>().is_err() {
        return Err(bad("Проверьте адрес электронной почты."));
    }
    Ok(email)
}
pub fn username(s: &str) -> Result<&str> {
    let name = s.trim();
    if name.is_empty() || name.chars().count() > 60 {
        return Err(bad("Проверьте имя."));
    }
    Ok(name)
}

// Bound both Argon2 memory and blocking workers even under concurrent login attempts.
async fn password_work<T: Send + 'static>(
    work: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    static SLOTS: Semaphore = Semaphore::const_new(4);
    let slot = SLOTS.try_acquire().map_err(|_| busy())?;
    tokio::task::spawn_blocking(move || {
        let _slot = slot;
        work()
    })
    .await
    .map_err(|_| internal())?
}
pub async fn hash(password: String) -> Result<String> {
    if !(8..=128).contains(&password.chars().count()) {
        return Err(bad("Пароль должен содержать от 8 до 128 символов."));
    }
    password_work(move || {
        Argon2::default()
            .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
            .map(|x| x.to_string())
            .map_err(|_| internal())
    })
    .await
}
async fn verify(password: String, encoded: String) -> Result<()> {
    password_work(move || {
        let parsed = PasswordHash::new(&encoded).map_err(|_| internal())?;
        Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .map_err(|_| bad("Неверная почта или пароль."))
    })
    .await
}

pub struct Actor {
    pub id: String,
    pub owner: bool,
    key: Vec<u8>,
}
impl FromRequestParts<App> for Actor {
    type Rejection = Error;
    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self> {
        let raw = parts
            .headers
            .get(header::COOKIE)
            .and_then(|v| v.to_str().ok())
            .and_then(|s| {
                s.split(';')
                    .find_map(|part| part.trim().strip_prefix("aquasphere="))
            })
            .ok_or_else(unauthorized)?;
        let key = digest(raw);
        let (id,owner)=sqlx::query_as("SELECT user_id,owner FROM sessions JOIN users ON user_id=users.id WHERE digest=? AND expires_at>?")
            .bind(&key).bind(now()).fetch_optional(&app.db).await?.ok_or_else(unauthorized)?;
        Ok(Self { id, owner, key })
    }
}
fn cookie(app: &App, raw: &str, remember: bool) -> [(header::HeaderName, String); 1] {
    let age = if raw.is_empty() {
        "; Max-Age=0"
    } else if remember {
        "; Max-Age=604800"
    } else {
        ""
    };
    let secure = if app.origin.starts_with("https://") {
        "; Secure"
    } else {
        ""
    };
    [(
        header::SET_COOKIE,
        format!("aquasphere={raw}; Path=/{age}; HttpOnly; SameSite=Lax{secure}"),
    )]
}
#[derive(Deserialize)]
struct Login {
    email: String,
    password: String,
    #[serde(rename = "rememberMe")]
    remember: Option<bool>,
}
async fn login(
    State(app): State<App>,
    Json(c): Json<Login>,
) -> Result<impl axum::response::IntoResponse> {
    let account =
        sqlx::query_as::<_, (String, String)>("SELECT id,password FROM users WHERE email=?")
            .bind(email(&c.email)?)
            .fetch_optional(&app.db)
            .await?;
    let (uid, encoded) = account.unwrap_or_else(|| (String::new(), app.dummy.clone()));
    verify(c.password, encoded.clone()).await?;
    let raw = token();
    let mut tx = app.db.begin_with("BEGIN IMMEDIATE").await?;
    sqlx::query("DELETE FROM sessions WHERE expires_at<=?")
        .bind(now())
        .execute(&mut *tx)
        .await?;
    if sqlx::query("INSERT INTO sessions(digest,user_id,expires_at) SELECT ?,id,? FROM users WHERE id=? AND password=?")
        .bind(digest(&raw)).bind(now()+7*DAY).bind(uid).bind(encoded).execute(&mut *tx).await?.rows_affected()!=1 {
        return Err(unauthorized());
    }
    tx.commit().await?;
    Ok((
        cookie(&app, &raw, c.remember.unwrap_or(true)),
        Json(json!({"ok":true})),
    ))
}
async fn logout(State(app): State<App>, actor: Actor) -> Result<impl axum::response::IntoResponse> {
    sqlx::query("DELETE FROM sessions WHERE digest=?")
        .bind(actor.key)
        .execute(&app.db)
        .await?;
    Ok((cookie(&app, "", false), Json(json!({"ok":true}))))
}
#[derive(Deserialize)]
struct Update {
    name: String,
}
async fn update(
    State(app): State<App>,
    actor: Actor,
    Json(c): Json<Update>,
) -> Result<Json<Value>> {
    sqlx::query("UPDATE users SET name=? WHERE id=?")
        .bind(username(&c.name)?)
        .bind(actor.id)
        .execute(&app.db)
        .await?;
    Ok(Json(json!({"ok":true})))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Change {
    current_password: String,
    new_password: String,
}
async fn change(
    State(app): State<App>,
    actor: Actor,
    Json(c): Json<Change>,
) -> Result<Json<Value>> {
    let old: String = sqlx::query_scalar("SELECT password FROM users WHERE id=?")
        .bind(&actor.id)
        .fetch_one(&app.db)
        .await?;
    verify(c.current_password, old.clone()).await?;
    let next = hash(c.new_password).await?;
    let mut tx = app.db.begin_with("BEGIN IMMEDIATE").await?;
    if sqlx::query("UPDATE users SET password=? WHERE id=? AND password=?")
        .bind(next)
        .bind(&actor.id)
        .bind(old)
        .execute(&mut *tx)
        .await?
        .rows_affected()
        != 1
    {
        return Err(unauthorized());
    }
    sqlx::query("DELETE FROM sessions WHERE user_id=? AND digest!=?")
        .bind(&actor.id)
        .bind(actor.key)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM password_resets WHERE user_id=?")
        .bind(actor.id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Json(json!({"ok":true})))
}

#[derive(Deserialize)]
struct Recovery {
    email: String,
}
async fn request_reset(State(app): State<App>, Json(c): Json<Recovery>) -> Result<Json<Value>> {
    let address = email(&c.email)?;
    if app.mail.delivery() == "disabled" {
        return Err(bad("Восстановление пароля недоступно."));
    }
    let raw = token();
    let uid=sqlx::query_scalar::<_,String>("INSERT OR REPLACE INTO password_resets(digest,user_id,expires_at) SELECT ?,id,? FROM users WHERE email=? RETURNING user_id")
        .bind(digest(&raw)).bind(now()+30*60_000).bind(&address).fetch_optional(&app.db).await?;
    if let Some(uid) = uid {
        mail::send(&app, uid, address, raw).await?;
    }
    Ok(Json(json!({"ok":true})))
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Reset {
    token: String,
    new_password: String,
}
async fn reset(State(app): State<App>, Json(c): Json<Reset>) -> Result<Json<Value>> {
    let key = digest(&c.token);
    let invalid = || bad("Ссылка недействительна или уже использована.");
    if sqlx::query("SELECT 1 FROM password_resets WHERE digest=? AND expires_at>?")
        .bind(&key)
        .bind(now())
        .fetch_optional(&app.db)
        .await?
        .is_none()
    {
        return Err(invalid());
    }
    let next = hash(c.new_password).await?;
    let mut tx = app.db.begin_with("BEGIN IMMEDIATE").await?;
    let uid: String = sqlx::query_scalar(
        "DELETE FROM password_resets WHERE digest=? AND expires_at>? RETURNING user_id",
    )
    .bind(key)
    .bind(now())
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(invalid)?;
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
    Ok(Json(json!({"ok":true})))
}
