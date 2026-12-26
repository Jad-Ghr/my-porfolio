# Portfolio Architecture and Operations Guide

## Purpose

This project runs a full-stack portfolio application on two Ubuntu virtual
machines managed by Vagrant and VirtualBox:

- **VM1** serves the portfolio website and API.
- **VM2** runs Jenkins and management services for build automation and
  monitoring.

The host Windows machine controls both VMs. Jenkins may also deploy changes
automatically after a GitHub push, but only when GitHub webhook credentials
and an externally protected Jenkins URL are configured.

## Repository layout

| Path | Responsibility |
| --- | --- |
| `frontend/` | React/Vite browser application |
| `backend/` | Node.js API |
| `compose.yaml` | Production containers for VM1 |
| `Vagrantfile` | VM definitions, networks, resources, ports and provisioners |
| `infrastructure/vm1-vagrant-provision.sh` | Installs Docker and deploys VM1 |
| `infrastructure/vm2-vagrant-provision.sh` | Installs Jenkins and deploys VM2 services |
| `infrastructure/vm2-jenkins-compose.yaml` | Jenkins tunnel, Prometheus and Grafana |
| `infrastructure/deploy.sh` | Builds and starts VM1 application containers |
| `infrastructure/vagrant-deploy.sh` | Manual Jenkins-side test, build and deployment |
| `Jenkinsfile` | Jenkins test, build and VM1 deployment pipeline |
| `.env.example` | Template for application and infrastructure settings |
| `.env` | Local secrets and environment-specific values; never commit it |

## System topology

```mermaid
flowchart LR
    Browser[Browser on host]
    GitHub[GitHub repository]
    Host[Windows host]

    subgraph VBox[VirtualBox private network]
        subgraph VM1[portfolio-vm1 - 192.168.56.10]
            Nginx[Nginx port 8080]
            Frontend[Frontend container]
            Backend[Backend container port 3001]
            Cloudflared1[Optional portfolio tunnel]
        end

        subgraph VM2[portfolio-vm2 - 192.168.56.11]
            Jenkins[Jenkins port 8080]
            Prometheus[Prometheus port 9090]
            Grafana[Grafana port 3000]
            Cloudflared2[Optional Jenkins tunnel]
        end
    end

    Browser -->|127.0.0.1:8080| Nginx
    Browser -->|192.168.56.11:8080| Jenkins
    Browser -->|127.0.0.1:3000| Grafana
    Browser -->|127.0.0.1:9090| Prometheus

    Host -->|Vagrant SSH| VM1
    Host -->|Vagrant SSH| VM2
    VM2 -->|SSH and rsync| VM1
    GitHub -->|Push webhook| Cloudflared2
    Cloudflared2 --> Jenkins
    Cloudflared1 --> Nginx
    Nginx --> Frontend
    Nginx -->|/api requests| Backend
```

## Virtual machines

### VM1: portfolio-web

VM1 is the runtime server.

**Addressing**

- Private IP: `192.168.56.10`
- Host-bound portfolio port: `127.0.0.1:8080`
- Guest application port: `8080`

**Provisioned software**

- Ubuntu 24.04
- Docker Engine and Docker Compose
- OpenSSH server
- rsync
- UFW firewall

**Docker containers**

| Container | Image/source | Purpose |
| --- | --- | --- |
| `frontend` | Local Nginx build | Serves React and reverse-proxies API requests |
| `backend` | Local Node 22 build | Runs the portfolio API |
| `cloudflared` | Cloudflare image | Optional public portfolio tunnel |

The backend stores contact messages in the `contact-data` Docker volume.

Nginx receives requests on port 8080:

- `/health` returns a simple health response.
- `/api/*` is proxied to the backend on port 3001.
- All other paths fall back to `index.html` for React routing.

### VM2: portfolio-management

VM2 is the build and operations server.

**Addressing**

- Private IP: `192.168.56.11`
- Jenkins private URL: `http://192.168.56.11:8080`
- Grafana host port: `127.0.0.1:3000`
- Prometheus host port: `127.0.0.1:9090`

**Provisioned software**

- Ubuntu 24.04
- Jenkins
- Java 21
- Node.js 22
- Docker Engine and Docker Compose
- OpenSSH client
- rsync
- UFW firewall

**Management services**

| Service | Host URL | Purpose |
| --- | --- | --- |
| Jenkins | `http://192.168.56.11:8080` | CI/CD job execution |
| Grafana | `http://127.0.0.1:3000` | Dashboards |
| Prometheus | `http://127.0.0.1:9090` | Metrics collection |

The Jenkins package is held to prevent unintended package upgrades. The
Vagrant script preserves the Jenkins plugin directory instead of deleting it.

## Application architecture

The frontend is built in a Node 22 container and copied into Nginx. Nginx is
the public HTTP entry point on VM1.

The backend is built separately and runs as the `node` user inside a Node 22
container. It exposes its health endpoint at `/api/health` and stores contact
data under `/app/data`.

Docker Compose health checks prevent the frontend and deployment from
considering the backend healthy until it responds successfully.

## CI/CD architecture

The Jenkins pipeline is defined by `Jenkinsfile`.

1. GitHub push traffic reaches Jenkins through the optional Cloudflare tunnel,
   or Jenkins can be triggered manually.
2. Jenkins checks out the repository.
3. Jenkins runs `npm ci` and the test suites.
4. Jenkins builds the backend and frontend.
5. Jenkins copies the project to VM1 using the Jenkins SSH key.
6. Jenkins connects to VM1 and runs `infrastructure/deploy.sh`.
7. VM1 rebuilds the Docker images and recreates containers.

The Jenkins job is loaded from SCM and uses `Jenkinsfile` from the `main`
branch:

- Repository: `Jad-Ghr/my-porfolio`
- Jenkins job: `portfolio`
- SSH destination: `vagrant@192.168.56.10`
- VM1 deployment directory: `/opt/portfolio`

VM2 adds the Jenkins public key to VM1's `authorized_keys` during
provisioning. Host-key checking is enabled for deployment traffic.

## Networking

Both VMs are attached to VirtualBox host-only network `192.168.56.0/24`.

| Connection | Port | Host access |
| --- | --- | --- |
| Portfolio | VM1 `8080` | `127.0.0.1:8080` |
| Jenkins | VM2 `8080` | `192.168.56.11:8080` |
| Grafana | VM2 `3000` | `127.0.0.1:3000` |
| Prometheus | VM2 `9090` | `127.0.0.1:9090` |
| SSH | VM1 and VM2 `22` | Vagrant SSH |

VM2 detects the private-network interface dynamically instead of assuming
`enp0s8`. VM1 and VM2 apply UFW rules for SSH and their private-network HTTP
ports.

## Prerequisites

Install these on Windows:

- VirtualBox
- Vagrant
- Node.js 22, for local npm commands
- Git
- PowerShell

Virtualization must be enabled in BIOS/UEFI. Hyper-V conflicts should be
resolved according to the VirtualBox and Windows configuration in use.

Run commands from the project root:

```powershell
cd "C:\Users\jadgh\OneDrive\Desktop\New folder"
```

## Initial configuration

Copy the environment template:

```powershell
Copy-Item .env.example .env
```

At minimum, set a unique Jenkins password:

```dotenv
JENKINS_ADMIN_PASSWORD=<long-random-password>
JENKINS_PUBLIC_URL=
JENKINS_TUNNEL_TOKEN=
JENKINS_ACCESS_PROTECTED=false
GITHUB_TOKEN=
TUNNEL_TOKEN=
```

Generate a strong password in PowerShell:

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes).TrimEnd('=')
```

Do not use `vagrant` as the Jenkins password.

Do not commit `.env`. It contains credentials and environment-specific secrets.
Revoke any token that was previously exposed, generate a replacement, and use
the replacement only locally.

## Starting the environment

Create and provision both VMs:

```powershell
vagrant up
```

Or use the npm alias:

```powershell
npm run vagrant:up
```

VM1 and VM2 provisioning is run automatically on first creation.

To rerun provisioning after script or environment changes:

```powershell
vagrant provision portfolio-vm1
vagrant provision portfolio-vm2
```

To rebuild all VMs from scratch:

```powershell
vagrant destroy -f
vagrant up
```

Destroying VMs removes their local Jenkins configuration and Docker data
except for data stored on the host or external backups.

## Accessing the environment

Open:

- Portfolio: `http://127.0.0.1:8080`
- Jenkins: `http://192.168.56.11:8080`
- Grafana: `http://127.0.0.1:3000`
- Prometheus: `http://127.0.0.1:9090`

Jenkins login:

- Username: `vagrant`
- Password: value of `JENKINS_ADMIN_PASSWORD` in `.env`

SSH into VM1 or VM2:

```powershell
npm run vagrant:vm1
npm run vagrant:vm2
```

Or use Vagrant directly:

```powershell
vagrant ssh portfolio-vm1
vagrant ssh portfolio-vm2
```

## Manual deployment

Build locally and deploy from VM2:

```powershell
npm run vagrant:deploy
```

This invokes `/vagrant/infrastructure/vagrant-deploy.sh` on VM2. That script:

1. Runs `npm ci`.
2. Runs tests.
3. Builds the application.
4. Copies the project to `/opt/portfolio` on VM1.
5. Runs VM1's `infrastructure/deploy.sh`.

## VM1 deployment details

VM1 deployment performs:

```bash
docker compose pull
docker compose build --pull
docker compose up -d --remove-orphans
docker compose ps
```

The deployment starts the portfolio tunnel only when `TUNNEL_TOKEN` is set.

VM1 environment files remain on the VM:

- `/opt/portfolio/.env`
- `/opt/portfolio/compose.yaml`

VM1 is provisioned with SSH and Docker access for the `vagrant` user.

## Jenkins webhook setup

The Jenkins push trigger is configured in the provisioned `portfolio` job.
Automatic GitHub webhook creation requires a public, protected Jenkins URL.

### 1. Protect Jenkins with Cloudflare Access

Before setting a public Jenkins URL:

1. Create a Cloudflare Tunnel for VM2.
2. Route the Jenkins hostname to `http://127.0.0.1:8080` on VM2.
3. Create a Cloudflare Access application for the Jenkins hostname.
4. Restrict access using an identity policy such as email allowlist or SSO.
5. Confirm the public URL is reachable through Access.

Cloudflare Access is infrastructure policy; the Vagrant script cannot verify
whether Access was configured correctly.

### 2. Configure `.env`

Set:

```dotenv
JENKINS_PUBLIC_URL=https://jenkins.example.com
JENKINS_TUNNEL_TOKEN=<VM2 tunnel token>
JENKINS_ACCESS_PROTECTED=true
GITHUB_TOKEN=<fine-grained GitHub token>
```

The GitHub token must have repository administration permissions for webhook
management. `GITHUB_TOKEN` is used only by the provisioning script and should
be kept out of Jenkins job logs and source control.

### 3. Reprovision VM2

```powershell
vagrant provision portfolio-vm2
```

The provisioner:

- Starts the Jenkins tunnel when `JENKINS_TUNNEL_TOKEN` is set.
- Sets the Jenkins public URL.
- Checks existing GitHub webhooks.
- Creates `https://jenkins.example.com/github-webhook/` when needed.

The provisioner refuses public Jenkins configuration unless:

- `JENKINS_PUBLIC_URL` is set.
- `JENKINS_TUNNEL_TOKEN` is set.
- `JENKINS_ACCESS_PROTECTED=true`.
- `JENKINS_ADMIN_PASSWORD` is set and is not `vagrant`.

The Jenkins tunnel profile is removed when `JENKINS_TUNNEL_TOKEN` is empty.

## VM1 Cloudflare portfolio tunnel

To publish the portfolio, set `TUNNEL_TOKEN` in `.env` and deploy VM1:

```dotenv
TUNNEL_TOKEN=<VM1 portfolio tunnel token>
PUBLIC_HOSTNAME=www.jadghribi.qd.je
```

```powershell
npm run vagrant:deploy
```

VM1 copies the host `.env` into `/opt/portfolio/.env` if it does not already
exist. The `cloudflared` Compose profile starts only when `TUNNEL_TOKEN` is
non-empty.

## Local development

Start the frontend:

```powershell
npm run dev:frontend
```

Start the backend:

```powershell
npm run dev:backend
```

Run checks:

```powershell
npm run lint
npm run typecheck
npm run test
npm run build
```

## Monitoring

The portfolio exposes Prometheus metrics through the backend at
`/metrics`. Nginx proxies this endpoint from port 8080 on VM1 to the backend
container:

```text
http://127.0.0.1:8080/metrics
http://192.168.56.10:8080/metrics
```

Verify the endpoint locally:

```powershell
curl.exe -fsS http://127.0.0.1:8080/metrics
curl.exe -fsS http://127.0.0.1:8080/health
```

`/metrics` must contain lines such as `http_requests_total`,
`http_request_duration_seconds`, `process_cpu_seconds_total`,
`process_resident_memory_bytes`, and `process_uptime_seconds`.
`/health` must continue to return `ok`.

Verify Prometheus:

```powershell
curl.exe -fsS "http://127.0.0.1:9090/api/v1/query?query=up%7Bjob%3D%22portfolio%22%7D"
curl.exe -fsS "http://127.0.0.1:9090/api/v1/targets"
```

The target for job `portfolio` should use
`http://192.168.56.10:8080/metrics` and report `"health":"up"`.

Prometheus configuration is in:

- `infrastructure/prometheus/prometheus.yml`

Grafana and Prometheus persist data in Docker volumes:

- `prometheus-data`
- `grafana-data`

Grafana configuration is stored by the Grafana container. If dashboards need
to be recovered after VM recreation, export or provision them from source
before destroying VM2.

## Security model

- Jenkins does not use the insecure `vagrant` password.
- Jenkins credentials are supplied through `.env`.
- Public Jenkins exposure requires a Cloudflare Access decision.
- GitHub and Jenkins tokens must remain private.
- VM1 and VM2 expose management services only through host forwarded ports
  unless separate tunnels are configured.
- VM1 and VM2 SSH remain managed by Vagrant.
- Jenkins deploys to VM1 through an SSH key and strict host verification.
- UFW denies unsolicited incoming traffic.

The Jenkins package is held from unintended upgrades. Jenkins plugins must be
tested when the Jenkins package or VM is deliberately upgraded.

## Troubleshooting

### Vagrant reports the VM is locked

Wait for an active `vagrant up`, `vagrant provision`, or `vagrant ssh`
operation to finish. Do not launch concurrent Vagrant commands.

### Portfolio is unavailable

```powershell
vagrant ssh portfolio-vm1
cd /opt/portfolio
sudo docker compose ps
sudo docker compose logs --tail=100
```

### Jenkins is unavailable

```powershell
vagrant ssh portfolio-vm2
sudo systemctl status jenkins
sudo journalctl -u jenkins --no-pager -n 100
curl -I http://127.0.0.1:8080
```

### Jenkins rejects the password

Confirm `.env` has a real `JENKINS_ADMIN_PASSWORD` value:

```powershell
Select-String -Path .env -Pattern "^JENKINS_ADMIN_PASSWORD="
```

Do not print the password value in shared logs or screenshots.

### Jenkins deploys do not reach VM1

Check the private network and SSH path:

```powershell
vagrant ssh portfolio-vm2
sudo ssh -i /var/lib/jenkins/.ssh/id_rsa \
  -o StrictHostKeyChecking=yes \
  vagrant@192.168.56.10 'echo SSH_OK'
```

Confirm VM1 has the public key in:

```text
/home/vagrant/.ssh/authorized_keys
```

### Cloudflare tunnel does not connect

- Verify `JENKINS_TUNNEL_TOKEN` or `TUNNEL_TOKEN` is present.
- Verify the Cloudflare route points to the correct VM and guest port.
- Check VM2 Docker containers:

```powershell
vagrant ssh portfolio-vm2
sudo docker ps
sudo docker logs infrastructure-jenkins-tunnel-1
```

- For VM1:

```powershell
vagrant ssh portfolio-vm1
sudo docker ps
sudo docker logs <cloudflared-container-name>
```

### Firewall blocks private-network access

VM2 should list rules for `eth1` or the interface reported for
`192.168.56.0/24`.

```powershell
vagrant ssh portfolio-vm2
ip -o -4 route show to 192.168.56.0/24
sudo ufw status numbered
```

To find the URL again after restart:
vagrant ssh portfolio-vm1
cd /opt/portfolio
sudo docker compose --env-file .env -f compose.yaml --profile quick-tunnel logs quick-cloudflared