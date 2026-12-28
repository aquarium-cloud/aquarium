use super::*;
use axum::body::{Body, to_bytes};
use serde_json::Value;
use tower::ServiceExt;

async fn setup() -> App {
    Arc::new(StateData {
        db: connect(":memory:").await.unwrap(),
        origin: "http://localhost:8080".into(),
        data: PathBuf::new(),
        mail: Arc::new(mail::Mail::Disabled),
        dummy: String::new(),
        proxy: None,
        attempts: Mutex::default(),
    })
}
async fn post(app: &App, path: &str, data: Value, cookie: &str) -> (StatusCode, Value) {
    let req = Request::post(format!("/api/{path}"))
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::ORIGIN, &app.origin)
        .header(header::COOKIE, cookie)
        .body(Body::from(data.to_string()))
        .unwrap();
    let res = router(app.clone()).oneshot(req).await.unwrap();
    let status = res.status();
    let bytes = to_bytes(res.into_body(), 1_000_000).await.unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}
#[tokio::test]
async fn bootstrap_expires_and_is_single_use() {
    let app = setup().await;
    let stale = access::bootstrap(&app).await.unwrap();
    let link = access::bootstrap(&app).await.unwrap();
    let code = |s: &str| json!({"token":s.split('#').next_back().unwrap()});
    assert_eq!(post(&app, "invitation", code(&stale), "").await.0, 403);
    sqlx::query("UPDATE invitations SET expires_at=0")
        .execute(&app.db)
        .await
        .unwrap();
    assert_eq!(post(&app, "invitation", code(&link), "").await.0, 403);
    let link = access::bootstrap(&app).await.unwrap();
    let mut data = code(&link);
    data["email"] = json!("owner@example.org");
    data["password"] = json!("valid-password");
    data["name"] = json!("Анна");
    let (a, b) = tokio::join!(
        post(&app, "register", data.clone(), ""),
        post(&app, "register", data, "")
    );
    assert!(matches!(
        (a.0.as_u16(), b.0.as_u16()),
        (200, 403) | (403, 200)
    ));
    assert!(access::bootstrap(&app).await.is_err());
}

#[tokio::test]
async fn quota_rollback_and_isolation() {
    let app = setup().await;
    sqlx::query("INSERT INTO users VALUES('u','a@example.org','A','',1,?)")
        .bind(sqlx::types::Json(limits::INITIAL))
        .execute(&app.db)
        .await
        .unwrap();
    sqlx::query("INSERT INTO sessions VALUES(?,'u',?)")
        .bind(auth::digest("test"))
        .bind(now() + DAY)
        .execute(&app.db)
        .await
        .unwrap();
    sqlx::query("INSERT INTO projects VALUES('a','u','A'),('b','u','B')")
        .execute(&app.db)
        .await
        .unwrap();
    let cookie = "aquasphere=test";
    let create =
        json!({"type":"create","config":{"kind":"storage","plan":1,"name":"one","option":"S3"}});
    let (status, state) = post(&app, "projects/a", create.clone(), cookie).await;
    assert_eq!(status, 200, "{state}");
    let rid = &state["resources"][0]["id"];
    let stop = json!({"type":"stop","id":rid});
    assert_eq!(post(&app, "projects/b", stop.clone(), cookie).await.0, 404);
    assert_eq!(post(&app, "projects/a", stop, cookie).await.0, 200);
    let lower = json!({"id":"u","limits":{"cpu":4,"ram":8,"disk":99,"count":6}});
    assert_eq!(post(&app, "access/limits", lower, cookie).await.0, 409);
    assert_eq!(post(&app, "projects/b", create, cookie).await.0, 409);
    let (_, state) = post(&app, "projects/b", json!({"type":"read"}), cookie).await;
    assert_eq!(state["usage"]["disk"], 100);
    assert_eq!(state["events"], json!([]));
    assert_eq!(state["resources"], json!([]));
    let (_, state) = post(
        &app,
        "projects/a",
        json!({"type":"delete","id":rid}),
        cookie,
    )
    .await;
    assert_eq!(state["usage"]["disk"], 0);
    assert_eq!(state["events"][0]["title"], "Ресурс удалён");
}

#[test]
fn validate_fractional_ram_and_maxima() {
    let mut limits = limits::INITIAL;
    limits.ram = 0.5;
    assert!(limits.validate().is_ok());
    limits.ram = 0.1;
    assert!(limits.validate().is_err());
    limits.ram = 0.;
    limits.count = limits::MAX.count + 1;
    assert!(limits.validate().is_err());
}

#[tokio::test]
async fn unauthenticated_attempts_are_limited() {
    let app = setup().await;
    app.attempts
        .lock()
        .unwrap()
        .insert([127, 0, 0, 1].into(), (now() + 60_000, 60));
    assert_eq!(post(&app, "auth/sign-in/email", json!({}), "").await.0, 429);
}
