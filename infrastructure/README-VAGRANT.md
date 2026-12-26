# Vagrant deployment

The Vagrant environment creates two Ubuntu virtual machines:

- `portfolio-vm1`: Docker, Nginx, React, Node.js API and optional Cloudflare Tunnel.
- `portfolio-vm2`: Jenkins, Prometheus and Grafana.

## Start

From the project root:

```powershell
vagrant up
```

Or:

```powershell
npm run vagrant:up
```

VirtualBox must be installed and available.

## URLs

- Portfolio: http://127.0.0.1:8080
- Jenkins: http://192.168.56.11:8080
- Grafana: http://127.0.0.1:3000
- Prometheus: http://127.0.0.1:9090

Set `JENKINS_ADMIN_PASSWORD` in `.env`. It must be unique and must not remain
the username/default password. Jenkins local credentials use username
`vagrant` and the value configured in `.env`.

For a public Jenkins URL, create a separate Cloudflare Tunnel route and
Cloudflare Access policy for Jenkins. Set `JENKINS_ACCESS_PROTECTED=true`
only after Access authentication is enforced. The provisioner will refuse
to expose `JENKINS_PUBLIC_URL` unless this flag and `JENKINS_TUNNEL_TOKEN`
are configured.

The Jenkins `portfolio` job runs tests, builds the application and deploys it to VM1.

## GitHub webhook

VM2's `portfolio` Jenkins job is configured to use the `Jenkinsfile` from the
`main` branch and listen for GitHub push events.

For automatic local setup, add these values to `.env`:

```dotenv
JENKINS_PUBLIC_URL=https://jenkins.example.com
JENKINS_TUNNEL_TOKEN=
GITHUB_TOKEN=
```

Configure the separate Cloudflare tunnel named by `JENKINS_TUNNEL_TOKEN` to
route `https://jenkins.example.com` to `http://127.0.0.1:8080` on VM2. Then
run `vagrant provision portfolio-vm2`. The Vagrant provisioner installs the
required Jenkins plugins, creates a GitHub push trigger and, when
`GITHUB_TOKEN` plus `JENKINS_PUBLIC_URL` are set, creates
`https://jenkins.example.com/github-webhook/` in the GitHub repository.

The GitHub token needs repository administration permissions to create
webhooks. Do not commit `.env`.

## Redeploy

```powershell
npm run vagrant:deploy
```

## SSH

```powershell
npm run vagrant:vm1
npm run vagrant:vm2
```

## Optional Cloudflare Tunnel

Set `TUNNEL_TOKEN` in `./.env` on the host after VM1 is created. VM1 copies that file to `/opt/portfolio/.env` during its initial provisioning. Redeploy with:

```powershell
npm run vagrant:deploy
```
