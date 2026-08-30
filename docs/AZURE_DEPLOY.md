# Azure deployment

This document covers the VM deployment as a manual fallback. If your Azure
free/student subscription cannot create VMs, use
[`AZURE_CONTAINER_APPS.md`](./AZURE_CONTAINER_APPS.md) instead.

This repository is prepared for a low-cost production deployment using:

- Ubuntu 24.04 x64 Azure VM
- Docker Compose for the web, API, Redis, and Caddy containers
- Azure Database for PostgreSQL Flexible Server
- Azure Container Registry (ACR)
- GitHub Actions with Azure OIDC authentication

The local `docker-compose.yml` is for development only. It starts local
Postgres and Redis and must not be used as the production database setup.

## 1. Create Azure resources

Create these resources in one region:

1. Resource group
2. Ubuntu 24.04 x64 VM, initially `Standard_B2s` or `Standard_B2ms`
3. Static public IP
4. Azure Container Registry
5. Azure Database for PostgreSQL Flexible Server
6. Optional custom domains for `app.example.com` and `api.example.com`

Use the same region for the VM and database. Start PostgreSQL with the
Burstable tier and increase it after measuring CPU, memory, and connections.
Enable automated backups. For a first deployment, allow PostgreSQL access only
from the VM's outbound IP. For a larger production deployment, use private
access through a VNet.

Do not expose ports `3000`, `4000`, `5432`, or `6379`. The VM network security
group should expose only `80`, `443`, and restricted SSH on `22`.

## 2. Bootstrap the VM

Copy `deploy/vm-bootstrap.sh` to the VM and run it as root:

```bash
sudo bash vm-bootstrap.sh
```

Assign the VM a managed identity and grant that identity the `AcrPull` role
on the registry. The deployment script uses that identity to pull images:

```bash
az vm identity assign --resource-group RESOURCE_GROUP --name VM_NAME

PRINCIPAL_ID=$(az vm show \
  --resource-group RESOURCE_GROUP \
  --name VM_NAME \
  --query identity.principalId --output tsv)

ACR_ID=$(az acr show \
  --resource-group RESOURCE_GROUP \
  --name ACR_NAME \
  --query id --output tsv)

az role assignment create \
  --assignee-object-id "$PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal \
  --scope "$ACR_ID" \
  --role AcrPull
```

Create the VM deployment directory and its private environment files:

```bash
sudo mkdir -p /opt/ielts
sudo cp deploy/api.env.example /opt/ielts/api.env
sudo cp deploy/deploy.env.example /opt/ielts/deploy.env
sudo chmod 600 /opt/ielts/api.env /opt/ielts/deploy.env
sudo nano /opt/ielts/api.env
sudo nano /opt/ielts/deploy.env
```

Fill in the Azure PostgreSQL URL, random JWT secrets, Cloudinary values, and
SMTP values. `REDIS_PASSWORD` should be a long alphanumeric value because it
is also used inside the Redis connection URL.

Edit `deploy/Caddyfile` with the real web and API hostnames. Point both DNS
records to the VM's static IP:

```text
app.example.com  A  VM_PUBLIC_IP
api.example.com  A  VM_PUBLIC_IP
```

## 3. First database release

The GitHub workflow copies `docker-compose.production.yml`, `Caddyfile`, and
`deploy-vm.sh` to `/opt/ielts` on every release. After configuring the GitHub
variables and secrets, push to `main` to perform the first release. For a
manual first release, copy those three files to `/opt/ielts` first.

Then run the migration against the empty Azure database:

```bash
cd /opt/ielts
IMAGE_TAG=FIRST_COMMIT_SHA \
ACR_NAME=ACR_NAME \
REDIS_PASSWORD=YOUR_REDIS_PASSWORD \
./deploy-vm.sh
```

Do not run the seed command on every deployment. Seed only a new empty
database, and never place production passwords in the repository.

## 4. Configure GitHub Actions

Create these repository variables:

```text
AZURE_ACR_NAME
NEXT_PUBLIC_API_URL=https://api.example.com
```

Create these repository secrets:

```text
AZURE_CLIENT_ID
AZURE_TENANT_ID
AZURE_SUBSCRIPTION_ID
AZURE_VM_HOST
AZURE_VM_USER
AZURE_VM_SSH_KEY
AZURE_VM_KNOWN_HOSTS
```

Configure an Entra federated credential for the GitHub repository and the
`main` branch. The workflow uses short-lived OIDC tokens instead of a stored
Azure client secret.

After configuration, every push to `main` will:

1. Install dependencies
2. Run shared tests
3. Build all workspaces
4. Build API and web images
5. Push SHA-tagged images to ACR
6. Copy the Compose deployment files to the VM
7. Run Prisma migrations
8. Restart the containers
9. Verify `/api/health`

The web API URL is a `NEXT_PUBLIC_` variable, so it is embedded during the
Docker build. Set the GitHub variable before the first deployment.

## 5. Production environment

The API receives its secrets from `/opt/ielts/api.env`. The web container
does not need database, Redis, JWT, Cloudinary, or SMTP secrets.

Caddy terminates HTTPS and routes:

```text
https://app.example.com  → web:3000
https://api.example.com  → api:4000
```

Keep `COOKIE_SECURE=true`, use an exact `CORS_ORIGIN`, and do not use `*` with
credentialed requests. With both subdomains under the same parent domain,
`COOKIE_SAMESITE=lax` is appropriate.

## Updating the application

For normal updates:

```bash
git add .
git commit -m "Describe the change"
git push origin main
```

GitHub Actions handles the deployment. For a schema change, the migration
runs before the new API container is started. Keep migrations backward
compatible when possible so the old and new containers can briefly coexist.

## Future scale-up

Move to Azure Container Apps when you need multiple API replicas, revision
traffic splitting, or automatic scaling. At that point Redis should move from
the VM to Azure Managed Redis. Avoid starting a new dependency on the older
Azure Cache for Redis tiers because they are being retired.
