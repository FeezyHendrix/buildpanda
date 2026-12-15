variable "region" {
  description = "AWS region for everything in this stack."
  type        = string
  default     = "eu-west-2"
}

variable "name" {
  description = "Prefix for resource names."
  type        = string
  default     = "bp-label"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,20}$", var.name))
    error_message = "Use 3 to 21 lowercase letters, digits or hyphens, starting with a letter."
  }
}

variable "domain_name" {
  description = "Public hostname of the labeling tool."
  type        = string
  default     = "label.buildpanda.io"
}

variable "vpc_cidr" {
  description = "CIDR block for the dedicated VPC."
  type        = string
  default     = "10.40.0.0/16"

  validation {
    condition     = can(cidrhost(var.vpc_cidr, 0))
    error_message = "vpc_cidr must be a valid IPv4 CIDR block."
  }
}

variable "enable_https" {
  description = <<-EOT
    Leave false for the first apply. Set to true after the two DNS records from
    the outputs exist. Terraform then waits for the certificate and opens the
    HTTPS listener with the login in front.
  EOT
  type        = bool
  default     = false
}

variable "allowed_cidrs" {
  description = <<-EOT
    Optional IP allowlist, for example ["203.0.113.10/32"]. Empty means the
    login is the only gate. Once set, every other address is blocked at the WAF.
    Only use addresses that are static.
  EOT
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for c in var.allowed_cidrs : can(cidrhost(c, 0))])
    error_message = "Every entry must be a valid IPv4 CIDR, for example 203.0.113.10/32."
  }
}

variable "login_emails" {
  description = "People who get a login. Cognito emails each one a temporary password."
  type        = set(string)
  default     = []
}

variable "session_hours" {
  description = "How long a login lasts before the load balancer asks again."
  type        = number
  default     = 12

  validation {
    condition     = var.session_hours >= 1 && var.session_hours <= 168
    error_message = "session_hours must be between 1 and 168."
  }
}

variable "instance_type" {
  description = "Labeling server size. CVAT with its analytics stack wants about 16 GB."
  type        = string
  default     = "t3.xlarge"
}

variable "root_volume_gb" {
  description = "Server disk in GB. Holds Docker images, CVAT data and the tile mirror."
  type        = number
  default     = 200
}

variable "cvat_version" {
  description = "CVAT release tag. Its bundled Postgres major version must match db_engine_version."
  type        = string
  default     = "v2.86.0"
}

variable "db_engine_version" {
  description = "Postgres major version. CVAT v2.86.0 ships with Postgres 15."
  type        = string
  default     = "15"
}

variable "db_instance_class" {
  description = "RDS instance class."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_allocated_storage_gb" {
  description = "Starting database disk in GB. It grows on its own up to 100 GB."
  type        = number
  default     = 20
}

variable "db_password_version" {
  description = "Bump this number to generate and store a new database password."
  type        = number
  default     = 1
}

variable "tile_sync_minutes" {
  description = "How often the server copies new tiles from S3 into the CVAT file share."
  type        = number
  default     = 5
}

variable "deletion_protection" {
  description = "Guards the database, load balancer, server and login pool against deletion."
  type        = bool
  default     = true
}
