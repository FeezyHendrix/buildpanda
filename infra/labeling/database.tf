# Managed Postgres for CVAT. The labels live here, so it gets automatic backups
# with point-in-time restore instead of sitting on the server's disk.

# Generated on the fly and passed through write-only arguments, so the password
# is never written to the plan or the state file.
ephemeral "random_password" "db" {
  length  = 32
  special = false
}

resource "aws_secretsmanager_secret" "db" {
  name                    = "${var.name}/db"
  description             = "CVAT database username and password"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "db" {
  secret_id = aws_secretsmanager_secret.db.id

  secret_string_wo = jsonencode({
    username = local.db_user
    password = ephemeral.random_password.db.result
  })
  secret_string_wo_version = var.db_password_version
}

# Empty on purpose. The server creates the first CVAT admin at boot and writes
# the password here itself, so it never passes through Terraform.
resource "aws_secretsmanager_secret" "cvat_admin" {
  name                    = "${var.name}/cvat-admin"
  description             = "First CVAT admin login, written by the server at first boot"
  recovery_window_in_days = 7
}

resource "aws_db_subnet_group" "this" {
  name        = var.name
  description = "Private subnets for the labeling database"
  subnet_ids  = aws_subnet.private[*].id
}

resource "aws_db_instance" "this" {
  identifier = "${var.name}-db"

  engine         = "postgres"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class

  allocated_storage     = var.db_allocated_storage_gb
  max_allocated_storage = 100
  storage_type          = "gp3"
  storage_encrypted     = true

  db_name             = local.db_name
  username            = local.db_user
  password_wo         = ephemeral.random_password.db.result
  password_wo_version = var.db_password_version

  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period    = 14
  copy_tags_to_snapshot      = true
  auto_minor_version_upgrade = true
  apply_immediately          = true

  deletion_protection       = var.deletion_protection
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.name}-db-final"
}
