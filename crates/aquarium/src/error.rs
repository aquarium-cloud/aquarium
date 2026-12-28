use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde_json::json;

pub type Result<T> = std::result::Result<T, Error>;

#[derive(Debug)]
pub struct Error(pub StatusCode, pub String);

pub fn bad(msg: &str) -> Error {
    Error(StatusCode::BAD_REQUEST, msg.into())
}
pub fn forbidden(msg: &str) -> Error {
    Error(StatusCode::FORBIDDEN, msg.into())
}
pub fn missing(msg: &str) -> Error {
    Error(StatusCode::NOT_FOUND, msg.into())
}
pub fn unauthorized() -> Error {
    Error(StatusCode::UNAUTHORIZED, "Войдите в аккаунт.".into())
}
pub fn busy() -> Error {
    Error(
        StatusCode::TOO_MANY_REQUESTS,
        "Слишком много попыток. Попробуйте через минуту.".into(),
    )
}
pub fn internal() -> Error {
    Error(
        StatusCode::INTERNAL_SERVER_ERROR,
        "Не удалось выполнить операцию.".into(),
    )
}

impl From<aquarium_db::Error> for Error {
    fn from(err: aquarium_db::Error) -> Self {
        use aquarium_db::Error::*;
        match err {
            Invalid(msg) => bad(msg),
            Forbidden(msg) => forbidden(msg),
            Missing(msg) => missing(msg),
            Conflict(msg) => Error(StatusCode::CONFLICT, msg),
            Unauthorized => unauthorized(),
            Database(err) => {
                tracing::error!(%err, "SQLite");
                internal()
            }
        }
    }
}
impl IntoResponse for Error {
    fn into_response(self) -> Response {
        (self.0, Json(json!({"message":self.1}))).into_response()
    }
}
