pub mod limits;
pub mod model;

use std::time::{SystemTime, UNIX_EPOCH};

pub const DAY: i64 = 86_400_000;

pub fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64
}

pub fn id() -> String {
    uuid::Uuid::new_v4().to_string()
}
