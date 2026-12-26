#!/usr/bin/env bash
set -Eeuo pipefail

apt-get update
apt-get install -y ca-certificates curl git rsync openssh-client ufw fontconfig openjdk-21-jre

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

curl -fsSL https://pkg.jenkins.io/debian-stable/jenkins.io-2026.key |
  tee /usr/share/keyrings/jenkins-keyring.asc >/dev/null
echo "deb [signed-by=/usr/share/keyrings/jenkins-keyring.asc] https://pkg.jenkins.io/debian-stable binary/" |
  tee /etc/apt/sources.list.d/jenkins.list >/dev/null
apt-get update
apt-get install -y jenkins

curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

install -d -m 0700 -o jenkins -g jenkins /var/lib/jenkins/.ssh
if [[ ! -f /home/vagrant/.ssh/id_rsa ]]; then
  sudo -u vagrant ssh-keygen -t ed25519 -N '' -f /home/vagrant/.ssh/id_rsa
fi
install -m 0600 -o jenkins -g jenkins /home/vagrant/.ssh/id_rsa /var/lib/jenkins/.ssh/id_rsa
install -m 0644 -o jenkins -g jenkins /home/vagrant/.ssh/id_rsa.pub /var/lib/jenkins/.ssh/id_rsa.pub

ssh-keyscan -H 192.168.56.10 >>/var/lib/jenkins/.ssh/known_hosts
chown jenkins:jenkins /var/lib/jenkins/.ssh/known_hosts
chmod 0600 /var/lib/jenkins/.ssh/known_hosts

VM1_KEY=/vagrant/.vagrant/machines/portfolio-vm1/virtualbox/private_key
if [[ -f "$VM1_KEY" ]]; then
  ssh -i "$VM1_KEY" -o StrictHostKeyChecking=accept-new vagrant@192.168.56.10 \
    "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >>~/.ssh/authorized_keys && sort -u ~/.ssh/authorized_keys -o ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys" \
    </home/vagrant/.ssh/id_rsa.pub
fi

install -d -o jenkins -g jenkins /var/lib/jenkins/jobs/portfolio
cat >/var/lib/jenkins/jobs/portfolio/config.xml <<'EOF'
<?xml version='1.1' encoding='UTF-8'?>
<flow-definition plugin="workflow-job">
  <actions/>
  <description>Build and deploy the portfolio to VM 1</description>
  <keepDependencies>false</keepDependencies>
  <properties/>
  <definition class="org.jenkinsci.plugins.workflow.cps.CpsFlowDefinition" plugin="workflow-cps">
    <script>pipeline {
  agent any
  options { timestamps(); disableConcurrentBuilds() }
  stages {
    stage('Build and Test') {
      steps {
        sh '/vagrant/infrastructure/vagrant-deploy.sh'
      }
    }
  }
}</script>
    <sandbox>true</sandbox>
  </definition>
  <triggers/>
  <disabled>false</disabled>
</flow-definition>
EOF
chown -R jenkins:jenkins /var/lib/jenkins/jobs/portfolio

mkdir -p /var/lib/jenkins/init.groovy.d
cat >/var/lib/jenkins/init.groovy.d/security.groovy <<'EOF'
import jenkins.model.*
import hudson.security.*

def instance = Jenkins.get()
def realm = new HudsonPrivateSecurityRealm(false)
if (realm.getAllUsers().find { it.id == "vagrant" } == null) {
  realm.createAccount("vagrant", "vagrant")
}
instance.setSecurityRealm(realm)
instance.setAuthorizationStrategy(new FullControlOnceLoggedInAuthorizationStrategy())
instance.save()
EOF
chown -R jenkins:jenkins /var/lib/jenkins/init.groovy.d

grep -q 'jenkins.install.runSetupWizard=false' /etc/default/jenkins ||
  sed -i '$a JAVA_ARGS="$JAVA_ARGS -Djenkins.install.runSetupWizard=false"' /etc/default/jenkins

systemctl enable --now jenkins

cd /vagrant
docker compose -f infrastructure/vm2-jenkins-compose.yaml up -d

ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow in on enp0s8 to any port 8080 proto tcp
ufw allow in on enp0s8 to any port 3000 proto tcp
ufw allow in on enp0s8 to any port 9090 proto tcp
ufw --force enable
