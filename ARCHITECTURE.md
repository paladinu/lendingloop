# LendingLoop Architecture and Deployment Environment

This document describes how LendingLoop runs in development and production, and how code gets from `main` to the live site.
It contains no secret values. Secrets are named, and their locations are listed.

## Overview

```
Browser
  |-- https://lendingloop.org            Angular static site   (Plesk / IIS, InterServer)
  |-- https://api.lendingloop.org        ASP.NET Core API      (Plesk / IIS, InterServer)
  |        |-- MongoDB Atlas             data
  |        |-- S3 (us-east-1)            image uploads (PutObject / DeleteObject)
  |-- https://<cloudfront>.cloudfront.net  image downloads (CloudFront -> private S3)
  |-- https://<prefix>.auth.us-east-1.amazoncognito.com   sign-in (Cognito hosted UI)
```

| Part | Technology | Where it runs |
|---|---|---|
| Frontend | Angular 21, static files | Plesk site `lendingloop.org` (IIS) |
| Backend | .NET 10 Web API, in-process IIS hosting | Plesk site `api.lendingloop.org` (IIS) |
| Database | MongoDB | MongoDB Atlas |
| Authentication | AWS Cognito (hosted UI, authorization code + PKCE) | AWS, `us-east-1` |
| Image storage | S3, private, read through CloudFront | AWS, `us-east-1` |
| CI/CD | GitHub Actions, Web Deploy (`msdeploy`) | GitHub runners to the Plesk server |

Domain rule: only `lendingloop.org` is used. Any `lendingloop.com` reference is a mistake.

## Environments

| | Local development | Production |
|---|---|---|
| UI | `https://local-www.lendingloop.org:4200` | `https://lendingloop.org` (`www` is also allowed for Cognito and CORS) |
| API | `https://local-api.lendingloop.org:8444` | `https://api.lendingloop.org` |
| Angular config | `ui/src/environments/environment.development.ts` | `ui/src/environments/environment.ts` |
| API config | `api/appsettings.Development.json` | `api/appsettings.json` + `api/appsettings.Production.json` |
| Cognito user pool | `lendingloop-dev` | `lendingloop` |
| S3 bucket | `lendingloop-dev-images` | `lendingloop-prod-images` |
| MongoDB | local or your own Atlas string via `dotnet user-secrets` | Atlas, string injected at deploy |

The Angular default build configuration is `development`. Production builds must use `--configuration production`. CI and the deploy workflow already do this.

### Local setup

- Hosts file (`C:\Windows\System32\drivers\etc\hosts`) needs:
  ```
  127.0.0.1 local-www.lendingloop.org
  127.0.0.1 local-api.lendingloop.org
  ```
  `configure-hosts.ps1` adds them (admin PowerShell).
- Certificates: `generate-certs.ps1` makes `certs/lendingloop-dev.pfx` (used by the API) and `.cer`. Angular needs `lendingloop-dev.pem` and `lendingloop-dev-key.pem`, made from the `.pfx` with OpenSSL (the script prints the commands). Angular lists every name in the certificate as a "Local" URL, so a stale certificate shows old hosts.
- MongoDB string for local runs: `dotnet user-secrets set "MongoDB:ConnectionString" "..."` in `api/`.
- AWS: S3 uploads locally use your default AWS profile.
- Details: `HOSTS-CONFIGURATION.md`, `HTTPS-SETUP.md`.

## Hosting (Plesk on InterServer)

- Windows hosting with Plesk (panel `plesk8700.is.cc:8443`), IIS 10, ASP.NET Core Module V2.
- Two Plesk sites: `lendingloop.org` (Angular files) and `api.lendingloop.org` (API).
- The server needs the .NET 10 hosting bundle.
- Web Deploy Publishing is enabled per site in Plesk. The Web Deploy service listens on port 8172 (`https://<site>:8172/msdeploy.axd`). The user is the Plesk subscription user. Passwords must not contain commas.
- `ui/public/web.config` rewrites unknown paths to `/index.html` so Angular routes survive a refresh.
- **ModSecurity (Plesk WAF, OWASP CRS):** rule `911100` ("Method is not allowed by policy") blocks `PUT` and `DELETE` by default. It is switched off for the API site (Plesk, Web Application Firewall, "Switch off security rules by ID"). If edits or deletes return a 403 with no CORS headers (the browser shows `status 0`), check this first. The ModSecurity log names the rule.
- The API's CORS origins are set in `api/Program.cs` (local origins, `https://lendingloop.org`, `https://www.lendingloop.org`).

## CI/CD (GitHub Actions)

Workflows are in `.github/workflows/`.

### `ci.yml` (pull requests)
Runs API tests, UI tests (Jest) and a production Angular build.

### `deploy.yml` (push to `main`, or manual run)
1. **build** (Ubuntu): API tests, `dotnet publish`, UI tests, `ng build --configuration production`. Uploads two artifacts: `api` and `ui`.
2. **deploy-api** (Windows, `production` environment):
   - Writes secrets into the published `appsettings.json` (see Secrets).
   - Installs Web Deploy and runs `msdeploy -verb:sync` to the API site.
   - Uses the AppOffline rule during the sync and `DoNotDeleteRule`, so server-only files are kept. `logs` and `uploads` are skipped.
3. **deploy-ui** (Windows, `production` environment): `msdeploy` sync of the Angular build to the UI site. Extra files on the server are not deleted.

Only one deploy runs at a time (`concurrency: deploy-production`).

### GitHub secrets (environment `production`)

| Secret | Used for |
|---|---|
| `API_MSDEPLOY_URL`, `API_SITE_NAME`, `API_DEPLOY_USER`, `API_DEPLOY_PASSWORD` | Web Deploy to the API site |
| `UI_MSDEPLOY_URL`, `UI_SITE_NAME`, `UI_DEPLOY_USER`, `UI_DEPLOY_PASSWORD` | Web Deploy to the UI site |
| `MONGODB_CONNECTION_STRING` | Written to `MongoDB:ConnectionString` at deploy time |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Written to `S3:AccessKeyId` and `S3:SecretAccessKey` at deploy time |

The deploy fails if the Mongo or S3 secrets are missing. Secrets end up as plain text in `appsettings.json` on the server, as with any file-based config.

## Authentication (AWS Cognito)

- Sign-in uses the Cognito hosted UI with the authorization code flow and PKCE. The Angular app stores the ID token in `localStorage` and sends it as a bearer token.
- The API validates the token against the pool's keys (`Cognito:UserPoolId`, `Cognito:ClientId`, `Cognito:Region` in `appsettings.json`). On first sign-in it finds the local user by Cognito ID, otherwise links an existing user by verified email, otherwise creates one (`api/Services/CognitoUserResolver.cs`).
- If no Cognito settings are present, the API falls back to the old self-issued JWT login.

| | Dev | Prod |
|---|---|---|
| User pool | `us-east-1_WJWjcJp9Y` | `us-east-1_ACrLRi5YY` |
| App client | `2lt1qf4aq66fpnedtbdfn1c0nr` | `oi0h4olcoegbr6ui0fj4sk396` |
| Hosted UI domain | `lendingloop-dev-8120.auth.us-east-1.amazoncognito.com` | `lendingloop-56627.auth.us-east-1.amazoncognito.com` |
| Callback URLs | `https://local-www.lendingloop.org:4200/auth/callback`, `http://localhost:4200/auth/callback` | `https://lendingloop.org/auth/callback`, `https://www.lendingloop.org/auth/callback` |

- MFA is optional (authenticator app). Social providers (Google, Facebook) are not set up yet. Steps are in `COGNITO-SETUP.md`.
- Existing Mongo users are not copied to Cognito. They sign up in Cognito with the same email and get linked.

## Image storage

- API uploads go to S3 through `IImageStorageService` (`S3ImageStorageService` when `S3:BucketName` is set, local disk otherwise).
- Buckets are in `us-east-1`, with all public access blocked:
  - Prod: `lendingloop-prod-images`
  - Dev: `lendingloop-dev-images`
- Images are read through CloudFront. A bucket policy lets only the matching distribution read (`s3:GetObject`, origin access control).

| | Dev | Prod |
|---|---|---|
| CloudFront distribution | `E20N4MPS2FXSQP` (`domm7iju3gno5.cloudfront.net`) | `E144G4U3YEFI38` (`d3hp8amx2neimr.cloudfront.net`) |
| `S3:PublicBaseUrl` | the dev CloudFront URL | the prod CloudFront URL |

- Production writes use IAM user `lendingloop-prod-api`. Its only permissions are `s3:PutObject` and `s3:DeleteObject` on `lendingloop-prod-images/images/*`. Its access key is stored in the GitHub secrets above. Rotate the key if it leaks.
- Settings: `S3:BucketName`, `S3:Region` (`us-east-1`), `S3:KeyPrefix` (`images`), `S3:PublicBaseUrl`, and optionally `S3:AccessKeyId` / `S3:SecretAccessKey`. Without explicit keys the AWS default credential chain is used.
- History: the first buckets (`lending-loop-prod`, `lending-loop-dev`) were in `eu-west-1`. They were empty, so they were deleted and replaced in `us-east-1` under new names.

## Database

- MongoDB Atlas. Database `SharedItemsDb`. The API reads `ConnectionStrings:MongoDB`, then `MongoDB:ConnectionString`.
- Atlas must allow the InterServer server's IP in Network Access. GitHub runners do not need access (deploys do not touch the database).
- Use a database user limited to readWrite on `SharedItemsDb`, and separate users for dev and prod.

## Runbook

| Symptom | Likely cause |
|---|---|
| Sign-in sends you to `local-www...:4200` | UI was built with the development configuration. Build with `--configuration production`. |
| Browser shows `status 0` on edit or delete, nothing in the API logs | ModSecurity rule `911100` blocking `PUT` or `DELETE`. |
| `401` from Web Deploy (`ERROR_USER_UNAUTHORIZED`) | Wrong Web Deploy user, password or site name secret. |
| Image upload 500, "Failed to resolve AWS credentials" | `S3_ACCESS_KEY_ID` or `S3_SECRET_ACCESS_KEY` missing in the deploy, or old build. |
| Image upload 500, "must be addressed using the specified endpoint" | `S3:Region` does not match the bucket's region. |
| "Could not reset password" on the hosted UI | The email has no user in that Cognito pool. Sign up first. |
| Angular "Local" list shows old hostnames | Stale `certs/lendingloop-dev.pem`. Rebuild it from the `.pfx`. |
| Deploy build fails on budgets | Budgets in `ui/angular.json` (initial 1.5 MB warning, 2 MB error). |

## Open items

- Google and Facebook sign-in (needs OAuth client IDs and secrets).
- Remove the old register, login and verify endpoints once Cognito is fully in use.
- Replace the root AWS account with an IAM user for daily work.
- Consider moving the Mongo and S3 secrets to a store the server reads itself, instead of writing them into `appsettings.json`.
