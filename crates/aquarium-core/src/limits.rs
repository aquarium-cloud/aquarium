use serde::{Deserialize, Serialize};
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
    pub fn validate(self) -> Result<(), &'static str> {
        if self.ram < 0. || (self.ram * 2.).fract() != 0. || self.excess(MAX).is_some() {
            return Err("Проверьте лимиты. Память указывается с шагом 0,5 ГБ.");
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

#[derive(Clone, Copy, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Server,
    Database,
    Storage,
    App,
}

impl std::fmt::Display for Kind {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::Server => "server",
            Self::Database => "database",
            Self::Storage => "storage",
            Self::App => "app",
        })
    }
}

impl std::str::FromStr for Kind {
    type Err = serde::de::value::Error;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::deserialize(serde::de::value::StrDeserializer::new(s))
    }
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
    pub fn plan(self, index: i32) -> Result<&'static Plan, &'static str> {
        self.service()
            .plans
            .get(index as usize)
            .ok_or("Проверьте конфигурацию ресурса.")
    }
}

pub fn usage(rows: impl IntoIterator<Item = (Kind, i32)>) -> Result<Limits, &'static str> {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_fractional_ram_and_maxima() {
        let mut limits = INITIAL;
        limits.ram = 0.5;
        assert!(limits.validate().is_ok());
        limits.ram = 0.1;
        assert!(limits.validate().is_err());
        limits.ram = 0.;
        limits.count = MAX.count + 1;
        assert!(limits.validate().is_err());
    }

    #[test]
    fn usage_includes_all_resource_kinds() {
        let kinds = [Kind::Server, Kind::Database, Kind::Storage, Kind::App];
        let total = usage(kinds.map(|kind| (kind.to_string().parse().unwrap(), 0))).unwrap();
        assert_eq!(
            (total.cpu, total.ram, total.disk, total.count),
            (3, 3.5, 90, 4)
        );
        assert!(usage([(Kind::App, -1)]).is_err());
    }
}
