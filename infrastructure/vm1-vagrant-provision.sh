#!/usr/bin/env bash
set -Eeuo pipefail

apt-get update
apt-get install -y ca-certificates curl git ufw rsync openssh-server

install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

. /etc/os-release
cat >/etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
usermod -aG docker vagrant

ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow in on enp0s8 to any port 8080 proto tcp
ufw --force enable

install -d -m 0755 -o vagrant -g vagrant /opt/portfolio
rsync -a --delete --exclude '.git' --exclude 'node_modules' --exclude 'frontend/dist' /vagrant/ /opt/portfolio/
chown -R vagrant:vagrant /opt/portfolio

cd /opt/portfolio
if [[ ! -f .env ]]; then
  cp .env.example .env
fi
chmod 600 .env
sed -i 's|^CORS_ORIGINS=.*|CORS_ORIGINS=http://192.168.56.10:8080,http://127.0.0.1:8080|' .env

./infrastructure/deploy.sh
