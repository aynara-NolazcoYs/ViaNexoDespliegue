variable "project_name" {
  description = "Short project identifier used in resource names."
  type        = string
  default     = "vianexo"
}

variable "environment" {
  description = "Deployment environment."
  type        = string
  default     = "dev"
}

variable "aws_region" {
  description = "AWS region for all resources."
  type        = string
  default     = "us-east-1"
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "cluster_admin_cidrs" {
  description = "IPv4 CIDRs allowed to reach the EKS public API endpoint. Set this to your public IP /32 before applying."
  type        = list(string)
  default     = ["127.0.0.1/32"]
}

variable "eks_version" {
  description = "Kubernetes version supported by EKS."
  type        = string
  default     = "1.33"
}

variable "eks_node_instance_types" {
  description = "EC2 instance types for the small development node group."
  type        = list(string)
  default     = ["t3.small"]
}

variable "db_instance_class" {
  description = "RDS instance class. Increase for production workloads."
  type        = string
  default     = "db.t4g.micro"
}

variable "alert_email" {
  description = "Optional email address for SNS alarm notifications. The recipient must confirm the subscription."
  type        = string
  default     = ""
}

variable "api_origin_domain_name" {
  description = "Public DNS name of the ALB created by AWS Load Balancer Controller. Set after installing the controller."
  type        = string
  default     = ""
}
