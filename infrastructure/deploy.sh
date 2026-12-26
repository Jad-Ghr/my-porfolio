#!/usr/bin/env bash
set -Eeuo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-compose.yaml}"
ENV_FILE="${ENV_FILE:-.env}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

compose_args=(--env-file "$ENV_FILE" -f "$COMPOSE_FILE")
if [[ "${QUICK_TUNNEL:-false}" == "true" ]]; then
  compose_args+=(--profile quick-tunnel)
elif [[ -n "${TUNNEL_TOKEN:-}" ]]; then
  compose_args+=(--profile tunnel)
fi

docker compose "${compose_args[@]}" build --no-cache --pull
docker compose "${compose_args[@]}" up -d --remove-orphans
docker compose "${compose_args[@]}" ps
