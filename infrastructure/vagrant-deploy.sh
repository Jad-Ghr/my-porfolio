#!/usr/bin/env bash
set -Eeuo pipefail

cd /vagrant
npm ci
npm test
npm run build

rsync -az --delete \
  --exclude '.git' --exclude 'node_modules' --exclude 'frontend/dist' \
  -e "ssh -i /var/lib/jenkins/.ssh/id_rsa -o StrictHostKeyChecking=accept-new" \
  /vagrant/ vagrant@192.168.56.10:/opt/portfolio/

ssh -i /var/lib/jenkins/.ssh/id_rsa -o StrictHostKeyChecking=accept-new vagrant@192.168.56.10 \
  'cd /opt/portfolio && ./infrastructure/deploy.sh'
