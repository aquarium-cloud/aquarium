use crate::{App, auth::Actor, error::Result};
use aquarium_core::{limits::*, model::*};
use aquarium_db::projects;
use axum::{
    Json, Router,
    extract::{Path, Query, State},
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::json;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/workspace", get(workspace))
        .route("/projects/{id}", post(update))
        .route(
            "/catalog",
            get(async || {
                Json(json!({
                    "catalog":{"server":Kind::Server.service(),"database":Kind::Database.service(),
                      "storage":Kind::Storage.service(),"app":Kind::App.service()},
                    "defaults":INITIAL,"maximum":MAX
                }))
            }),
        )
}

#[derive(Deserialize)]
struct Selection {
    project: Option<String>,
}

async fn workspace(
    State(app): State<App>,
    actor: Actor,
    Query(q): Query<Selection>,
) -> Result<Json<Workspace>> {
    Ok(Json(
        projects::workspace(&app.db, &actor.id, q.project.as_deref()).await?,
    ))
}

async fn update(
    State(app): State<App>,
    actor: Actor,
    Path(pid): Path<String>,
    Json(cmd): Json<Command>,
) -> Result<Json<Workspace>> {
    Ok(Json(projects::update(&app.db, &actor.id, pid, cmd).await?))
}
