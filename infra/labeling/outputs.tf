output "dns_records_to_add" {
  description = "Add these two records where the domain's DNS is hosted, then set enable_https = true."
  value = concat(
    [
      for o in aws_acm_certificate.this.domain_validation_options : {
        purpose = "Proves you own the domain so AWS can issue the certificate"
        type    = o.resource_record_type
        name    = trimsuffix(o.resource_record_name, ".")
        value   = trimsuffix(o.resource_record_value, ".")
      }
    ],
    [
      {
        purpose = "Points the hostname at the load balancer"
        type    = "CNAME"
        name    = var.domain_name
        value   = aws_lb.this.dns_name
      }
    ]
  )
}

output "url" {
  description = "Where labelers sign in once HTTPS is enabled."
  value       = "https://${var.domain_name}"
}

output "https_enabled" {
  description = "False until enable_https = true has been applied."
  value       = var.enable_https
}

output "buckets" {
  description = "Bucket name for each stage of the data."
  value       = { for k, b in aws_s3_bucket.this : k => b.bucket }
}

output "tiles_prefix" {
  description = "Upload rendered tiles here. The server copies them into the CVAT file share."
  value       = "s3://${aws_s3_bucket.this["derived"].bucket}/tiles/"
}

output "server_instance_id" {
  description = "Labeling server instance id."
  value       = aws_instance.app.id
}

output "server_shell_command" {
  description = "Opens a shell on the server through SSM. No SSH key needed."
  value       = "aws ssm start-session --region ${var.region} --target ${aws_instance.app.id}"
}

output "cvat_admin_secret" {
  description = "Secrets Manager entry holding the first CVAT admin login."
  value       = aws_secretsmanager_secret.cvat_admin.name
}

output "login_user_pool_id" {
  description = "Cognito user pool that holds the people allowed through the gate."
  value       = aws_cognito_user_pool.this.id
}

output "ip_allowlist_enforced" {
  description = "True when only var.allowed_cidrs can reach the load balancer."
  value       = local.ip_allowlist_on
}
