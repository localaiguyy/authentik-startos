# Authentik for StartOS

A [StartOS](https://start9.com) 0.4.0 package wrapping
[Authentik](https://goauthentik.io) — an open-source Identity Provider supporting
OpenID Connect (OIDC), SAML 2.0, LDAP, and SCIM.

Run your own SSO and MFA provider on your own hardware, and point your other
self-hosted services at it instead of maintaining a separate login for each one.

## Features

- **OpenID Connect (OIDC)** provider — works with anything speaking standard OIDC
- **SAML 2.0** provider
- **Multi-factor authentication** — TOTP and WebAuthn
- **User and group management**, with invitation flows
- **Application access policies**
- **Optional LDAP outpost** for legacy applications that only speak LDAP
- **Embedded PostgreSQL** — no external database to provision
- **`pg_dump`-based backups** that integrate with StartOS backup targets

## Service Actions

| Action | Purpose |
| --- | --- |
| **Show Admin Credentials** | Display `akadmin` and the generated initial password for the first login. A password changed later in Authentik is not shown |
| **Configure Settings** | Base URL, admin email, log level, LDAP outpost toggle, SMTP settings |
| **Invite User (Link)** | Generate an invitation link to hand to a new user |
| **Invite User (Email)** | Email an invitation directly (requires SMTP to be configured) |
| **Set Up Cloudflare Access SSO** | Provision an OIDC (or SAML) provider for a Cloudflare Zero Trust team and get the values to paste into Cloudflare's login-method form |
| **Add OIDC Provider** | Generic OIDC provider + application for a service with native OIDC support (confidential or public/PKCE, optional group restriction) |
| **Add SAML Service Provider** | Provision a SAML 2.0 provider + application for any external service |
| **Add Proxy Provider (Auth Gate)** | Put Authentik in front of a service with no SSO of its own — the embedded outpost authenticates, checks group membership, and reverse-proxies to the upstream |
| **Create Group** | Create a user group; group names ride along in SSO claims for policy matching |
| **Restrict Application to Group** | Add a group policy binding to an existing application |
| **Set Up LDAP Outpost** | Create the LDAP provider, application, and outpost object (pair with the LDAP Outpost toggle in Configure Settings) |
| **Show SSO Providers** | List all configured applications/providers with their endpoints |

## SSO Provisioning

The "SSO Provisioning" actions drive the Authentik API for you, so common
integrations need no manual admin-UI work. They authenticate with a
package-managed API token (identifier `startos-provisioning`) that the
entrypoint ensures exists inside Authentik on every service start — including
on installs upgraded from versions that predate it.

The flagship use case is **moving authentication off an edge provider and
into Authentik entirely**: *Add Proxy Provider* gates an app that has no SSO
of its own (the embedded outpost handles login, group checks, and proxying —
point your ingress at Authentik's web port, preserving the Host header), and
*Add OIDC Provider* covers apps with native OIDC. The edge then only carries
transport. For Cloudflare Access: run *Set Up
Cloudflare Access SSO*, paste the resulting client ID/secret and endpoint URLs
into Zero Trust → Settings → Authentication → Login methods, and enable the
Groups claim. From then on, adding or removing a person — or changing what
they can reach via group-based Access policies — is a change in Authentik
only.

All provisioning actions are idempotent: an application whose slug already
exists is reported and left untouched, never modified or replaced.

## Configuration

All configuration lives under **Configure Settings**. Nothing is preset to a
particular network — you supply the values that match your own deployment.

- **Base URL** — the external HTTPS URL where Authentik is reachable. This is
  used as the OIDC issuer and in SAML metadata, so it must match the URL your
  clients actually use. Leave it until you know your final public URL.
- **Admin Email** — the address attached to the `akadmin` account.
- **Log Level** — `info` is recommended; use `debug` only while investigating.
- **Enable LDAP Outpost** — off by default. When enabled, exposes LDAP on 3389
  and LDAPS on 6636. Create the outpost object first with the **Set Up LDAP
  Outpost** action (or in the admin UI); the wrapper reads its API token from
  the database at startup.
- **SMTP** — optional. Without it, email invitations and password recovery
  emails are unavailable; link-based invitations still work.

Admin password, database password, and the Authentik secret key are generated
randomly on first start and stored in the service's own config. They are never
baked into the image or this repository.

Secrets are not passed on a command line or in environment variables. The
package writes them to a root-only file in the container, and Authentik reads
its own through `file://` settings. The generated admin password is used for the
first setup only; after that it is no longer handed over.

## Building

Requires `start-cli`, `npm`, and `jq`.

```sh
make              # build the s9pk for all architectures
make x86_64       # build for x86_64 only
make aarch64      # build for aarch64 only
make verify       # inspect the built package
make clean        # remove build artifacts
```

To install to a StartOS server, set your host in `~/.startos/config.yaml`:

```yaml
host: http://your-server.local
```

then:

```sh
make install
```

`make install` picks the most recently built `.s9pk` in the working directory.

## Notes and Caveats

- **PostgreSQL runs inside the container.** Backups use
  `sdk.Backups.withPgDump` rather than rsyncing the raw data directory —
  rsyncing Postgres data to an encrypted FUSE/CIFS backup target triggers a
  read-modify-write loop that can wedge a backup run for hours.
- **`supervisord` is wrapped in `tini -s`.** The StartOS subcontainer's PID 1
  does not reap reparented orphans, so without a subreaper, orphaned children
  accumulate as zombies. This is a workaround for a platform behaviour, not an
  Authentik issue.
- **Changing settings requires a service restart** to take effect.
- **A stop shuts PostgreSQL down cleanly**, which normally takes a few seconds.
  StartOS allows up to 90 seconds before it ends the service by force.
- **Server, worker and LDAP outpost share one container**, so each has its own
  temp directory and metrics port. The "Background Worker" health check shows
  whether background tasks are running; logins work without them.
- **Authentik requires a base URL since 2026.11.** Until one is configured, the
  service runs with the placeholder `http://localhost:9000`.
- **Set the Base URL before configuring OIDC/SAML clients.** Changing it later
  invalidates issuer URLs your clients have already recorded.

## Upstream

- Authentik: <https://github.com/goauthentik/authentik>
- Authentik docs: <https://docs.goauthentik.io>

## License

MIT — see [LICENSE](LICENSE). Authentik itself is licensed separately by its
upstream authors.
