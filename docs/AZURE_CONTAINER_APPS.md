# Azure Container Apps deployment

This is the recommended deployment when the Azure free/student subscription
does not allow virtual machines.

The production shape is:

- Next.js web app in Azure Container Apps
- NestJS API in Azure Container Apps
- Azure Database for PostgreSQL Flexible Server
- Azure Container Registry for images
- GitHub Actions with Azure OIDC
- Redis through Azure Managed Redis or another hosted Redis provider

Container Apps has a Consumption plan with a monthly free grant. The grant is
limited, and Azure Database for PostgreSQL is not an always-free service. Use
the free Azure credit for initial testing and configure a budget alert before
creating the database.

## 1. Create the Azure resources

Use one region for the resource group, registry, database, and Container Apps
environment:

```bash
az group create \
  --name RESOURCE_GROUP \
  --location centralindia

az acr create \
  --resource-group RESOURCE_GROUP \
  --name ACR_NAME \
  --sku Basic

az containerapp env create \
  --resource-group RESOURCE_GROUP \
  --name ACA_ENVIRONMENT \
  --location centralindia

az postgres flexible-server create \
  --resource-group RESOURCE_GROUP \
  --name POSTGRES_SERVER \
  --location centralindia \
  --admin-user POSTGRES_ADMIN \
  --admin-password 'USE-A-LONG-RANDOM-PASSWORD' \
  --sku-name Standard_B1ms \
  --tier Burstable \
  --storage-size 32 \
  --version 16 \
  --public-access 0.0.0.0

az postgres flexible-server db create \
  --resource-group RESOURCE_GROUP \
  --server-name POSTGRES_SERVER \
  --database-name ielts
```

`--public-access 0.0.0.0` is a simple first deployment configuration that
allows Azure services to connect. For a real institute deployment, move the
database behind private networking and restrict access.

Create two Container Apps from the Azure Portal or CLI. The first deployment
can use a public placeholder image; the workflow replaces it with the images
from ACR:

```bash
az containerapp create \
  --resource-group RESOURCE_GROUP \
  --name ACA_API_NAME \
  --environment ACA_ENVIRONMENT \
  --image mcr.microsoft.com/azuredocs/containerapps-helloworld:latest \
  --target-port 4000 \
  --ingress external \
  --cpu 0.5 \
  --memory 1Gi \
  --min-replicas 0 \
  --max-replicas 1 \
  --system-assigned

az containerapp create \
  --resource-group RESOURCE_GROUP \
  --name ACA_WEB_NAME \
  --environment ACA_ENVIRONMENT \
  --image mcr.microsoft.com/azuredocs/containerapps-helloworld:latest \
  --target-port 3000 \
  --ingress external \
  --cpu 0.5 \
  --memory 1Gi \
  --min-replicas 0 \
  --max-replicas 1 \
  --system-assigned
```

Grant both apps permission to pull from ACR:

```bash
ACR_ID=$(az acr show \
  --resource-group RESOURCE_GROUP \
  --name ACR_NAME \
  --query id \
  --output tsv)

for APP in ACA_API_NAME ACA_WEB_NAME; do
  PRINCIPAL_ID=$(az containerapp show \
    --resource-group RESOURCE_GROUP \
    --name "$APP" \
    --query identity.principalId \
    --output tsv)

  az role assignment create \
    --assignee-object-id "$PRINCIPAL_ID" \
    --assignee-principal-type ServicePrincipal \
    --scope "$ACR_ID" \
    --role AcrPull
done
```

Configure each Container App to use the registry with its system identity.
In the portal, open **Container > Registry**, select the ACR registry, and
select **System assigned managed identity**.

## 2. Configure API environment variables

Add the API values from [`deploy/api.env.example`](../deploy/api.env.example)
to the API Container App. Store credentials as Container Apps secrets and map
the runtime variables to those secrets.

Required values include:

```text
NODE_ENV=production
PORT=4000
DATABASE_URL=postgresql://...postgres.database.azure.com/ielts?sslmode=require
DIRECT_URL=postgresql://...postgres.database.azure.com/ielts?sslmode=require
JWT_ACCESS_SECRET=<long-random-value>
JWT_REFRESH_SECRET=<different-long-random-value>
CORS_ORIGIN=https://<web-app-domain>
WEB_APP_URL=https://<web-app-domain>
COOKIE_SAMESITE=lax
COOKIE_SECURE=true
REDIS_URL=<hosted-redis-connection-url>
```

The database URL must use the Azure PostgreSQL hostname and the database
created above. Keep the database password, JWT secrets, Cloudinary credentials,
SMTP password, and Redis URL out of GitHub variables and source control.

Redis is needed for attempt auto-submit jobs and session events. Azure Managed
Redis is the Azure-native option, but it is separately billed. A hosted Redis
provider can be used for development while keeping PostgreSQL on Azure.

## 3. Create the migration job

Create a manual Container Apps Job in the same environment. It should use the
API image, the same database environment variables and secrets, and run:

```text
npx prisma migrate deploy
```

Use these settings:

```text
Name: ACA_MIGRATION_JOB
Trigger: Manual
CPU: 0.25
Memory: 0.5Gi
Replica timeout: 1800 seconds
Completion count: 1
Parallelism: 1
```

The job must also have ACR pull permission. The GitHub workflow updates its
image, starts it, waits for success, and only then updates the API and web
revisions.

## 4. Configure GitHub Actions

Create these repository variables:

```text
AZURE_ACR_NAME
AZURE_RESOURCE_GROUP
AZURE_ACA_API_NAME
AZURE_ACA_WEB_NAME
AZURE_ACA_MIGRATION_JOB
NEXT_PUBLIC_API_URL=https://<api-app-fqdn-or-custom-domain>
```

Create these repository secrets:

```text
AZURE_CLIENT_ID
AZURE_TENANT_ID
AZURE_SUBSCRIPTION_ID
```

The OIDC service principal needs:

- `Contributor` on the resource group, so the workflow can update Container
  Apps and start the migration job
- `AcrPush` on the registry, so GitHub Actions can push images

Configure an Entra federated credential for this repository's `main` branch.
The workflow is `.github/workflows/deploy-azure-container-apps.yml`.

Every matching push to `main` will:

1. Install dependencies, run tests, and build all workspaces.
2. Build and push SHA-tagged API and web images to ACR.
3. Run the Prisma migration job.
4. Deploy the API and web revisions.
5. Verify the API health endpoint.

## 5. Domains and costs

Container Apps provides HTTPS FQDNs without a VM or Caddy. Set
`NEXT_PUBLIC_API_URL` to the API FQDN before the first web image build. Add
custom domains later in each Container App and update `CORS_ORIGIN`,
`WEB_APP_URL`, and `NEXT_PUBLIC_API_URL`.

Set an Azure budget alert before provisioning PostgreSQL. Container Apps can
scale to zero, but the free monthly grant is not a promise that the complete
stack will remain free. Database, Redis, registry storage, requests beyond the
grant, and always-on replicas can create charges.
