#!/usr/bin/env bash
# Builds the site the suite runs against, in a DDEV project of type php (nginx-fpm, no database container):
#
#   https://<project>.ddev.site   the web chat app at / (its official image at a pinned release) and the homeserver's
#                                 client API at /_matrix/ (its official image at a pinned release), through the web
#                                 container's nginx (site/ddev/nginx-site.conf)
#
# A local server only: no federation, no registration, no stats report, no metrics, no telemetry, no integration
# manager, no calls (site/ddev/homeserver.yaml, site/ddev/config.json). The homeserver's name is the project's address,
# so an account is @<name>:<project>.ddev.site. Each container is capped at MEMORY_LIMIT.
#
# The accounts (alice, Alice; bob, Bob) are made through the homeserver's shared-secret admin API by a script that
# reads the password on stdin (never on a command line); an account that is there already keeps its rooms and gets its
# password and display name back.
#
# Settings (environment variables, all optional):
#   PROJECT_NAME      the DDEV project name                                (default elementsteps)
#   SITE_DIR          the project folder                                   (default a new temporary folder)
#   SERVER_VERSION    the homeserver's image release                        (default v1.167.1)
#   CLIENT_VERSION    the web chat app's image release                      (default v1.12.38)
#   MEMORY_LIMIT      the memory cap of each container                      (default 1g)
#   ACCOUNT_PASSWORD  the password of the accounts                          (default the workspace's shared test password)
#   START_LOCK        a lock file: `ddev start` runs under `flock -x` on it (machines with several builds at once)
#   ACCOUNTS_ONLY     1: build nothing; make the accounts again on the built site
#   COUNTS_ONLY       1: build nothing; print what the server holds that a suite could change (the accounts, and for
#                     each its display name, the rooms it is in and its invites), to compare runs
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-elementsteps}"
SERVER_VERSION="${SERVER_VERSION:-v1.167.1}"
CLIENT_VERSION="${CLIENT_VERSION:-v1.12.38}"
MEMORY_LIMIT="${MEMORY_LIMIT:-1g}"
DEFAULT_PASSWORD='dD.123123ddd'
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
SERVER_NAME="${PROJECT_NAME}.ddev.site"
SITE_URL="https://${SERVER_NAME}"
ACCOUNTS="alice:Alice bob:Bob"

mkdir -p "$SITE_DIR"
SITE_DIR="$(cd "$SITE_DIR" && pwd)"
cd "$SITE_DIR"

# A Python script run in the homeserver's container, read from stdin (a password in it never goes on a command line).
in_server_py() { docker exec -i -u "$(id -u):$(id -g)" "ddev-${PROJECT_NAME}-synapse" python3 - ; }

wait_for_server() {
  local i
  for i in $(seq 1 90); do
    if ddev exec "curl -fsS --max-time 5 http://synapse:8008/health" < /dev/null 2> /dev/null | grep -q OK \
      && ddev exec "curl -fsS --max-time 5 http://elementweb:8080/config.json" < /dev/null > /dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "The homeserver (http://synapse:8008/health) or the web app (http://elementweb:8080/config.json) did not answer in the project; the last lines of their logs:" >&2
  ddev logs -s synapse --tail 40 < /dev/null >&2 || true
  ddev logs -s elementweb --tail 20 < /dev/null >&2 || true
  return 1
}

# The admin API needs an access token of an administrator; the build keeps one service account for it ("steward",
# no password a person knows, never used by a suite), made with the shared secret.
SERVICE_PY='
import hashlib, hmac, json, os, secrets, urllib.request
BASE = "http://localhost:8008"
CONFIG = open("/data/homeserver.yaml").read()
SECRET = CONFIG.split("registration_shared_secret: \"", 1)[1].split("\"", 1)[0]
def call(method, path, body=None, token=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None)
    req.add_header("Content-Type", "application/json")
    if token: req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)
def register(name, password, admin):
    nonce = call("GET", "/_synapse/admin/v1/register")["nonce"]
    mac = hmac.new(SECRET.encode(), digestmod=hashlib.sha1)
    mac.update(b"\x00".join([nonce.encode(), name.encode(), password.encode(), b"admin" if admin else b"notadmin"]))
    return call("POST", "/_synapse/admin/v1/register", {"nonce": nonce, "username": name, "password": password, "admin": admin, "mac": mac.hexdigest()})
def steward_token():
    path = "/data/steward-token"
    if os.path.exists(path):
        token = open(path).read().strip()
        try:
            call("GET", "/_matrix/client/v3/account/whoami", token=token)
            return token
        except Exception:
            pass
    token = register("steward", secrets.token_urlsafe(24), True)["access_token"]
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.write(fd, token.encode()); os.close(fd)
    return token
'

make_accounts() {
  {
    printf 'PASSWORD = %s\n' "$(P="${ACCOUNT_PASSWORD:-$DEFAULT_PASSWORD}" python3 -c 'import json,os; print(json.dumps(os.environ["P"]))')"
    printf 'SERVER = %s\n' "\"${SERVER_NAME}\""
    printf 'ACCOUNTS = %s\n' "\"${ACCOUNTS}\""
    printf '%s\n' "$SERVICE_PY"
    cat <<'PY'
token = steward_token()
for pair in ACCOUNTS.split():
    name, display = pair.split(":", 1)
    user = "@%s:%s" % (name, SERVER)
    # Makes the account, or gives one that is there already its password and display name back (it keeps its rooms).
    call("PUT", "/_synapse/admin/v2/users/" + user, {"password": PASSWORD, "displayname": display, "admin": False, "deactivated": False, "logout_devices": False}, token=token)
    print("account: %s (%s)" % (user, display))
PY
  } | in_server_py
}

counts() {
  {
    printf 'SERVER = %s\n' "\"${SERVER_NAME}\""
    printf 'ACCOUNTS = %s\n' "\"${ACCOUNTS}\""
    printf '%s\n' "$SERVICE_PY"
    cat <<'PY'
token = steward_token()
for pair in ACCOUNTS.split():
    name = pair.split(":", 1)[0]
    user = "@%s:%s" % (name, SERVER)
    info = call("GET", "/_synapse/admin/v2/users/" + user, token=token)
    rooms = call("GET", "/_synapse/admin/v1/users/%s/joined_rooms" % user, token=token)["joined_rooms"]
    print("%s: %s, %d rooms" % (user, info.get("displayname"), len(rooms)))
PY
    cat <<'PY'
# Invites waiting for an answer: the rooms whose state names an account of the suite as invited.
seen = 0
listing = call("GET", "/_synapse/admin/v1/rooms?limit=500", token=token)
for room in listing.get("rooms", []):
    state = call("GET", "/_synapse/admin/v1/rooms/%s/state" % room["room_id"], token=token)["state"]
    for event in state:
        if event.get("type") == "m.room.member" and event.get("content", {}).get("membership") == "invite":
            seen += 1
print("open invites: %d" % seen)
PY
  } | in_server_py
}

if [ "${COUNTS_ONLY:-}" = "1" ] || [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  [ -f .ddev/config.yaml ] || { echo "SITE_DIR=${SITE_DIR} holds no site: give SITE_DIR the folder of the built site." >&2; exit 1; }
  if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then make_accounts; else counts; fi
  exit 0
fi

# A project of this name somewhere else is somebody else's: never touch it.
if ddev describe "$PROJECT_NAME" -j < /dev/null > /dev/null 2>&1; then
  EXISTING="$(ddev describe "$PROJECT_NAME" -j < /dev/null 2> /dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['approot'])" || true)"
  if [ -n "$EXISTING" ] && [ "$EXISTING" != "$SITE_DIR" ]; then
    echo "A DDEV project named $PROJECT_NAME already lives at $EXISTING. Choose another PROJECT_NAME, or delete that project first." >&2
    exit 1
  fi
fi

mkdir -p public
cat > public/index.html <<'HTML'
<!doctype html><title>Served by the chat app</title><p>Every request of this project goes to the chat app or its homeserver.</p>
HTML
ddev config --project-type=php --docroot=public --project-name="$PROJECT_NAME" --nodejs-version=24 \
  --webserver-type=nginx-fpm --omit-containers=db < /dev/null
mkdir -p .ddev/nginx_full .ddev/chat-data/synapse
chmod 700 .ddev/chat-data
cp "$REPO_DIR/site/ddev/nginx-site.conf" .ddev/nginx_full/nginx-site.conf
sed -e "s#@SERVER_IMAGE@#ghcr.io/element-hq/synapse:${SERVER_VERSION}#" \
  -e "s#@CLIENT_IMAGE@#ghcr.io/element-hq/element-web:${CLIENT_VERSION}#" \
  -e "s#@MEMORY_LIMIT@#${MEMORY_LIMIT}#g" -e "s#@UID@#$(id -u)#" -e "s#@GID@#$(id -g)#" \
  "$REPO_DIR/site/ddev/docker-compose.chat.yaml" > .ddev/docker-compose.chat.yaml
sed -e "s#@SERVER_NAME@#${SERVER_NAME}#g" "$REPO_DIR/site/ddev/config.json" > .ddev/chat-data/config.json
chmod 644 .ddev/chat-data/config.json
# The secrets and the signing key are made once and kept with the project (a rebuild keeps the accounts' sessions).
if [ ! -f .ddev/chat-data/synapse/homeserver.yaml ]; then
  SERVER_NAME="$SERVER_NAME" TEMPLATE="$REPO_DIR/site/ddev/homeserver.yaml" python3 - <<'PY'
import base64, os, secrets
text = open(os.environ["TEMPLATE"]).read().replace("@SERVER_NAME@", os.environ["SERVER_NAME"])
for name in ("REGISTRATION_SECRET", "MACAROON_SECRET", "FORM_SECRET"):
    text = text.replace("@%s@" % name, secrets.token_urlsafe(32))
def private(path, content):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.write(fd, content.encode()); os.close(fd)
private(".ddev/chat-data/synapse/homeserver.yaml", text)
seed = base64.b64encode(secrets.token_bytes(32)).decode().rstrip("=")
private(".ddev/chat-data/synapse/signing.key", "ed25519 a_%s %s\n" % (secrets.token_hex(2), seed))
PY
fi
cat > .ddev/docker-compose.memory.yaml <<YAML
# The memory cap of the web container of this project (nginx in front of the apps).
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
YAML

if [ -n "${START_LOCK:-}" ]; then
  flock -x "$START_LOCK" ddev start -y < /dev/null
else
  ddev start -y < /dev/null
fi
wait_for_server
make_accounts

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
VERSION="$(ddev exec "curl -fsS http://synapse:8008/_synapse/admin/v1/server_version" < /dev/null 2> /dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin).get("server_version","unknown"))' 2> /dev/null || echo unknown)"
echo "Built the homeserver ${VERSION} and the web chat app ${CLIENT_VERSION} at ${SITE_URL} (server name ${SERVER_NAME})"
counts
