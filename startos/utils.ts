// Primary HTTP port for Authentik web UI and API
export const httpPort = 9000

// PostgreSQL database port (internal)
export const postgresPort = 5432

// LDAP outpost ports (optional)
export const ldapPort = 3389
export const ldapsPort = 6636

// Default database credentials (internal)
export const dbName = 'authentik'
export const dbUser = 'authentik'

// Settings and secrets for docker_entrypoint.sh, inside the service container
export const settingsFile = '/etc/authentik-startos/settings.env'
