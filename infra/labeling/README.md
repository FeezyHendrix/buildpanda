# Labeling platform (CVAT on AWS)

Terraform for BuildPanda's private drawing-labeling setup: a CVAT server behind a
login gate at `label.buildpanda.io`, a managed Postgres for the labels, and four
private S3 buckets for the data.

Nothing here touches the main app. It is a separate stack in its own VPC.

## What it builds

```
labeler's browser
      |
      v
 WAF  (optional IP allowlist + AWS bad-IP list)
      |
      v
 Load balancer  (HTTPS, Cognito login with authenticator app)
      |
      v
 Private subnet:  CVAT server (EC2, Docker)  --->  Postgres (RDS)
      |
      v
 S3:  raw  /  derived  /  labels  /  models
```

| Piece | Detail |
|---|---|
| Network | Dedicated VPC, 2 public + 2 private subnets, one NAT gateway, S3 gateway endpoint |
| Server | `t3.xlarge`, Ubuntu 24.04, 200 GB disk, no public IP, no SSH (shell through SSM) |
| CVAT | Pinned to `v2.86.0`, started by systemd with Docker Compose |
| Database | RDS Postgres 15, encrypted, 14 days of point-in-time backups |
| Gate | ALB + ACM certificate + Cognito (MFA required, no self sign-up) + WAF |
| Buckets | `raw`, `derived`, `labels`, `models`. Private, versioned, encrypted, TLS only |
| Backups | Daily disk snapshot kept 7 days, S3 versioning, RDS backups |

The first apply creates 80 resources. The second (HTTPS on) adds the certificate
check, the HTTPS listener and one Cognito user per login email.

## You need

- Terraform 1.11 or newer
- AWS CLI v2, signed in to the BuildPanda account with admin rights
- Access to the DNS for `buildpanda.io` (it is hosted outside AWS)

## Set it up

```bash
cd infra/labeling

# 1. One-time: bucket for the Terraform state, writes backend.hcl
bash scripts/bootstrap-state.sh

# 2. Your settings
cp terraform.tfvars.example terraform.tfvars   # add login_emails

# 3. Build everything except HTTPS (about 15 minutes, the database is the slow part)
terraform init -backend-config=backend.hcl
terraform apply

# 4. Add the two DNS records it prints, at your DNS host
terraform output dns_records_to_add

# 5. Set enable_https = true in terraform.tfvars, then
terraform apply    # waits for the certificate, then opens HTTPS behind the login
```

The server installs Docker and CVAT by itself on first boot. Give it about 10
minutes after step 3.

`terraform.tfvars` is not in git because it holds people's emails. Keep the live
copy next to the state, so the next person applies the same settings:

```bash
aws s3 cp terraform.tfvars "s3://$(awk -F'"' '/^bucket/ {print $2}' backend.hcl)/labeling/terraform.tfvars"
```

`scripts/bootstrap-state.sh` downloads that copy when there is no local
`terraform.tfvars`. Applying without it falls back to the defaults, which would
switch HTTPS off again.

## First login

1. Open `https://label.buildpanda.io`.
2. Sign in with the email and temporary password Cognito sent you. Set a new
   password and add the authenticator app when asked.
3. You land on CVAT's own login. The first admin login is in Secrets Manager:

   ```bash
   aws secretsmanager get-secret-value --region eu-west-2 \
     --secret-id bp-label/cvat-admin --query SecretString --output text
   ```

4. In CVAT's admin page (`/admin`), create accounts for labelers and give them
   the `worker` group. Workers only see the jobs assigned to them.

To let someone new through the gate, add their email to `login_emails` and apply.

## Getting drawings into CVAT

CVAT's own S3 connector only accepts long-lived access keys, so this stack does
not use it. Instead the server copies tiles from S3 into CVAT's file share with
its own role, every 5 minutes. No keys to store.

```bash
# originals, kept as received
aws s3 cp ./plans/ s3://$(terraform output -json buckets | jq -r .raw)/project-a/ --recursive

# rendered tiles, the thing people label
aws s3 sync ./tiles/ "$(terraform output -raw tiles_prefix)project-a/"
```

Then in CVAT: Create task, choose "Connected file share", pick the files.

Suggested layout:

```
raw/<project>/<file>.pdf|.dwg
derived/tiles/<project>/<sheet>/<row>_<col>.png
derived/dxf/<project>/<file>.dxf
labels/snapshots/<date>/...
models/<run-id>/...
```

The sync only adds files. Deleting from S3 does not delete from the server.

## Day to day

```bash
# shell on the server
$(terraform output -raw server_shell_command)

# on the server
sudo tail -f /var/log/bp-bootstrap.log     # first-boot log
sudo docker ps                             # CVAT containers
sudo systemctl restart cvat                # restart CVAT
sudo systemctl start bp-sync-share         # copy tiles now
```

- **New database password:** raise `db_password_version`, apply, then
  `sudo systemctl restart cvat` on the server.
- **Upgrade CVAT:** read its release notes first. Change `cvat_version`, then on
  the server `cd /opt/cvat && sudo git fetch --depth 1 origin tag <version> && sudo git checkout <version>`,
  update the version in `/usr/local/bin/bp-cvat-up`, and restart. CVAT's bundled
  Postgres major version must stay equal to `db_engine_version`.
- **IP allowlist:** put static addresses in `allowed_cidrs` and apply. From then
  on every other address is blocked. Leave it empty if people are on mobile data
  or home broadband.

## Checks without an AWS account

```bash
terraform init -backend=false
terraform validate
terraform test        # plans the whole stack against a mocked provider
```

## Cost (London, rough)

| Item | Per month |
|---|---|
| Server `t3.xlarge` | $138 |
| NAT gateway | $35 |
| Load balancer | about $22 |
| Disk 200 GB | about $19 |
| Database `db.t4g.micro` | about $16 |
| WAF | about $7 |
| S3, secrets, snapshots | a few dollars, grows with data |

About $240 always-on. Stopping the server outside work hours cuts the biggest line.

## Security notes

- The only thing reachable from the internet is the load balancer. The login
  page is public, everything behind it needs a Cognito session.
- The database password is generated at apply time and never stored in the
  Terraform state. The Cognito app client secret is in the state, so keep the
  state bucket private (the bootstrap script sets that up).
- The server's AWS credentials are not reachable from inside the containers.
- CVAT's sign-up page is open to anyone who is already past the gate. New
  sign-ups get the basic `user` role and cannot see other people's work.

## Not in this stack yet

- The ingest job: PDF to tiles, DWG to DXF to pre-labels.
- A scheduled export of annotations to the `labels` bucket.
- GPU training. This AWS account's GPU quota is 0 until an increase is requested.
- Alarms and dashboards.

## Tear down

Set `deletion_protection = false`, apply, empty the four buckets, then
`terraform destroy`. The database leaves a final snapshot behind.
