#!/bin/bash
# One-shot supervisord program: wait for the Authentik server to be ready and
# for the akadmin user to exist (created asynchronously by the worker's
# blueprint application since Authentik 2026.8), then ensure the provisioning
# API token used by the StartOS package actions.
#
# The entrypoint also does this before supervisord starts. This program covers
# the case where akadmin did not exist yet at that point, and it applies a newly
# configured base URL.
set -u
cd /
export PYTHONPATH=/

if [ ! -s /run/authentik-startos/provisioning_token ]; then
    echo "No provisioning token configured; nothing to ensure."
    exit 0
fi

SNIPPET='
import os
from authentik.core.models import Token, TokenIntents, User
try:
    # Replace the first-boot placeholder (see docker_entrypoint.sh) once a real
    # Base URL is configured. Any other stored value is left alone.
    from authentik.admin.models import SystemSettings
    from authentik.admin.utils import get_system_settings
    from authentik.outposts.models import Outpost
    placeholder = "http://localhost:9000"
    base = os.environ.get("S9_AUTHENTIK_BASE_URL", "").rstrip("/")
    settings = get_system_settings()
    if base and base != placeholder and settings.base_url.rstrip("/") == placeholder:
        SystemSettings.objects.filter(pk=settings.pk).update(base_url=base)
        outpost = Outpost.objects.filter(managed="goauthentik.io/outposts/embedded").first()
        if outpost and outpost.config.authentik_host.rstrip("/") == placeholder:
            config = outpost.config
            config.authentik_host = base
            outpost.config = config
            outpost.save()
        print("BASE_URL_UPDATED")
except Exception as exc:
    print("BASE_URL_ERROR", type(exc).__name__)
with open("/run/authentik-startos/provisioning_token") as f:
    key = f.read()
user = User.objects.filter(username="akadmin").first()
if key and user:
    t = Token.objects.filter(identifier="startos-provisioning").first()
    if t is None:
        Token.objects.create(identifier="startos-provisioning", user=user,
            intent=TokenIntents.INTENT_API, key=key, expiring=False,
            description="Used by StartOS package actions to provision SSO providers")
        print("TOKEN_CREATED")
    elif t.key != key or t.expiring:
        t.key = key; t.user = user; t.expiring = False; t.save()
        print("TOKEN_UPDATED")
    else:
        print("TOKEN_OK")
else:
    print("TOKEN_WAIT")
'

for i in $(seq 1 60); do
    if curl -sf http://localhost:9000/-/health/ready/ >/dev/null 2>&1; then
        result=$(python -m manage shell -c "$SNIPPET" 2>/dev/null || echo TOKEN_ERROR)
        case "$result" in
            *TOKEN_CREATED*) echo "Provisioning token created."; exit 0 ;;
            *TOKEN_UPDATED*) echo "Provisioning token updated."; exit 0 ;;
            *TOKEN_OK*)      echo "Provisioning token OK.";      exit 0 ;;
        esac
    fi
    sleep 10
done

echo "WARNING: provisioning token could not be ensured after 10 minutes." \
     "SSO provisioning actions will not work until the next service start."
exit 0
