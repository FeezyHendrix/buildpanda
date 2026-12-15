# The server's role. It uses short-lived credentials from the instance profile,
# so there are no access keys to store or leak.

data "aws_iam_policy_document" "ec2_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "app" {
  name               = "${var.name}-server"
  description        = "Labeling server: SSM access, bucket access, its own secrets"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json
}

resource "aws_iam_instance_profile" "app" {
  name = "${var.name}-server"
  role = aws_iam_role.app.name
}

# Shell access through SSM Session Manager instead of SSH.
resource "aws_iam_role_policy_attachment" "app_ssm" {
  role       = aws_iam_role.app.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "app" {
  statement {
    sid       = "ListBuckets"
    actions   = ["s3:ListBucket", "s3:GetBucketLocation"]
    resources = [for b in aws_s3_bucket.this : b.arn]
  }

  # Read everywhere. Originals stay read-only for the server.
  statement {
    sid       = "ReadObjects"
    actions   = ["s3:GetObject"]
    resources = [for b in aws_s3_bucket.this : "${b.arn}/*"]
  }

  # Write only where the server produces things.
  statement {
    sid     = "WriteDerivedAndLabels"
    actions = ["s3:PutObject", "s3:AbortMultipartUpload"]

    resources = [
      "${aws_s3_bucket.this["derived"].arn}/*",
      "${aws_s3_bucket.this["labels"].arn}/*",
    ]
  }

  statement {
    sid       = "ReadDatabaseSecret"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.db.arn]
  }

  # The server creates the first CVAT admin and files the password itself.
  statement {
    sid       = "StoreAdminSecret"
    actions   = ["secretsmanager:PutSecretValue"]
    resources = [aws_secretsmanager_secret.cvat_admin.arn]
  }
}

resource "aws_iam_role_policy" "app" {
  name   = "labeling-server"
  role   = aws_iam_role.app.id
  policy = data.aws_iam_policy_document.app.json
}

# Role for the daily disk snapshots.
data "aws_iam_policy_document" "dlm_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["dlm.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "dlm" {
  name               = "${var.name}-snapshots"
  description        = "Lets Data Lifecycle Manager snapshot the labeling server disk"
  assume_role_policy = data.aws_iam_policy_document.dlm_assume.json
}

resource "aws_iam_role_policy_attachment" "dlm" {
  role       = aws_iam_role.dlm.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSDataLifecycleManagerServiceRole"
}
