use crate::{
    App,
    auth::{Actor, digest, email, hash, token, username},
    error::*,
};
use aquarium_core::{limits::Limits, model::Directory};
use aquarium_db::access;
use axum::{
    Json, Router,
    extract::{FromRequestParts, State},
    http::request::Parts,
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::{Value, json};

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
    Ok(Json(access::directory(&app.db).await?))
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
    access::set_limits(&app.db, &c.id, c.limits).await?;
    Ok(Json(json!({"ok":true})))
}

pub async fn bootstrap(app: &App) -> Result<String> {
    let raw = token();
    access::bootstrap(&app.db, digest(&raw)).await?;
    Ok(format!("{}/register#{raw}", app.origin))
}

#[derive(Deserialize)]
struct Invite {
    email: String,
    limits: Limits,
}
async fn invite(_: Owner, State(app): State<App>, Json(c): Json<Invite>) -> Result<Json<Value>> {
    let address = email(&c.email)?;
    let raw = token();
    let expiry = access::invite(&app.db, &address, c.limits, digest(&raw)).await?;
    Ok(Json(
        json!({"link":format!("{}/register#{raw}",app.origin),"expiresAt":expiry}),
    ))
}

#[derive(Deserialize)]
struct Revoke {
    id: String,
}
async fn revoke(_: Owner, State(app): State<App>, Json(c): Json<Revoke>) -> Result<Json<Value>> {
    access::revoke(&app.db, &c.id).await?;
    Ok(Json(json!({"ok":true})))
}
#[derive(Deserialize)]
struct Code {
    token: String,
}
async fn preview(State(app): State<App>, Json(c): Json<Code>) -> Result<Json<Value>> {
    let owner = access::preview(&app.db, &digest(&c.token)).await?;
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
    access::preview(&app.db, &key).await?;
    let password = hash(c.password).await?;
    let uid = access::register(&app.db, key, name, &address, password).await?;
    Ok(Json(json!({"id":uid})))
}
