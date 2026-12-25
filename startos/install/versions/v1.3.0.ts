import { VersionInfo } from '@start9labs/start-sdk'

export const v1_3_0 = VersionInfo.of({
  version: '1.3.0:0',
  releaseNotes: `Authentik 2026.11.1 (from 2026.8.0), including the security fixes of
2026.8.2 and 2026.8.7, plus a fix for the background worker.

- Server and LDAP outpost move together to 2026.11.1. Database migrations run
  automatically on first start.
- The background worker did not start under Authentik 2026.8: its private temp
  directory belonged to root. Logins kept working, but cleanup, notifications,
  blueprints and outpost updates did not run. The worker now starts, discards
  tasks the old version left in the queue, and resumes its normal schedule.
- New "Background Worker" health check, so a stopped worker is visible.
- The LDAP outpost has its own temp directory and metrics port, so it no
  longer takes over the server's metrics socket.
- Authentik now requires a base URL. If none is set in Configure Settings, the
  service starts with a local placeholder that is replaced as soon as you set
  one.
- The SSO actions follow the changed applications API of 2026.11.

Upstream breaking changes to review before updating (RAC endpoints, property
mappings that return something other than a dictionary, SAML logout signatures,
API changes): https://docs.goauthentik.io/releases/2026.11/`,
  migrations: {},
})
