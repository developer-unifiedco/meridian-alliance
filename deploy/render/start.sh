#!/bin/sh
set -eu

: "${APP_KEY:?Set the Laravel APP_KEY}"
: "${DB_URL:?Set the Neon PostgreSQL URL}"
: "${NEON_DIRECT_URL:?Set the direct Neon PostgreSQL URL for migrations}"
: "${APP_URL:=${RENDER_EXTERNAL_URL:-}}"
: "${APP_URL:?Set APP_URL or use Render's external URL}"
: "${PORT:=10000}"
: "${MERIDIAN_RELEASE_SHA:=local}"
export APP_URL

case "$PORT" in
    ''|*[!0-9]*) echo 'PORT must be a number.' >&2; exit 1 ;;
esac
case "$MERIDIAN_RELEASE_SHA" in
    *[!0-9a-z]*) echo 'MERIDIAN_RELEASE_SHA must be alphanumeric.' >&2; exit 1 ;;
esac

if [ "${COMMERCE_STORAGE:-local}" = 'supabase' ]; then
    : "${SUPABASE_URL:?Set the Supabase project URL}"
    : "${SUPABASE_S3_ENDPOINT:?Set the Supabase S3 endpoint}"
    : "${SUPABASE_S3_REGION:?Set the Supabase S3 region}"
    : "${SUPABASE_S3_ACCESS_KEY_ID:?Set the Supabase S3 access key ID}"
    : "${SUPABASE_S3_SECRET_ACCESS_KEY:?Set the Supabase S3 secret access key}"
fi

php artisan config:clear --no-interaction
DB_URL="$NEON_DIRECT_URL" php artisan deploy:prepare-database --no-interaction
php artisan config:cache --no-interaction

sed -e "s/@PORT@/$PORT/g" -e "s/@RELEASE_SHA@/$MERIDIAN_RELEASE_SHA/g" deploy/render/nginx.conf > /tmp/meridian-nginx.conf
nginx -t -c /tmp/meridian-nginx.conf
php-fpm --test
exec supervisord -n -c deploy/render/supervisord.conf
