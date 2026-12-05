use std::sync::OnceLock;
use std::time::Duration;

use reqwest::{Client, Url};
use serde::Serialize;

use crate::core::accounts::{self, AccountInfo};
use crate::error::{AppError, AppResult};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryResponse {
    status: u16,
    body: String,
    link: Option<String>,
    next_page: Option<String>,
}

fn repository_url(account: &AccountInfo, raw_url: &str) -> AppResult<Url> {
    let origin = accounts::https_origin(&account.host)
        .ok_or_else(|| AppError::other("The saved account has an invalid host."))?;
    let url = Url::parse(raw_url)
        .ok()
        .filter(|url| {
            url.username().is_empty() && url.password().is_none() && url.fragment().is_none()
        })
        .ok_or_else(|| AppError::other("Invalid repository listing URL."))?;
    let path = url.path();
    let allowed = match account.provider.as_str() {
        "github" if origin.as_str() == "https://github.com/" => {
            url.origin().ascii_serialization() == "https://api.github.com" && path == "/user/repos"
        }
        "github" => url.origin() == origin.origin() && path == "/api/v3/user/repos",
        "gitlab" | "gitlab-self" => url.origin() == origin.origin() && path == "/api/v4/projects",
        "bitbucket" if origin.as_str() == "https://bitbucket.org/" => {
            url.origin().ascii_serialization() == "https://api.bitbucket.org"
                && (path == "/2.0/user/workspaces"
                    || path
                        .strip_prefix("/2.0/user/workspaces/")
                        .and_then(|path| path.strip_suffix("/permissions/repositories"))
                        .is_some_and(|slug| {
                            !slug.is_empty()
                                && slug.bytes().all(|byte| {
                                    byte.is_ascii_alphanumeric()
                                        || matches!(byte, b'-' | b'_' | b'.')
                                })
                        }))
        }
        _ => false,
    };
    if !allowed {
        return Err(AppError::other(
            "The listing URL does not match the selected account.",
        ));
    }
    Ok(url)
}

pub async fn request(
    account: &AccountInfo,
    token: &str,
    url: &str,
) -> AppResult<RepositoryResponse> {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    let url = repository_url(account, url)?;
    let client = if let Some(client) = CLIENT.get() {
        client
    } else {
        let client = Client::builder()
            .timeout(Duration::from_secs(15))
            .https_only(true)
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| AppError::other("Could not start the repository browser."))?;
        CLIENT.get_or_init(|| client)
    };

    let mut request = client.get(url);
    for (key, value) in
        crate::forge::auth_headers(&account.provider, token, account.email.as_deref())?
    {
        request = request.header(key, value);
    }
    let response = request
        .send()
        .await
        .map_err(|_| AppError::other("Could not contact the repository provider."))?;
    let header = |name| {
        response
            .headers()
            .get(name)
            .and_then(|value| value.to_str().ok())
            .map(str::to_owned)
    };
    let status = response.status().as_u16();
    let link = header("link");
    let next_page = header("x-next-page");
    let body = response
        .text()
        .await
        .map_err(|_| AppError::other("Could not read the repository list."))?;
    Ok(RepositoryResponse {
        status,
        body,
        link,
        next_page,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn listing_credentials_are_restricted_to_the_saved_provider_endpoint() {
        let mut account = AccountInfo {
            host: "git.example.test:8443".into(),
            username: "work".into(),
            provider: "gitlab-self".into(),
            verified: true,
            email: None,
            verified_at: None,
            expires_at: None,
            is_default: true,
        };
        assert!(repository_url(
            &account,
            "https://git.example.test:8443/api/v4/projects?page=2"
        )
        .is_ok());
        for url in [
            "http://git.example.test:8443/api/v4/projects",
            "https://git.example.test/api/v4/projects",
            "https://git.example.test:8443/api/v4/user",
            "https://other.example.test:8443/api/v4/projects",
            "https://work@git.example.test:8443/api/v4/projects",
        ] {
            assert!(repository_url(&account, url).is_err(), "{url}");
        }

        account.host = "bitbucket.org".into();
        account.provider = "bitbucket".into();
        assert!(repository_url(
            &account,
            "https://api.bitbucket.org/2.0/user/workspaces/demo/permissions/repositories"
        )
        .is_ok());
        assert!(repository_url(&account, "https://bitbucket.org/2.0/user/workspaces").is_err());
    }
}
