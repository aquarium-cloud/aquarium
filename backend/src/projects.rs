use crate::{App, auth::Actor, error::*, id, limits::*, model::*, now};
use axum::{
    Json, Router,
    extract::{Path, Query, State},
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::json;
use sqlx::{SqliteConnection, types::Json as DbJson};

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
    let mut tx = app.db.begin().await?;
    let state = load(&mut tx, &actor.id, q.project.as_deref()).await?;
    tx.commit().await?;
    Ok(Json(state))
}

async fn load(db: &mut SqliteConnection, uid: &str, pid: Option<&str>) -> Result<Workspace> {
    let projects =
        sqlx::query_as::<_, Project>("SELECT id,name FROM projects WHERE owner=? ORDER BY rowid")
            .bind(uid)
            .fetch_all(&mut *db)
            .await?;
    let project = projects
        .iter()
        .find(|p| pid.is_none_or(|key| key == p.id))
        .cloned()
        .ok_or_else(|| missing("Проект не найден."))?;
    let profile = sqlx::query_as("SELECT name,email,owner FROM users WHERE id=?")
        .bind(uid)
        .fetch_one(&mut *db)
        .await?;
    let DbJson(limits) = sqlx::query_scalar("SELECT limits FROM users WHERE id=?")
        .bind(uid)
        .fetch_one(&mut *db)
        .await?;
    let resources =
        sqlx::query_as("SELECT * FROM resources WHERE project_id=? ORDER BY rowid DESC")
            .bind(&project.id)
            .fetch_all(&mut *db)
            .await?;
    let events = sqlx::query_as("SELECT * FROM events WHERE project_id=? ORDER BY id DESC")
        .bind(&project.id)
        .fetch_all(&mut *db)
        .await?;
    Ok(Workspace {
        projects,
        project,
        profile,
        limits,
        resources,
        events,
        usage: usage(db, uid).await?,
    })
}

fn clean(value: &str) -> Result<&str> {
    let name = value.trim();
    if name.chars().count() > 40
        || !name.starts_with(char::is_alphanumeric)
        || !name
            .chars()
            .all(|c| c.is_alphanumeric() || " ._-".contains(c))
    {
        return Err(bad(
            "Введите до 40 символов. Начните с буквы или цифры, используйте пробел, точку, дефис или подчёркивание.",
        ));
    }
    Ok(name)
}

async fn record(
    db: &mut SqliteConnection,
    pid: &str,
    rid: Option<&str>,
    title: &str,
    description: &str,
) -> Result<()> {
    sqlx::query(
        "INSERT INTO events(project_id,resource_id,title,description,created_at) VALUES(?,?,?,?,?)",
    )
    .bind(pid)
    .bind(rid)
    .bind(title)
    .bind(description)
    .bind(now())
    .execute(db)
    .await?;
    Ok(())
}

async fn update(
    State(app): State<App>,
    actor: Actor,
    Path(mut pid): Path<String>,
    Json(cmd): Json<Command>,
) -> Result<Json<Workspace>> {
    // Validate the aggregate after applying the change, before releasing the SQLite write lock.
    let mut tx = app.db.begin_with("BEGIN IMMEDIATE").await?;
    let db = &mut *tx;
    let owned = sqlx::query_as::<_, Project>("SELECT id,name FROM projects WHERE owner=?")
        .bind(&actor.id)
        .fetch_all(&mut *db)
        .await?;
    let selected = owned
        .iter()
        .find(|p| p.id == pid)
        .ok_or_else(|| missing("Проект не найден."))?;
    use Command::*;
    match &cmd {
        AddProject { name } | RenameProject { name } => {
            let name = clean(name)?;
            let add = matches!(cmd, AddProject { .. });
            if owned.iter().any(|p| p.name == name && (add || p.id != pid)) {
                return Err(bad("Проект с таким именем уже есть."));
            }
            if add {
                if owned.len() >= 20 {
                    return Err(bad("В аккаунте может быть до 20 проектов."));
                }
                pid = id();
                sqlx::query("INSERT INTO projects(id,name,owner) VALUES(?,?,?)")
                    .bind(&pid)
                    .bind(name)
                    .bind(&actor.id)
                    .execute(&mut *db)
                    .await?;
            } else {
                sqlx::query("UPDATE projects SET name=? WHERE id=?")
                    .bind(name)
                    .bind(&pid)
                    .execute(&mut *db)
                    .await?;
                record(
                    db,
                    &pid,
                    None,
                    "Проект переименован",
                    &format!("{} → {name}", selected.name),
                )
                .await?;
            }
        }
        Read => {
            sqlx::query("UPDATE events SET unread=0 WHERE project_id=?")
                .bind(&pid)
                .execute(&mut *db)
                .await?;
        }
        _ => resource(db, &pid, &cmd).await?,
    }
    let state = load(db, &actor.id, Some(&pid)).await?;
    if let Some(keys) = state.usage.excess(state.limits) {
        return Err(conflict(&format!("Не хватает лимита: {keys}.")));
    }
    tx.commit().await?;
    Ok(Json(state))
}

async fn resource(db: &mut SqliteConnection, pid: &str, cmd: &Command) -> Result<()> {
    let rows = sqlx::query_as::<_, Resource>("SELECT * FROM resources WHERE project_id=?")
        .bind(pid)
        .fetch_all(&mut *db)
        .await?;
    let unique = |value: &str, except: &str| -> Result<String> {
        let name = clean(value)?;
        if rows
            .iter()
            .any(|r| r.id != except && r.name.to_lowercase() == name.to_lowercase())
        {
            return Err(bad("Ресурс с таким именем уже есть в этом проекте."));
        }
        Ok(name.into())
    };
    let find = |id: &str| {
        rows.iter()
            .find(|r| r.id == id)
            .ok_or_else(|| missing("Ресурс не найден."))
    };
    use Command::*;
    let (rid, title, description) = match cmd {
        Create { config: c } => {
            if rows.len() >= 100 {
                return Err(bad("В проекте может быть до 100 ресурсов."));
            }
            c.kind.plan(c.plan)?;
            if !c.kind.service().options.contains(&c.option.as_str()) {
                return Err(bad("Проверьте конфигурацию ресурса."));
            }
            let name = unique(&c.name, "")?;
            let rid = id();
            sqlx::query("INSERT INTO resources(id,project_id,name,kind,plan,option,address,created_at) VALUES(?,?,?,?,?,?,?,?)")
                .bind(&rid).bind(pid).bind(&name).bind(c.kind).bind(c.plan).bind(&c.option)
                .bind(format!("{}.msk.example",&rid[..8])).bind(now()).execute(&mut *db).await?;
            (rid, "Ресурс создан", name)
        }
        Rename { id, name } => {
            let r = find(id)?;
            let name = unique(name, id)?;
            sqlx::query("UPDATE resources SET name=? WHERE id=?")
                .bind(&name)
                .bind(id)
                .execute(&mut *db)
                .await?;
            (
                id.clone(),
                "Ресурс переименован",
                format!("{} → {name}", r.name),
            )
        }
        ChangePlan { id, plan } => {
            let r = find(id)?;
            if r.plan == *plan {
                return Ok(());
            }
            let spec = &r.kind.plan(*plan)?.spec;
            sqlx::query("UPDATE resources SET plan=? WHERE id=?")
                .bind(plan)
                .bind(id)
                .execute(&mut *db)
                .await?;
            (
                id.clone(),
                "Конфигурация изменена",
                format!("{} · {spec}", r.name),
            )
        }
        Start { id } | Stop { id } => {
            let r = find(id)?;
            let running = matches!(cmd, Start { .. });
            if r.running == running {
                return Ok(());
            }
            sqlx::query("UPDATE resources SET running=? WHERE id=?")
                .bind(running)
                .bind(id)
                .execute(&mut *db)
                .await?;
            (
                id.clone(),
                if running {
                    "Ресурс запущен"
                } else {
                    "Ресурс остановлен"
                },
                r.name.clone(),
            )
        }
        Delete { id } => {
            let r = find(id)?;
            sqlx::query("DELETE FROM resources WHERE id=?")
                .bind(id)
                .execute(&mut *db)
                .await?;
            (id.clone(), "Ресурс удалён", r.name.clone())
        }
        _ => return Err(bad("Неизвестная команда.")),
    };
    record(db, pid, Some(&rid), title, &description).await
}
