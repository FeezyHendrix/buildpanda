data "aws_caller_identity" "current" {}

data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  account_id = data.aws_caller_identity.current.account_id
  azs        = slice(data.aws_availability_zones.available.names, 0, 2)

  tags = {
    Project   = "buildpanda-labeling"
    ManagedBy = "terraform"
    Stack     = var.name
  }

  # One bucket per stage of the data. The account id keeps names unique.
  buckets = {
    raw     = "${var.name}-raw-${local.account_id}"     # originals: PDF, DWG, scans
    derived = "${var.name}-derived-${local.account_id}" # DXF, rendered tiles, manifests
    labels  = "${var.name}-labels-${local.account_id}"  # annotation exports, dataset snapshots
    models  = "${var.name}-models-${local.account_id}"  # checkpoints and test reports
  }

  db_name = "cvat"
  db_user = "cvat"

  ip_allowlist_on = length(var.allowed_cidrs) > 0
}
