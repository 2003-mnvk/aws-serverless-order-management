# Project Summary — AWS Serverless Order Management

## Objective
Build a serverless order management system using AWS managed services.

## Core Implementation
- HTTP APIs using Amazon API Gateway.
- Business logic using AWS Lambda.
- User and order storage using DynamoDB.
- Document upload and retrieval using S3.
- Order event publishing using EventBridge.
- Asynchronous message delivery using SQS.
- Notifications using SNS.
- Logging and monitoring using CloudWatch.

## Security
- Dedicated Lambda execution role.
- IAM policies for DynamoDB, S3 and EventBridge access.
- S3 Block Public Access enabled.
- GitHub CI/CD deployment authentication covered theoretically using OIDC.

## Validation
- API endpoints tested.
- DynamoDB operations tested.
- S3 upload and retrieval tested.
- EventBridge event publishing tested.
- SQS event delivery verified.
- CloudWatch logs and alarm configuration reviewed.

## Known Limitations
- EventBridge-to-Lambda processor integration remains incomplete.
- Automated GitHub-to-AWS deployment remains incomplete.
- CloudFormation infrastructure provisioning is a planned enhancement.

## Outcome
This project demonstrates practical experience with AWS serverless architecture, database operations, object storage, event-driven design, monitoring, IAM and CI/CD fundamentals.
