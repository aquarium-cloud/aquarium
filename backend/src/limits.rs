use crate::error::*;
use serde::{Deserialize, Serialize};
use sqlx::SqliteConnection;
use ts_rs::TS;

#[derive(Clone, Copy, Default, Debug, Serialize, Deserialize, TS)]
pub struct Limits {
    pub cpu: u32,
    pub ram: f64,
    pub disk: u32,
    pub count: u32,
}

pub const MAX: Limits = Limits {
    cpu: 8192,
    ram: 16384.,
    disk: 1_000_000,
    count: 2000,
};
pub const INITIAL: Limits = Limits {
    cpu: 4,
    ram: 8.,
    disk: 100,
    count: 6,
};

impl Limits {
    pub fn validate(self) -> Result<()> {
        if self.ram < 0. || (self.ram * 2.).fract() != 0. || self.excess(MAX).is_some() {
            return Err(bad("Проверьте лимиты. Память указывается с шагом 0,5 ГБ."));
        }
        Ok(())
    }
    pub fn excess(self, max: Self) -> Option<String> {
        let mut keys = vec![];
        if self.cpu > max.cpu {
            keys.push("Процессор");
        }
        if self.ram > max.ram {
            keys.push("Память");
        }
        if self.disk > max.disk {
            keys.push("Диск и S3");
        }
        if self.count > max.count {
            keys.push("Ресурсы");
        }
        (!keys.is_empty()).then(|| keys.join(", "))
    }
}

#[derive(Clone, Copy, Serialize, Deserialize, sqlx::Type, TS)]
#[serde(rename_all = "lowercase")]
#[sqlx(rename_all = "lowercase")]
pub enum Kind {
    Server,
    Database,
    Storage,
    App,
}

#[derive(Serialize, TS)]
pub struct Plan {
    title: &'static str,
    pub spec: String,
    #[serde(flatten)]
    capacity: Limits,
}
#[derive(Serialize, TS)]
pub struct Service {
    title: &'static str,
    plural: &'static str,
    example: &'static str,
    pub options: &'static [&'static str],
    plans: [Plan; 3],
}

fn size(title: &'static str, cpu: u32, ram: f64, disk: u32) -> Plan {
    let mut parts = vec![];
    if cpu > 0 {
        parts.push(format!("{cpu} vCPU"));
    }
    if ram > 0. {
        parts.push(if ram == 0.5 {
            "512 МБ RAM".into()
        } else {
            format!("{ram} ГБ RAM")
        });
    }
    if disk > 0 {
        parts.push(format!("{disk} ГБ {}", if cpu > 0 { "SSD" } else { "S3" }));
    }
    Plan {
        title,
        spec: parts.join(" · "),
        capacity: Limits {
            cpu,
            ram,
            disk,
            count: 1,
        },
    }
}

impl Kind {
    pub fn service(self) -> &'static Service {
        use std::sync::LazyLock;
        static SERVICES: LazyLock<[Service; 4]> = LazyLock::new(|| {
            [
                Service {
                    title: "Облачный сервер",
                    plural: "Серверы",
                    example: "web-server",
                    options: &["Ubuntu 24.04", "Debian 13", "AlmaLinux 9"],
                    plans: [
                        size("S", 1, 2., 30),
                        size("M", 2, 4., 60),
                        size("L", 4, 8., 120),
                    ],
                },
                Service {
                    title: "База данных",
                    plural: "Базы данных",
                    example: "main-db",
                    options: &["PostgreSQL 17", "MySQL 8.4", "Redis 7"],
                    plans: [
                        size("S", 1, 1., 10),
                        size("M", 2, 2., 30),
                        size("L", 4, 4., 60),
                    ],
                },
                Service {
                    title: "S3-хранилище",
                    plural: "Хранилища S3",
                    example: "media-storage",
                    options: &["S3"],
                    plans: [
                        size("S", 0, 0., 50),
                        size("M", 0, 0., 100),
                        size("L", 0, 0., 500),
                    ],
                },
                Service {
                    title: "Приложение",
                    plural: "Приложения",
                    example: "frontend",
                    options: &["Bun 1.4", "Python 3.13", "Docker"],
                    plans: [
                        size("S", 1, 0.5, 0),
                        size("M", 1, 1., 0),
                        size("L", 2, 2., 0),
                    ],
                },
            ]
        });
        &SERVICES[self as usize]
    }
    pub fn plan(self, index: i32) -> Result<&'static Plan> {
        self.service()
            .plans
            .get(index as usize)
            .ok_or_else(|| bad("Проверьте конфигурацию ресурса."))
    }
}

pub async fn usage(db: &mut SqliteConnection, id: &str) -> Result<Limits> {
    let rows = sqlx::query_as::<_, (Kind, i32)>(
        "SELECT kind,plan FROM resources JOIN projects ON project_id=projects.id WHERE owner=?",
    )
    .bind(id)
    .fetch_all(db)
    .await?;
    let mut sum = Limits::default();
    for (kind, plan) in rows {
        let v = kind.plan(plan)?.capacity;
        sum.cpu += v.cpu;
        sum.ram += v.ram;
        sum.disk += v.disk;
        sum.count += 1;
    }
    Ok(sum)
}
