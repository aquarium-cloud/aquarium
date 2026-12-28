mod access;
mod auth;
mod error;
mod limits;
mod mail;
mod model;
mod projects;
#[cfg(test)]
mod tests;

use axum::{
    Json, Router,
    extract::{ConnectInfo, DefaultBodyLimit, Request, State},
    http::{HeaderValue, Method, StatusCode, Uri, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::get,
};
use serde_json::json;
use sqlx::{
    SqlitePool,
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions},
};
use std::{
    collections::HashMap,
    env,
    net::{IpAddr, SocketAddr},
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tower_http::{
    services::{ServeDir, ServeFile},
    set_header::SetResponseHeaderLayer,
};

const DAY: i64 = 86_400_000;
fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64
}
fn id() -> String {
    uuid::Uuid::new_v4().to_string()
}
type Failure = Box<dyn std::error::Error>;
type App = Arc<StateData>;
struct StateData {
    db: SqlitePool,
    origin: String,
    data: PathBuf,
    mail: Arc<mail::Mail>,
    dummy: String,
    proxy: Option<IpAddr>,
    attempts: Mutex<HashMap<IpAddr, (i64, u32)>>,
}
async fn connect(path: &str) -> Result<SqlitePool, Failure> {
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

async fn guard(State(app): State<App>, req: Request, next: Next) -> Response {
    if req.method() != Method::GET && req.method() != Method::HEAD {
        let origin = req
            .headers()
            .get(header::ORIGIN)
            .and_then(|v| v.to_str().ok());
        if origin != Some(&app.origin)
            && !(app.origin == "http://localhost:5173" && origin == Some("http://127.0.0.1:5173"))
        {
            return error::forbidden("Запрос с неизвестного сайта.").into_response();
        }
        let path = req.uri().path();
        if path.starts_with("/auth/") || matches!(path, "/invitation" | "/register") {
            let mut ip = req
                .extensions()
                .get::<ConnectInfo<SocketAddr>>()
                .map(|x| x.0.ip())
                .unwrap_or([127, 0, 0, 1].into());
            if app.proxy == Some(ip)
                && let Some(real) = req
                    .headers()
                    .get("x-real-ip")
                    .and_then(|v| v.to_str().ok()?.parse().ok())
            {
                ip = real;
            }
            let mut attempts = app.attempts.lock().unwrap();
            let now = now();
            if attempts.len() >= 4096 {
                attempts.retain(|_, (expiry, _)| *expiry > now);
            }
            if attempts.len() >= 4096 && !attempts.contains_key(&ip) {
                return error::busy().into_response();
            }
            let record = attempts.entry(ip).or_insert((now + 60_000, 0));
            if record.0 <= now {
                *record = (now + 60_000, 0);
            }
            record.1 += 1;
            if record.1 > 60 {
                return error::busy().into_response();
            }
        }
    }
    let res = next.run(req).await;
    if matches!(
        res.status(),
        StatusCode::UNPROCESSABLE_ENTITY | StatusCode::UNSUPPORTED_MEDIA_TYPE
    ) {
        return error::bad("Проверьте введённые данные.").into_response();
    }
    res
}
fn router(app: App) -> Router {
    let api = auth::routes()
        .merge(access::routes())
        .merge(projects::routes())
        .route(
            "/recovery",
            get(async |State(app): State<App>| Json(json!({"delivery":app.mail.delivery()}))),
        )
        .fallback(async || error::missing("Страница не найдена."))
        .layer(DefaultBodyLimit::max(16 * 1024))
        .layer(middleware::from_fn_with_state(app.clone(), guard))
        .layer(SetResponseHeaderLayer::overriding(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        ));
    Router::new()
        .nest("/api", api)
        .fallback_service(
            ServeDir::new("frontend/build").fallback(ServeFile::new("frontend/build/index.html")),
        )
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .with_state(app)
}

#[tokio::main]
async fn main() -> Result<(), Failure> {
    let cmd = env::args().nth(1);
    if cmd.as_deref() == Some("types") {
        print!("{}", model::bindings());
        return Ok(());
    }
    if !matches!(cmd.as_deref(), None | Some("owner")) {
        return Err("Usage: aquasphere [owner|types]".into());
    }
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt::init();
    let default_origin = if cmd.is_some() && cfg!(debug_assertions) {
        "http://localhost:5173"
    } else {
        "http://localhost:8080"
    };
    let origin = env::var("APP_URL")
        .unwrap_or_else(|_| default_origin.into())
        .trim_end_matches('/')
        .to_owned();
    let uri = origin.parse::<Uri>()?;
    let local = matches!(uri.host(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if !matches!(uri.scheme_str(), Some("http" | "https"))
        || uri.host().is_none()
        || uri.path() != "/"
        || uri.query().is_some()
        || origin.contains('@')
        || (!local && uri.scheme_str() != Some("https"))
    {
        return Err("APP_URL must be an HTTPS origin (HTTP allowed on localhost)".into());
    }
    let data = PathBuf::from(env::var("DATA_DIR").unwrap_or_else(|_| "data".into()));
    let mut dir = std::fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        dir.mode(0o700);
    }
    dir.recursive(true).create(&data)?;
    let path = env::var("DATABASE_PATH")
        .unwrap_or_else(|_| data.join("aquasphere.sqlite").to_string_lossy().into());
    let app = Arc::new(StateData {
        db: connect(&path).await?,
        origin,
        data,
        mail: Arc::new(mail::Mail::from_env(local)?),
        dummy: auth::hash(auth::token())
            .await
            .map_err(|_| "Argon2 unavailable")?,
        proxy: env::var("TRUSTED_PROXY_IP")
            .ok()
            .map(|s| s.parse())
            .transpose()?,
        attempts: Mutex::default(),
    });
    if cmd.is_some() {
        if path == ":memory:" {
            return Err("Owner setup requires persistent storage".into());
        }
        let link = access::bootstrap(&app).await.map_err(|e| e.1)?;
        let file = app.data.join("owner-link.txt");
        mail::private_file(&file, &format!("{link}\n"))?;
        println!("Ссылка владельца: {}", file.display());
        return Ok(());
    }
    let listener = tokio::net::TcpListener::bind(
        env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".into()),
    )
    .await?;
    tracing::info!("Aquasphere listening on {}", listener.local_addr()?);
    axum::serve(
        listener,
        router(app).into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async {
        let _ = tokio::signal::ctrl_c().await;
    })
    .await?;
    Ok(())
}
