#!/usr/bin/env bash
set -euo pipefail

image=${1:?Usage: smoke.sh IMAGE}
prefix=meridian-smoke-$$
database=$prefix-db
app=$prefix-app

cleanup() {
    docker rm -f "$app" "$database" >/dev/null 2>&1 || true
    docker network rm "$prefix" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$prefix" >/dev/null
docker run -d --name "$database" --network "$prefix" \
    -e POSTGRES_DB=meridian -e POSTGRES_PASSWORD=smoke \
    pgvector/pgvector:pg17 >/dev/null

for ((attempt = 0; attempt < 30; attempt++)); do
    if docker exec "$database" pg_isready -q -h 127.0.0.1 -U postgres -d meridian; then
        break
    fi
    sleep 1
done

url="postgresql://postgres:smoke@$database:5432/meridian?sslmode=disable"
app_key=$(openssl rand -base64 32)
setup_key=$(openssl rand -hex 32)
docker run -d --name "$app" --network "$prefix" -p 127.0.0.1::10000 \
    -e APP_ENV=production -e APP_KEY="base64:$app_key" -e APP_URL=http://localhost \
    -e DB_CONNECTION=pgsql -e DB_URL="$url" -e NEON_DIRECT_URL="$url" \
    -e CACHE_STORE=database -e SESSION_DRIVER=database -e QUEUE_CONNECTION=database \
    -e COMMERCE_STORAGE=local -e DEMO_SETUP_KEY="$setup_key" -e LOG_CHANNEL=stderr \
    "$image" >/dev/null

address="http://$(docker port "$app" 10000/tcp)"
if ! curl -fsS --retry 35 --retry-connrefused --retry-all-errors --retry-delay 2 --max-time 5 "$address/up" >/dev/null; then
    docker logs "$app"
    exit 1
fi

curl -fsS "$address/" > /dev/null
python3 - "$address" "$setup_key" <<'PY'
import http.cookiejar
import json
import re
import sys
import urllib.request

address, setup_key = sys.argv[1:]
browser = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
with browser.open(address + "/developer/set-up", timeout=15) as response:
    page = response.read().decode()

page_data = re.search(r'<script data-page="[^"]+" type="application/json">(.*?)</script>', page, re.S)
assert page_data, "The setup page did not render"
props = json.loads(page_data.group(1))["props"]
password = "smoke-test-password"
request = urllib.request.Request(address + props["runUrl"], data=json.dumps({
    "operation": "full",
    "setup_key": setup_key,
    "name": "Demo smoke test",
    "email": "demo-smoke@example.test",
    "password": password,
    "password_confirmation": password,
}).encode(), headers={"Content-Type": "application/json", "X-CSRF-TOKEN": props["csrfToken"]})
with browser.open(request, timeout=45) as response:
    events = [json.loads(line) for line in response if line.strip()]

assert events and events[-1]["type"] == "complete", events
assert [event["stage"] for event in events if event.get("status") == "complete"] == list(props["stages"])
PY
curl -fsS "$address/storefront/content?catalogue=1" | python3 -c '
import json, sys
data = json.load(sys.stdin)
with open("resources/commerce/frontend/src/catalogue.json") as catalogue:
    expected = {product["sku"] for group in json.load(catalogue) for product in group["products"]}
assert data["catalogue"].keys() == expected, "The demo catalogue must expose all listed SKUs"
assert all(product["active"] for product in data["catalogue"].values())
'

docker exec "$app" php -r '
require "vendor/autoload.php";
$app = require "bootstrap/app.php";
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
Illuminate\Support\Facades\Artisan::queue("inspire");
'

for ((attempt = 0; attempt < 20; attempt++)); do
    result=$(docker exec "$database" psql -U postgres -d meridian -Atqc \
        'SELECT (SELECT count(*) FROM jobs), (SELECT count(*) FROM failed_jobs)')
    if [ "$result" = '0|0' ]; then
        echo 'The Render image started, migrated PostgreSQL, loaded the demo, and processed a queued job.'
        exit 0
    fi
    sleep 1
done

docker logs "$app"
echo 'The Render queue did not process the smoke job successfully.' >&2
exit 1
