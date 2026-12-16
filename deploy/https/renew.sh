#!/bin/bash
set -euo pipefail
cd /opt/pubtube-tls
docker run --rm -v "$PWD/letsencrypt:/etc/letsencrypt" -v "$PWD/web:/var/www/acme" certbot/certbot@sha256:dcbbd3a80e18b7f36b2c901ccacf48902a6403feab191f8cc9807a106bd0b52c renew --quiet --non-interactive
docker exec pubtube-tls nginx -t
docker exec pubtube-tls nginx -s reload
