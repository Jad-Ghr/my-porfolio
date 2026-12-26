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
PRIVATE_INTERFACE="$(ip -o -4 route show to 192.168.56.0/24 | awk '{print $3}' | head -n1)"
if [[ -z "$PRIVATE_INTERFACE" ]]; then
  echo "Unable to identify VM1 private-network interface" >&2
  exit 1
fi
echo "Using VM1 private interface: ${PRIVATE_INTERFACE}"
ufw --force delete allow in on enp0s8 to any port 8080 proto tcp >/dev/null 2>&1 || true
ufw allow in on "$PRIVATE_INTERFACE" to any port 8080 proto tcp
ufw --force enable

install -d -m 0755 -o vagrant -g vagrant /opt/portfolio
rsync -a --delete --exclude '.git' --exclude 'node_modules' --exclude 'frontend/dist' /vagrant/ /opt/portfolio/
chown -R vagrant:vagrant /opt/portfolio
chmod 0755 /opt/portfolio/infrastructure/deploy.sh
find /opt/portfolio/infrastructure -maxdepth 1 -type f -name '*.sh' -exec chmod 0755 {} +

cd /opt/portfolio
if [[ ! -f .env ]]; then
  if [[ -f /vagrant/.env ]]; then
    cp /vagrant/.env .env
  else
    cp .env.example .env
  fi
fi
chmod 600 .env
sed -i 's|^CORS_ORIGINS=.*|CORS_ORIGINS=http://192.168.56.10:8080,http://127.0.0.1:8080|' .env

./infrastructure/deploy.sh
