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
- Jenkins: http://127.0.0.1:8081
- Grafana: http://127.0.0.1:3000
- Prometheus: http://127.0.0.1:9090

Jenkins local credentials:

- Username: `vagrant`
- Password: `vagrant`

The Jenkins `portfolio` job runs tests, builds the application and deploys it to VM1.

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
