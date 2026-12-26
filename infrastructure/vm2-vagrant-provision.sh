#!/usr/bin/env bash
set -Eeuo pipefail

if [[ -f /vagrant/.env ]]; then
  set -a
  source /vagrant/.env
  set +a
fi

: "${JENKINS_ADMIN_PASSWORD:?Set JENKINS_ADMIN_PASSWORD in /vagrant/.env}"
if [[ "${JENKINS_ADMIN_PASSWORD}" == "vagrant" ]]; then
  echo "Refusing insecure Jenkins password: JENKINS_ADMIN_PASSWORD must not be 'vagrant'" >&2
  exit 1
fi
if [[ -n "${JENKINS_PUBLIC_URL:-}" && "${JENKINS_ACCESS_PROTECTED:-false}" != "true" ]]; then
  echo "Refusing public Jenkins without Cloudflare Access protection" >&2
  echo "Set JENKINS_ACCESS_PROTECTED=true only after Cloudflare Access is configured" >&2
  exit 1
fi
if [[ -n "${JENKINS_PUBLIC_URL:-}" && -z "${JENKINS_TUNNEL_TOKEN:-}" ]]; then
  echo "JENKINS_PUBLIC_URL requires JENKINS_TUNNEL_TOKEN" >&2
  exit 1
fi
if [[ -n "${JENKINS_PUBLIC_URL:-}" && -z "${GITHUB_TOKEN:-}" ]]; then
  echo "Warning: JENKINS_PUBLIC_URL is set but GITHUB_TOKEN is empty; webhook will not be created" >&2
fi

apt-get update
apt-get install -y ca-certificates curl git rsync openssh-client ufw fontconfig openjdk-21-jre jq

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
JENKINS_PACKAGE_VERSION="$(dpkg-query -W -f='${Version}' jenkins)"
JENKINS_WAR_VERSION="2.596"
JENKINS_WAR_SHA256="248C149E2E8D97E57FFE68D987F00EC46C9D125130ECC25428BDBB12660B1CE0"
curl -fsSL "https://get.jenkins.io/war/${JENKINS_WAR_VERSION}/jenkins.war" \
  -o /tmp/jenkins.war
echo "${JENKINS_WAR_SHA256}  /tmp/jenkins.war" | sha256sum -c -
install -m 0755 /tmp/jenkins.war /usr/share/java/jenkins.war
find /var/lib/jenkins/plugins -maxdepth 1 -type f -name '*.bak' -delete
apt-mark hold jenkins
echo "Jenkins package ${JENKINS_PACKAGE_VERSION}; pinned WAR ${JENKINS_WAR_VERSION}"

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
  <properties>
    <com.coravy.hudson.plugins.github.GithubProjectProperty plugin="github">
      <projectUrl>https://github.com/Jad-Ghr/my-porfolio/</projectUrl>
      <displayName></displayName>
    </com.coravy.hudson.plugins.github.GithubProjectProperty>
  </properties>
  <definition class="org.jenkinsci.plugins.workflow.cps.CpsFlowDefinition" plugin="workflow-cps">
    <script>pipeline {
  agent any
  options { disableConcurrentBuilds() }
  stages {
    stage('Checkout') {
      steps {
        git url: 'https://github.com/Jad-Ghr/my-porfolio.git', branch: 'main'
      }
    }
    stage('Test') {
      steps {
        sh '''
          rm -rf /tmp/portfolio-ci
          mkdir -p /tmp/portfolio-ci
          rsync -a --exclude .git --exclude node_modules --exclude backend/node_modules --exclude frontend/node_modules --exclude frontend/dist /vagrant/ /tmp/portfolio-ci/
          cd /tmp/portfolio-ci
          node --version
          npm ci
          npm test
        '''
      }
    }
    stage('Build') {
      steps {
        sh 'cd /tmp/portfolio-ci &amp;&amp; npm run build'
      }
    }
    stage('Deploy') {
      steps {
        sh '''
          set -eu
          rsync -az --delete \
            --exclude .git --exclude node_modules --exclude frontend/dist --exclude .env \
            -e "ssh -i ~/.ssh/id_rsa -o StrictHostKeyChecking=accept-new" \
            /vagrant/ vagrant@192.168.56.10:/opt/portfolio/
          ssh -i ~/.ssh/id_rsa -o StrictHostKeyChecking=accept-new \
            vagrant@192.168.56.10 \
            'cd /opt/portfolio &amp;&amp; bash infrastructure/deploy.sh'
        '''
      }
    }
  }
}</script>
    <sandbox>true</sandbox>
  </definition>
  <triggers>
    <com.cloudbees.jenkins.GitHubPushTrigger plugin="github">
      <spec></spec>
    </com.cloudbees.jenkins.GitHubPushTrigger>
    <hudson.triggers.SCMTrigger>
      <spec>H/1 * * * *</spec>
      <ignorePostCommitHooks>false</ignorePostCommitHooks>
    </hudson.triggers.SCMTrigger>
  </triggers>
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
def envFile = new File("/vagrant/.env")
def password = null
if (envFile.exists()) {
  def entry = envFile.readLines().find { it.startsWith("JENKINS_ADMIN_PASSWORD=") }
  if (entry != null) {
    password = entry.substring("JENKINS_ADMIN_PASSWORD=".length()).replaceAll(/^['"]|['"]$/, "")
  }
}
if (password == null || password.isBlank() || password == "vagrant") {
  throw new IllegalStateException("JENKINS_ADMIN_PASSWORD must be set to a strong, unique value")
}
def user = realm.getAllUsers().find { it.id == "vagrant" }
if (user == null) {
  realm.createAccount("vagrant", password)
} else {
  user.addProperty(hudson.security.HudsonPrivateSecurityRealm.Details.fromPlainPassword(password))
}
instance.setSecurityRealm(realm)
instance.setAuthorizationStrategy(new FullControlOnceLoggedInAuthorizationStrategy())
instance.save()

def publicUrl = null
if (envFile.exists()) {
  def entry = envFile.readLines().find { it.startsWith("JENKINS_PUBLIC_URL=") }
  if (entry != null) {
    publicUrl = entry.substring("JENKINS_PUBLIC_URL=".length()).replaceAll(/^['"]|['"]$/, "")
  }
}
if (publicUrl != null && !publicUrl.isBlank()) {
  def location = JenkinsLocationConfiguration.get()
  location.setUrl(publicUrl)
  location.save()
}
EOF
chown -R jenkins:jenkins /var/lib/jenkins/init.groovy.d

grep -q 'jenkins.install.runSetupWizard=false' /etc/default/jenkins ||
  sed -i '$a JAVA_ARGS="$JAVA_ARGS -Djenkins.install.runSetupWizard=false"' /etc/default/jenkins

systemctl enable jenkins
systemctl restart jenkins

for _ in {1..30}; do
  if curl -fsS -u "vagrant:${JENKINS_ADMIN_PASSWORD}" http://127.0.0.1:8080/login >/dev/null; then
    break
  fi
  sleep 2
done

rm -f /tmp/jenkins-cookies
CRUMB_JSON="$(curl -fsS -c /tmp/jenkins-cookies -b /tmp/jenkins-cookies \
  -u "vagrant:${JENKINS_ADMIN_PASSWORD}" http://127.0.0.1:8080/crumbIssuer/api/json)"
CRUMB_FIELD="$(jq -r '.crumbRequestField' <<<"$CRUMB_JSON")"
CRUMB="$(jq -r '.crumb' <<<"$CRUMB_JSON")"
curl -fsS -c /tmp/jenkins-cookies -b /tmp/jenkins-cookies \
  -u "vagrant:${JENKINS_ADMIN_PASSWORD}" \
  -H "$CRUMB_FIELD: $CRUMB" \
  --data-urlencode 'script=
import jenkins.model.Jenkins
def updateCenter = Jenkins.get().getUpdateCenter()
["git", "github", "workflow-aggregator", "workflow-job", "workflow-cps", "pipeline-model-definition"].each { pluginName ->
  def candidate = updateCenter.getPlugin(pluginName)
  if (candidate != null) {
    candidate.deploy(true)
  }
}
' \
  http://127.0.0.1:8080/scriptText >/dev/null

sleep 180
systemctl restart jenkins

cd /vagrant
compose_args=(-f infrastructure/vm2-jenkins-compose.yaml)
if [[ -f /vagrant/.env ]]; then
  compose_args+=(--env-file /vagrant/.env)
fi
if [[ -n "${JENKINS_TUNNEL_TOKEN:-}" ]]; then
  compose_args+=(--profile tunnel)
else
  docker compose "${compose_args[@]}" rm -sf jenkins-tunnel >/dev/null 2>&1 || true
fi
docker compose "${compose_args[@]}" up -d --remove-orphans

if [[ -n "${GITHUB_TOKEN:-}" && -n "${JENKINS_PUBLIC_URL:-}" ]]; then
  if [[ "${JENKINS_ACCESS_PROTECTED:-false}" != "true" ]]; then
    echo "Skipping GitHub webhook: Jenkins public URL is not marked Cloudflare Access protected" >&2
  else
  HOOK_URL="${JENKINS_PUBLIC_URL%/}/github-webhook/"
  HOOKS_URL="https://api.github.com/repos/Jad-Ghr/my-porfolio/hooks"
  EXISTING_HOOKS="$(curl -fsSL \
    -H "Accept: application/vnd.github+json" \
    -H "Authorization: Bearer ${GITHUB_TOKEN}" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    "$HOOKS_URL")"
  if jq -e --arg url "$HOOK_URL" 'any(.[]; .config.url == $url)' <<<"$EXISTING_HOOKS" >/dev/null; then
    echo "GitHub webhook already configured: $HOOK_URL"
  else
    HOOK_RESPONSE="$(curl -fsS -w '\n%{http_code}' \
      -H "Accept: application/vnd.github+json" \
      -H "Authorization: Bearer ${GITHUB_TOKEN}" \
      -H "X-GitHub-Api-Version: 2022-11-28" \
      "$HOOKS_URL" \
      -d "$(jq -nc --arg url "$HOOK_URL" '{name:"web",active:true,events:["push"],config:{url:$url,content_type:"json"}}')")"
    HOOK_STATUS="${HOOK_RESPONSE##*$'\n'}"
    if [[ "$HOOK_STATUS" != "201" ]]; then
      echo "Failed to create GitHub webhook: HTTP ${HOOK_STATUS}" >&2
    else
      echo "GitHub webhook configured: $HOOK_URL"
    fi
  fi
fi
fi

ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
PRIVATE_INTERFACE="$(ip -o -4 route show to 192.168.56.0/24 | awk '{print $3}' | head -n1)"
if [[ -z "$PRIVATE_INTERFACE" ]]; then
  echo "Unable to identify VM2 private-network interface" >&2
  exit 1
fi
echo "Using VM2 private interface: ${PRIVATE_INTERFACE}"
ufw --force delete allow in on enp0s8 to any port 8080 proto tcp >/dev/null 2>&1 || true
ufw --force delete allow in on enp0s8 to any port 3000 proto tcp >/dev/null 2>&1 || true
ufw --force delete allow in on enp0s8 to any port 9090 proto tcp >/dev/null 2>&1 || true
ufw allow in on "$PRIVATE_INTERFACE" to any port 8080 proto tcp
ufw allow in on "$PRIVATE_INTERFACE" to any port 3000 proto tcp
ufw allow in on "$PRIVATE_INTERFACE" to any port 9090 proto tcp
ufw --force enable
