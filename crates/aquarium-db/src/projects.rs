use crate::{Error::*, Result, profile, usage};
use aquarium_core::{id, limits::Kind, model::*, now};
use sqlx::{
    Row, SqliteConnection, SqlitePool,
    types::{Json, Text},
};

pub async fn workspace(pool: &SqlitePool, uid: &str, pid: Option<&str>) -> Result<Workspace> {
    let mut tx = pool.begin().await?;
    let state = load(&mut tx, uid, pid).await?;
    tx.commit().await?;
    Ok(state)
}

async fn projects(db: &mut SqliteConnection, uid: &str) -> sqlx::Result<Vec<Project>> {
    sqlx::query("SELECT id,name FROM projects WHERE owner=? ORDER BY rowid")
        .bind(uid)
        .try_map(|row| {
            Ok(Project {
                id: row.try_get("id")?,
                name: row.try_get("name")?,
            })
        })
        .fetch_all(db)
        .await
}

async fn resources(db: &mut SqliteConnection, pid: &str) -> sqlx::Result<Vec<Resource>> {
    sqlx::query("SELECT * FROM resources WHERE project_id=? ORDER BY rowid DESC")
        .bind(pid)
        .try_map(|row| {
            Ok(Resource {
                id: row.try_get("id")?,
                name: row.try_get("name")?,
                kind: row.try_get::<Text<Kind>, _>("kind")?.0,
                plan: row.try_get("plan")?,
                option: row.try_get("option")?,
                address: row.try_get("address")?,
                running: row.try_get("running")?,
                created_at: row.try_get("created_at")?,
            })
        })
        .fetch_all(db)
        .await
}

async fn load(db: &mut SqliteConnection, uid: &str, pid: Option<&str>) -> Result<Workspace> {
    let projects = projects(db, uid).await?;
    let project = projects
        .iter()
        .find(|p| pid.is_none_or(|key| key == p.id))
        .cloned()
        .ok_or(Missing("Проект не найден."))?;
    let (profile, Json(limits)) =
        sqlx::query("SELECT name,email,owner,limits FROM users WHERE id=?")
            .bind(uid)
            .try_map(|row| Ok((profile(&row)?, row.try_get("limits")?)))
            .fetch_one(&mut *db)
            .await?;
    let resources = resources(db, &project.id).await?;
    let events = sqlx::query("SELECT * FROM events WHERE project_id=? ORDER BY id DESC")
        .bind(&project.id)
        .try_map(|row| {
            Ok(EventItem {
                id: row.try_get("id")?,
                resource_id: row.try_get("resource_id")?,
                title: row.try_get("title")?,
                description: row.try_get("description")?,
                created_at: row.try_get("created_at")?,
                unread: row.try_get("unread")?,
            })
        })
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
        return Err(Invalid(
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

pub async fn update(
    pool: &SqlitePool,
    uid: &str,
    mut pid: String,
    cmd: Command,
) -> Result<Workspace> {
    // Validate the aggregate after applying the change, before releasing the SQLite write lock.
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let db = &mut *tx;
    let owned = projects(db, uid).await?;
    let selected = owned
        .iter()
        .find(|p| p.id == pid)
        .ok_or(Missing("Проект не найден."))?;
    use Command::*;
    match &cmd {
        AddProject { name } | RenameProject { name } => {
            let name = clean(name)?;
            let add = matches!(cmd, AddProject { .. });
            if owned.iter().any(|p| p.name == name && (add || p.id != pid)) {
                return Err(Invalid("Проект с таким именем уже есть."));
            }
            if add {
                if owned.len() >= 20 {
                    return Err(Invalid("В аккаунте может быть до 20 проектов."));
                }
                pid = id();
                sqlx::query("INSERT INTO projects(id,name,owner) VALUES(?,?,?)")
                    .bind(&pid)
                    .bind(name)
                    .bind(uid)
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
    let state = load(db, uid, Some(&pid)).await?;
    if let Some(keys) = state.usage.excess(state.limits) {
        return Err(Conflict(format!("Не хватает лимита: {keys}.")));
    }
    tx.commit().await?;
    Ok(state)
}

async fn resource(db: &mut SqliteConnection, pid: &str, cmd: &Command) -> Result<()> {
    let rows = resources(db, pid).await?;
    let unique = |value: &str, except: &str| -> Result<String> {
        let name = clean(value)?;
        if rows
            .iter()
            .any(|r| r.id != except && r.name.to_lowercase() == name.to_lowercase())
        {
            return Err(Invalid("Ресурс с таким именем уже есть в этом проекте."));
        }
        Ok(name.into())
    };
    let find = |id: &str| {
        rows.iter()
            .find(|r| r.id == id)
            .ok_or(Missing("Ресурс не найден."))
    };
    use Command::*;
    let (rid, title, description) = match cmd {
        Create { config: c } => {
            if rows.len() >= 100 {
                return Err(Invalid("В проекте может быть до 100 ресурсов."));
            }
            c.kind.plan(c.plan)?;
            if !c.kind.service().options.contains(&c.option.as_str()) {
                return Err(Invalid("Проверьте конфигурацию ресурса."));
            }
            let name = unique(&c.name, "")?;
            let rid = id();
            sqlx::query("INSERT INTO resources(id,project_id,name,kind,plan,option,address,created_at) VALUES(?,?,?,?,?,?,?,?)")
                .bind(&rid).bind(pid).bind(&name).bind(Text(c.kind)).bind(c.plan).bind(&c.option)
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
        _ => return Err(Invalid("Неизвестная команда.")),
    };
    record(db, pid, Some(&rid), title, &description).await
}
