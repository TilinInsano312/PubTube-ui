#!/bin/bash
set -euo pipefail
cd /home/ubuntu/pubtube-ui/deploy
exec 9>update.lock
flock -n 9 || exit 0
repo=ghcr.io/tilininsano312/pubtube-ui
docker pull -q "$repo:develop"
target=$(docker image inspect -f '{{.Id}}' "$repo:develop")
current=$(docker inspect -f '{{.Image}}' pubtube-ui)
if [[ "$current" == "$target" && $(docker inspect -f '{{.State.Running}}' pubtube-ui) == true ]]; then
  echo "Already running $target"
  exit 0
fi
check() {
  local base=$1 page asset
  page=$(curl -fsS --max-time 5 --retry 5 --retry-all-errors --retry-delay 1 "$base/") || return 1
  asset=$(sed -n 's@.*src="\(/assets/index-[a-zA-Z0-9_-]*\.js\)".*@\1@p' <<< "$page")
  [[ -n "$asset" ]] || return 1
  curl -fsS --max-time 10 "$base$asset" -o /dev/null || return 1
  curl -fsS --max-time 8 --cacert /opt/pubtube-tls/gateway.crt https://148.116.105.83:8000/api/health | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"'
}
testid=$(docker run -d --rm -p 127.0.0.1::80 "$target")
trap 'docker stop "$testid" >/dev/null || true' EXIT
addr=$(docker port "$testid" 80/tcp)
check "http://$addr"
docker stop "$testid" >/dev/null
trap - EXIT
if docker inspect pubtube-ui-previous >/dev/null 2>&1; then
  docker rm pubtube-ui-previous
fi
docker rename pubtube-ui pubtube-ui-previous
rollback() {
  trap - EXIT
  docker rm -f pubtube-ui >/dev/null 2>&1 || true
  docker rename pubtube-ui-previous pubtube-ui
  docker update --restart unless-stopped pubtube-ui
  docker start pubtube-ui
  echo "Restored $current" >&2
  exit 1
}
trap rollback EXIT
docker stop pubtube-ui-previous
docker run -d --name pubtube-ui --restart unless-stopped -p 127.0.0.1:18080:80 "$target"
check http://127.0.0.1:18080
docker update --restart=no pubtube-ui-previous
trap - EXIT
echo "Deployed $target"
