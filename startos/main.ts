import { sdk } from './sdk'
import { httpPort, settingsFile } from './utils'
import {
  configFile,
  defaultConfig,
  generateSecureString,
} from './fileModels/config.yaml'

export const main = sdk.setupMain(async ({ effects }) => {
  console.info('Starting Authentik Identity Provider!')

  let config = (await configFile.read().const(effects)) || { ...defaultConfig }

  // Generate secrets on first run
  let configUpdated = false

  if (!config['secret-key']) {
    console.info('Generating Authentik SECRET_KEY...')
    config['secret-key'] = generateSecureString(50)
    configUpdated = true
  }

  if (!config['db-password']) {
    console.info('Generating PostgreSQL password...')
    config['db-password'] = generateSecureString(32)
    configUpdated = true
  }

  if (!config['admin-password']) {
    console.info('Generating initial admin password...')
    config['admin-password'] = generateSecureString(16)
    configUpdated = true
  }

  if (!config['provisioning-token']) {
    console.info('Generating SSO provisioning API token...')
    config['provisioning-token'] = generateSecureString(60)
    configUpdated = true
  }

  if (configUpdated) {
    await configFile.write(effects, config)
    console.info('Secure credentials generated and saved')
  }

  console.info('Configuration loaded:', {
    adminEmail: config['admin-email'],
    baseUrl: config['base-url'],
    logLevel: config['log-level'],
    enableLdapOutpost: config['enable-ldap-outpost'],
    initialized: config['initialized'],
  })

  const subcontainer = await sdk.SubContainer.of(
    effects,
    { imageId: 'authentik' },
    sdk.Mounts.of().mountVolume({
      volumeId: 'main',
      subpath: null,
      mountpoint: '/root/data',
      readonly: false,
    }),
    'authentik-server',
  )

  const shellEscape = (s: string | number | boolean) => {
    return `'${String(s).replace(/'/g, "'\\''")}'`
  }

  // Hand the settings to the entrypoint in a file only root can read. On the
  // command line or in the environment, any process listing would show them.
  // The container keeps this file across restarts, so it is written every time.
  const settings: Record<string, string | number | boolean> = {
    // Admin account. The entrypoint uses the password for the first setup only.
    S9_AUTHENTIK_ADMIN_EMAIL: config['admin-email'],
    S9_AUTHENTIK_ADMIN_PASSWORD: config['admin-password'],

    // Security
    S9_AUTHENTIK_SECRET_KEY: config['secret-key'],
    S9_AUTHENTIK_DB_PASSWORD: config['db-password'],
    S9_AUTHENTIK_PROVISIONING_TOKEN: config['provisioning-token'],

    // Server settings
    S9_AUTHENTIK_BASE_URL: config['base-url'],
    S9_AUTHENTIK_LOG_LEVEL: config['log-level'],

    // Outposts
    S9_AUTHENTIK_ENABLE_LDAP: config['enable-ldap-outpost'],

    // SMTP
    S9_AUTHENTIK_SMTP_HOST: config['smtp-host'],
    S9_AUTHENTIK_SMTP_PORT: config['smtp-port'],
    S9_AUTHENTIK_SMTP_USERNAME: config['smtp-username'],
    S9_AUTHENTIK_SMTP_PASSWORD: config['smtp-password'],
    S9_AUTHENTIK_SMTP_USE_TLS: config['smtp-use-tls'],
    S9_AUTHENTIK_SMTP_FROM: config['smtp-from'],
  }

  await subcontainer.writeFile(
    settingsFile,
    Object.entries(settings)
      .map(([key, value]) => `${key}=${shellEscape(value)}\n`)
      .join(''),
    { mode: 0o600 },
  )

  return sdk.Daemons.of(effects)
    .addDaemon('primary', {
      subcontainer,
      exec: {
        // Run the entrypoint directly. A shell in between would take the stop
        // signal and exit, and the container would be removed while PostgreSQL
        // is still running.
        command: ['/app/docker_entrypoint.sh'],
        // Longer than PostgreSQL's own 60 s limit in supervisord.conf.
        sigtermTimeout: 90_000,
      },
      ready: {
        display: 'Authentik Server',
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, httpPort, {
            successMessage: 'Authentik server is accepting connections',
            errorMessage: 'Authentik server is not responding on HTTP port',
          }),
      },
      requires: [],
    })
    .addHealthCheck('api-health', {
      ready: {
        display: 'API',
        fn: () =>
          sdk.healthCheck.runHealthScript(
            [
              'sh',
              '-c',
              `curl -sf http://localhost:${httpPort}/-/health/live/ || exit 1`,
            ],
            subcontainer,
            {
              timeout: 30000,
              errorMessage:
                'Authentik health endpoint not responding. The server may be starting up or running migrations.',
            },
          ),
      },
      requires: [],
    })
    .addHealthCheck('worker', {
      ready: {
        display: 'Background Worker',
        fn: () =>
          sdk.healthCheck.runHealthScript(
            [
              'sh',
              '-c',
              'curl -sf http://127.0.0.1:9001/-/health/live/ || exit 1',
            ],
            subcontainer,
            {
              timeout: 30000,
              errorMessage:
                'The background worker is not running. Logins still work, but cleanup, notifications, blueprints and outpost updates do not. The worker starts a little after the server.',
            },
          ),
      },
      requires: [],
    })
    .addHealthCheck('database', {
      ready: {
        display: 'Database',
        fn: () =>
          sdk.healthCheck.runHealthScript(
            ['sh', '-c', 'pg_isready -U authentik -d authentik || exit 1'],
            subcontainer,
            {
              timeout: 10000,
              errorMessage: 'PostgreSQL database is not ready',
            },
          ),
      },
      requires: [],
    })
})
