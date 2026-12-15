# The access gate. Order of checks for every request:
#   1. WAF: optional IP allowlist, plus AWS's list of known-bad addresses.
#   2. Load balancer: must be signed in with Cognito (password + authenticator app).
#   3. CVAT: its own login and roles.

# ---------------------------------------------------------------- certificate

resource "aws_acm_certificate" "this" {
  domain_name       = var.domain_name
  validation_method = "DNS"

  tags = { Name = var.domain_name }

  lifecycle {
    create_before_destroy = true
  }
}

# DNS for the domain lives outside AWS, so the validation record is added by
# hand (see the outputs). This resource only waits until the certificate is issued.
resource "aws_acm_certificate_validation" "this" {
  count = var.enable_https ? 1 : 0

  certificate_arn = aws_acm_certificate.this.arn

  timeouts {
    create = "60m"
  }
}

# ---------------------------------------------------------------------- login

resource "aws_cognito_user_pool" "this" {
  name = var.name

  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  # Every login needs an authenticator app code. No SMS.
  mfa_configuration = "ON"

  software_token_mfa_configuration {
    enabled = true
  }

  # Nobody can sign themselves up. Add people through var.login_emails.
  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  password_policy {
    minimum_length                   = 12
    require_lowercase                = true
    require_uppercase                = true
    require_numbers                  = true
    require_symbols                  = false
    temporary_password_validity_days = 7
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }

  deletion_protection = var.deletion_protection ? "ACTIVE" : "INACTIVE"
}

resource "aws_cognito_user_pool_domain" "this" {
  domain                = "${var.name}-${local.account_id}"
  user_pool_id          = aws_cognito_user_pool.this.id
  managed_login_version = 1
}

resource "aws_cognito_user_pool_client" "alb" {
  name         = "${var.name}-alb"
  user_pool_id = aws_cognito_user_pool.this.id

  generate_secret                      = true
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["openid", "email"]
  supported_identity_providers         = ["COGNITO"]
  callback_urls                        = ["https://${var.domain_name}/oauth2/idpresponse"]
  prevent_user_existence_errors        = "ENABLED"
}

resource "aws_cognito_user" "login" {
  for_each = var.login_emails

  user_pool_id = aws_cognito_user_pool.this.id
  username     = each.value

  attributes = {
    email          = each.value
    email_verified = "true"
  }

  # Cognito emails the temporary password straight to the person.
  desired_delivery_mediums = ["EMAIL"]
}

# -------------------------------------------------------------- load balancer

resource "aws_lb" "this" {
  name               = var.name
  load_balancer_type = "application"
  internal           = false
  subnets            = aws_subnet.public[*].id
  security_groups    = [aws_security_group.alb.id]

  idle_timeout               = 300
  drop_invalid_header_fields = true
  enable_deletion_protection = var.deletion_protection
}

resource "aws_lb_target_group" "cvat" {
  name        = var.name
  port        = 8080
  protocol    = "HTTP"
  target_type = "instance"
  vpc_id      = aws_vpc.this.id

  deregistration_delay = 30

  # Public CVAT endpoint, routed without a Host header check by the override
  # compose file on the server.
  health_check {
    path                = "/api/server/about"
    matcher             = "200"
    interval            = 30
    timeout             = 10
    healthy_threshold   = 2
    unhealthy_threshold = 5
  }
}

resource "aws_lb_target_group_attachment" "cvat" {
  target_group_arn = aws_lb_target_group.cvat.arn
  target_id        = aws_instance.app.id
  port             = 8080
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.this.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type = "redirect"

    redirect {
      port        = "443"
      protocol    = "HTTPS"
      status_code = "HTTP_301"
    }
  }
}

resource "aws_lb_listener" "https" {
  count = var.enable_https ? 1 : 0

  load_balancer_arn = aws_lb.this.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = aws_acm_certificate_validation.this[0].certificate_arn

  default_action {
    order = 1
    type  = "authenticate-cognito"

    authenticate_cognito {
      user_pool_arn              = aws_cognito_user_pool.this.arn
      user_pool_client_id        = aws_cognito_user_pool_client.alb.id
      user_pool_domain           = aws_cognito_user_pool_domain.this.domain
      on_unauthenticated_request = "authenticate"
      scope                      = "openid email"
      session_timeout            = var.session_hours * 3600
    }
  }

  default_action {
    order            = 2
    type             = "forward"
    target_group_arn = aws_lb_target_group.cvat.arn
  }
}

# ------------------------------------------------------------------------ WAF

resource "aws_wafv2_ip_set" "allowed" {
  name               = "${var.name}-allowed"
  description        = "Addresses allowed to reach the labeling tool, from var.allowed_cidrs"
  scope              = "REGIONAL"
  ip_address_version = "IPV4"
  addresses          = var.allowed_cidrs
}

resource "aws_wafv2_web_acl" "this" {
  name        = var.name
  description = "Labeling tool: optional IP allowlist and AWS IP reputation list"
  scope       = "REGIONAL"

  # With an allowlist: block by default and let listed addresses in.
  # Without one: allow by default, and the login is the gate.
  default_action {
    dynamic "allow" {
      for_each = local.ip_allowlist_on ? [] : [1]
      content {}
    }

    dynamic "block" {
      for_each = local.ip_allowlist_on ? [1] : []
      content {}
    }
  }

  # Known-bad addresses are dropped first, even if they are on the allowlist.
  rule {
    name     = "aws-ip-reputation"
    priority = 1

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesAmazonIpReputationList"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "${var.name}-ip-reputation"
      sampled_requests_enabled   = true
    }
  }

  dynamic "rule" {
    for_each = local.ip_allowlist_on ? [1] : []

    content {
      name     = "allow-listed-addresses"
      priority = 2

      action {
        allow {}
      }

      statement {
        ip_set_reference_statement {
          arn = aws_wafv2_ip_set.allowed.arn
        }
      }

      visibility_config {
        cloudwatch_metrics_enabled = true
        metric_name                = "${var.name}-allowed"
        sampled_requests_enabled   = true
      }
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = var.name
    sampled_requests_enabled   = true
  }
}

resource "aws_wafv2_web_acl_association" "alb" {
  resource_arn = aws_lb.this.arn
  web_acl_arn  = aws_wafv2_web_acl.this.arn
}
