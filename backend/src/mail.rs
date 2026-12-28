use crate::{
    App,
    error::{Result, internal},
};
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor, message::Mailbox};
use std::{env, path::Path, sync::Arc};

pub enum Mail {
    Smtp(Box<AsyncSmtpTransport<Tokio1Executor>>, Mailbox),
    Local,
    Disabled,
}
impl Mail {
    pub fn from_env(local: bool) -> std::result::Result<Self, Box<dyn std::error::Error>> {
        let setting = |key| env::var(key).ok().filter(|v| !v.is_empty());
        match (setting("SMTP_URL"), setting("MAIL_FROM")) {
            (Some(url), Some(from)) => Ok(Self::Smtp(
                Box::new(AsyncSmtpTransport::<Tokio1Executor>::from_url(&url)?.build()),
                from.parse()?,
            )),
            (None, None) => Ok(if local { Self::Local } else { Self::Disabled }),
            _ => Err("Set both SMTP_URL and MAIL_FROM".into()),
        }
    }
    pub fn delivery(&self) -> &'static str {
        match self {
            Self::Smtp(..) => "email",
            Self::Local => "local",
            Self::Disabled => "disabled",
        }
    }
}

pub fn private_file(path: &Path, content: &str) -> std::io::Result<()> {
    use std::{fs, io::Write};
    let parent = path.parent().unwrap();
    let mut options = fs::OpenOptions::new();
    let mut dir = fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
        options.mode(0o600);
        dir.mode(0o700);
    }
    dir.recursive(true).create(parent)?;
    let tmp = parent.join(crate::id());
    options
        .write(true)
        .create_new(true)
        .open(&tmp)?
        .write_all(content.as_bytes())?;
    fs::rename(tmp, path)
}
pub async fn send(app: &App, uid: String, to: String, token: String) -> Result<()> {
    let subject = "Новый пароль для Aquasphere";
    let text = format!(
        "Задайте новый пароль по ссылке в течение 30 минут:\n{}/reset-password#{token}\n\nЕсли вы не запрашивали смену пароля, ничего делать не нужно.",
        app.origin
    );
    if matches!(*app.mail, Mail::Local) {
        let path = app.data.join("mail").join(format!("{uid}.txt"));
        return private_file(&path, &format!("Кому: {to}\nТема: {subject}\n\n{text}\n"))
            .map_err(|_| internal());
    }
    let mail = Arc::clone(&app.mail);
    tokio::spawn(async move {
        if let Mail::Smtp(smtp, from) = &*mail {
            let msg = Message::builder()
                .from(from.clone())
                .to(to.parse().ok()?)
                .subject(subject)
                .body(text)
                .ok()?;
            if smtp.send(msg).await.is_err() {
                tracing::error!("SMTP delivery failed");
            }
        }
        Some(())
    });
    Ok(())
}
