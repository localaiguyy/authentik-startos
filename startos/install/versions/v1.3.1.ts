import { VersionInfo } from '@start9labs/start-sdk'

export const v1_3_1 = VersionInfo.of({
  version: '1.3.1:0',
  releaseNotes: `Package fixes only. Authentik stays at 2026.11.1 and the database schema
does not change.

- Secrets (secret key, database, SMTP and admin passwords, provisioning token,
  LDAP outpost token) are no longer on the command line or in the environment
  of the running services. They are handed over in files that only root or the
  authentik user can read.
- The generated admin password is used for the first setup only. Once setup is
  complete it is no longer handed over.
- "Show Admin Credentials" now says that it shows the initial password. A
  password changed later in Authentik is not shown.
- A stop now shuts PostgreSQL down cleanly. Before, the container was removed
  while the database was still running, so every start, also after a backup,
  began with crash recovery.
- The service refuses to start if its secret key or database password is
  missing, instead of falling back to a default.`,
  migrations: {},
})
