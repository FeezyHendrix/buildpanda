# The labeling server: one EC2 instance in a private subnet running CVAT with
# Docker Compose. No public address, no SSH. Use SSM Session Manager for a shell.

data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"
}

resource "aws_instance" "app" {
  ami                    = data.aws_ssm_parameter.ubuntu.insecure_value
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.private[0].id
  vpc_security_group_ids = [aws_security_group.app.id]
  iam_instance_profile   = aws_iam_instance_profile.app.name

  disable_api_termination = var.deletion_protection

  # IMDSv2 only, hop limit 1: containers cannot reach the instance credentials.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_gb
    encrypted             = true
    delete_on_termination = true

    tags = merge(local.tags, {
      Name   = "${var.name}-server"
      Backup = "${var.name}-daily"
    })
  }

  user_data = templatefile("${path.module}/scripts/server-bootstrap.sh.tftpl", {
    region           = var.region
    domain_name      = var.domain_name
    vpc_cidr         = var.vpc_cidr
    cvat_version     = var.cvat_version
    db_host          = aws_db_instance.this.address
    db_name          = local.db_name
    db_user          = local.db_user
    db_secret_arn    = aws_secretsmanager_secret.db.arn
    admin_secret_arn = aws_secretsmanager_secret.cvat_admin.arn
    admin_email      = "admin@${var.domain_name}"
    derived_bucket   = aws_s3_bucket.this["derived"].bucket
    sync_minutes     = var.tile_sync_minutes
  })

  tags = { Name = "${var.name}-server" }

  lifecycle {
    # A newer Ubuntu image or an edited bootstrap script must not replace a
    # running server. Rebuild on purpose with: terraform apply -replace=aws_instance.app
    ignore_changes = [ami, user_data]
  }

  # The bootstrap needs outbound internet, the database password and its policy.
  depends_on = [
    aws_route.private_nat,
    aws_route_table_association.private,
    aws_vpc_endpoint.s3,
    aws_secretsmanager_secret_version.db,
    aws_iam_role_policy.app,
    aws_iam_role_policy_attachment.app_ssm,
  ]
}

# Daily snapshot of the server disk, kept for a week.
resource "aws_dlm_lifecycle_policy" "server_disk" {
  description        = "Daily snapshots of the labeling server disk"
  execution_role_arn = aws_iam_role.dlm.arn
  state              = "ENABLED"

  policy_details {
    resource_types = ["VOLUME"]

    target_tags = {
      Backup = "${var.name}-daily"
    }

    schedule {
      name      = "daily"
      copy_tags = true

      create_rule {
        interval      = 24
        interval_unit = "HOURS"
        times         = ["01:30"]
      }

      retain_rule {
        count = 7
      }
    }
  }
}
