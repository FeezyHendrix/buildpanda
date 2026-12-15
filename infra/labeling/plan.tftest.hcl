# Offline checks. They plan the whole stack against a mocked AWS provider, so
# they need no credentials and create nothing:
#
#   terraform init -backend=false
#   terraform test

mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = {
      account_id = "123456789012"
    }
  }

  mock_data "aws_availability_zones" {
    defaults = {
      names = ["eu-west-2a", "eu-west-2b", "eu-west-2c"]
    }
  }

  mock_data "aws_ssm_parameter" {
    defaults = {
      insecure_value = "ami-0123456789abcdef0"
    }
  }

  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
    }
  }

  # The provider checks ARN formats while planning, so mocked resources need
  # realistic ARNs instead of random strings.
  mock_resource "aws_iam_role" {
    defaults = {
      arn = "arn:aws:iam::123456789012:role/mock"
    }
  }

  mock_resource "aws_s3_bucket" {
    defaults = {
      arn = "arn:aws:s3:::mock-bucket"
    }
  }

  mock_resource "aws_secretsmanager_secret" {
    defaults = {
      arn = "arn:aws:secretsmanager:eu-west-2:123456789012:secret:mock-AbCdEf"
    }
  }

  mock_resource "aws_acm_certificate" {
    defaults = {
      arn = "arn:aws:acm:eu-west-2:123456789012:certificate/00000000-0000-0000-0000-000000000000"
    }
  }

  mock_resource "aws_cognito_user_pool" {
    defaults = {
      arn = "arn:aws:cognito-idp:eu-west-2:123456789012:userpool/eu-west-2_mock00000"
    }
  }

  mock_resource "aws_lb" {
    defaults = {
      arn      = "arn:aws:elasticloadbalancing:eu-west-2:123456789012:loadbalancer/app/mock/0123456789abcdef"
      dns_name = "mock-1234567890.eu-west-2.elb.amazonaws.com"
    }
  }

  mock_resource "aws_lb_target_group" {
    defaults = {
      arn = "arn:aws:elasticloadbalancing:eu-west-2:123456789012:targetgroup/mock/0123456789abcdef"
    }
  }

  mock_resource "aws_wafv2_ip_set" {
    defaults = {
      arn = "arn:aws:wafv2:eu-west-2:123456789012:regional/ipset/mock/00000000-0000-0000-0000-000000000000"
    }
  }

  mock_resource "aws_wafv2_web_acl" {
    defaults = {
      arn = "arn:aws:wafv2:eu-west-2:123456789012:regional/webacl/mock/00000000-0000-0000-0000-000000000000"
    }
  }
}

run "first_apply_has_no_https_listener" {
  command = plan

  assert {
    condition     = length(aws_lb_listener.https) == 0
    error_message = "The HTTPS listener must wait for enable_https = true."
  }

  assert {
    condition     = length(aws_acm_certificate_validation.this) == 0
    error_message = "Certificate validation must wait for enable_https = true."
  }

  assert {
    condition     = length(aws_s3_bucket.this) == 4
    error_message = "Expected the raw, derived, labels and models buckets."
  }

  assert {
    condition     = output.ip_allowlist_enforced == false
    error_message = "With no allowed_cidrs the WAF must default to allow."
  }

  assert {
    condition     = aws_db_instance.this.publicly_accessible == false
    error_message = "The database must not be public."
  }

  # AWS rejects WAF descriptions that contain brackets or other punctuation.
  # A plan against the mock cannot see that, so check the allowed pattern here.
  assert {
    condition = alltrue([
      for d in [aws_wafv2_ip_set.allowed.description, aws_wafv2_web_acl.this.description] :
      can(regex("^[\\w+=:#@/\\-,.][\\w+=:#@/\\-,.\\s]+[\\w+=:#@/\\-,.]$", d))
    ])
    error_message = "WAF descriptions may only use letters, digits, spaces and + = : # @ / - , ."
  }
}

run "second_apply_opens_https_behind_login" {
  command = plan

  variables {
    enable_https = true
    login_emails = ["first@example.com", "second@example.com"]
  }

  assert {
    condition     = length(aws_lb_listener.https) == 1
    error_message = "enable_https = true must create the HTTPS listener."
  }

  assert {
    condition     = aws_lb_listener.https[0].default_action[0].type == "authenticate-cognito"
    error_message = "The login must be the first action on the HTTPS listener."
  }

  assert {
    condition     = length(aws_cognito_user.login) == 2
    error_message = "Each login email must get a Cognito user."
  }
}

run "allowlist_blocks_by_default" {
  command = plan

  variables {
    allowed_cidrs = ["203.0.113.10/32"]
  }

  assert {
    condition     = output.ip_allowlist_enforced == true
    error_message = "A non-empty allowlist must be enforced."
  }

  assert {
    condition     = length(aws_wafv2_web_acl.this.default_action[0].block) == 1
    error_message = "With an allowlist the WAF must block by default."
  }
}

run "rejects_a_bad_cidr" {
  command = plan

  variables {
    allowed_cidrs = ["not-an-address"]
  }

  expect_failures = [var.allowed_cidrs]
}
