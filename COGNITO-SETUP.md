# Cognito setup

The API and UI use Cognito when configured. With no Cognito values set, the old email/password login still works.

## 1. Create the user pool and app client

```
aws cognito-idp create-user-pool --pool-name lendingloop --username-attributes email --auto-verified-attributes email --mfa-configuration OPTIONAL --account-recovery-setting "RecoveryMechanisms=[{Priority=1,Name=verified_email}]" --policies "PasswordPolicy={MinimumLength=8,RequireUppercase=true,RequireLowercase=true,RequireNumbers=true}"
aws cognito-idp create-user-pool-domain --user-pool-id <POOL_ID> --domain <unique-prefix>
aws cognito-idp create-user-pool-client --user-pool-id <POOL_ID> --client-name lendingloop-web --no-generate-secret --allowed-o-auth-flows code --allowed-o-auth-flows-user-pool-client --allowed-o-auth-scopes openid email profile --callback-urls https://local-www.lendingloop.com:4200/auth/callback https://www.lendingloop.com/auth/callback --logout-urls https://local-www.lendingloop.com:4200/auth/login https://www.lendingloop.com/auth/login --supported-identity-providers COGNITO Google Facebook --explicit-auth-flows ALLOW_REFRESH_TOKEN_AUTH
```

## 2. Add social providers

Create an OAuth client in Google Cloud Console and a Meta app for Facebook Login.
Set each redirect URI to `https://<domain-prefix>.auth.<region>.amazoncognito.com/oauth2/idpresponse`.

```
aws cognito-idp create-identity-provider --user-pool-id <POOL_ID> --provider-name Google --provider-type Google --provider-details client_id=<ID>,client_secret=<SECRET>,authorize_scopes="openid email profile" --attribute-mapping email=email,given_name=given_name,family_name=family_name,username=sub
aws cognito-idp create-identity-provider --user-pool-id <POOL_ID> --provider-name Facebook --provider-type Facebook --provider-details client_id=<ID>,client_secret=<SECRET>,authorize_scopes="public_profile,email" --attribute-mapping email=email,given_name=first_name,family_name=last_name,username=id
```

## 3. Configure the app

API (`appsettings.*.json` or env vars `Cognito__UserPoolId`, `Cognito__ClientId`, `Cognito__Region`).

UI (`ui/src/environments/environment*.ts`):

```ts
cognito: {
  domain: '<prefix>.auth.<region>.amazoncognito.com',
  clientId: '<CLIENT_ID>',
  redirectUri: 'https://local-www.lendingloop.com:4200/auth/callback',
  logoutUri: 'https://local-www.lendingloop.com:4200/auth/login',
  providers: ['Google', 'Facebook']
}
```

## Existing users

On first Cognito sign-in the API links an existing user by email, but only when Cognito reports the email as verified.
Old passwords do not carry over. Existing users use "Forgot password" on the hosted sign-in page, or sign in with Google/Facebook.
