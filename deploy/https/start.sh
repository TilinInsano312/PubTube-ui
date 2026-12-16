#!/bin/bash
set -euo pipefail
cd /opt/pubtube-tls
docker run -d --network host --restart unless-stopped --name pubtube-tls \
  -v "$PWD/nginx.conf:/etc/nginx/nginx.conf:ro" \
  -v "$PWD/gateway.crt:/etc/nginx/gateway.crt:ro" \
  -v "$PWD/web:/var/www/acme:ro" \
  -v "$PWD/letsencrypt:/etc/letsencrypt:ro" nginx@sha256:df221db836e1754089190208cee7eeda94f233197056426eda74a43ab1abeac2
