import { sdk } from '../sdk'
import { configFile } from '../fileModels/config.yaml'

export const showCredentials = sdk.Action.withoutInput(
  'show-credentials',

  async ({ effects }: { effects: any }) => ({
    name: 'Show Admin Credentials',
    description:
      'Display the admin username and the initial password for the first login. A password changed later in Authentik is not shown here.',
    warning: null,
    allowedStatuses: 'any',
    group: 'Credentials',
    visibility: 'enabled',
  }),

  async ({ effects }: { effects: any }) => {
    const config = await configFile.read().const(effects)

    if (!config || !config['admin-password']) {
      return {
        version: '1' as const,
        title: 'Credentials Not Available',
        message:
          'Admin credentials have not been generated yet. Please start the service first.',
        result: {
          type: 'single' as const,
          value: 'Service not initialized',
          copyable: false,
          qr: false,
          masked: false,
        },
      }
    }

    return {
      version: '1' as const,
      title: 'Initial Admin Credentials',
      message: `This is the password generated for the **first login** as **akadmin**.

If the password was changed in Authentik since then, the one shown here no longer works. The package cannot see or reset the current password. Change it in the Authentik web UI: under your own user settings, or under Directory > Users.`,
      result: {
        type: 'group' as const,
        value: [
          {
            name: 'Username',
            description: 'Admin username',
            type: 'single' as const,
            value: 'akadmin',
            copyable: true,
            qr: false,
            masked: false,
          },
          {
            name: 'Initial Password',
            description: 'Valid only until the password is changed in Authentik',
            type: 'single' as const,
            value: config['admin-password'],
            copyable: true,
            qr: false,
            masked: true,
          },
          {
            name: 'Email',
            description: 'Admin email address',
            type: 'single' as const,
            value: config['admin-email'],
            copyable: true,
            qr: false,
            masked: false,
          },
        ],
      },
    }
  },
)
