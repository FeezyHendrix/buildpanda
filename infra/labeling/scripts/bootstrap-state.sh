#!/usr/bin/env bash
# Creates the S3 bucket that holds the Terraform state for this stack and writes
# backend.hcl next to the .tf files. Run once per AWS account. Safe to re-run.
#
#   bash scripts/bootstrap-state.sh            # uses eu-west-2
#   bash scripts/bootstrap-state.sh eu-west-1  # another region
set -euo pipefail

REGION="${1:-eu-west-2}"
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
BUCKET="bp-label-tfstate-${ACCOUNT_ID}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  echo "state bucket already exists: $BUCKET"
else
  echo "creating state bucket: $BUCKET ($REGION)"
  if [ "$REGION" = "us-east-1" ]; then
    aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" >/dev/null
  else
    aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" \
      --create-bucket-configuration "LocationConstraint=$REGION" >/dev/null
  fi
fi

aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

aws s3api put-bucket-versioning --bucket "$BUCKET" \
  --versioning-configuration Status=Enabled

aws s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

cat > "$HERE/backend.hcl" <<EOF
bucket       = "$BUCKET"
key          = "labeling/terraform.tfstate"
region       = "$REGION"
encrypt      = true
use_lockfile = true
EOF

echo "wrote $HERE/backend.hcl"

# terraform.tfvars is not in git (it holds people's emails), so the live copy is
# kept next to the state. A fresh clone gets the deployed settings from there.
# Without it, an apply would fall back to the defaults and switch HTTPS off.
SETTINGS="s3://$BUCKET/labeling/terraform.tfvars"
if [ -f "$HERE/terraform.tfvars" ]; then
  echo "keeping your local terraform.tfvars"
elif aws s3 cp "$SETTINGS" "$HERE/terraform.tfvars" --only-show-errors 2>/dev/null; then
  echo "restored terraform.tfvars from $SETTINGS"
else
  echo "no saved terraform.tfvars yet (fine for a first setup)"
fi

echo "next: terraform init -backend-config=backend.hcl"
echo "after you change terraform.tfvars, save it: aws s3 cp terraform.tfvars $SETTINGS"
