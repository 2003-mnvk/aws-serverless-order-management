# AWS Serverless Order Management System

## Project Overview
A serverless order management application built using AWS services. It provides APIs for managing users and orders, stores order data in DynamoDB, uploads documents to S3, and supports event-driven processing.

## Architecture

API Client → API Gateway → AWS Lambda → DynamoDB

<img width="2016" height="1456" alt="image" src="https://github.com/user-attachments/assets/e6af654e-a0de-4d7f-9e4f-034ad528457a" />

Additional integrations:
- Amazon S3 — Document storage
- Amazon EventBridge — Event publishing and routing
- Amazon SQS — Asynchronous message delivery
- Amazon SNS — Notifications
- Amazon CloudWatch — Logs, monitoring and alarms
- AWS IAM — Access control
- GitHub Actions — CI/CD workflow testing

## AWS Services Used

| Service | Purpose |
|---|---|
| API Gateway | HTTP API endpoints |
| Lambda | Serverless business logic |
| DynamoDB | Users and orders database |
| S3 | Document storage |
| EventBridge | Event-driven architecture |
| SQS | Message queuing |
| SNS | Notifications |
| CloudWatch | Monitoring and logging |
| IAM | Permissions and security |
| GitHub Actions | Workflow automation |

## Implemented Features

- User CRUD operations
- Order CRUD operations
- Email-based user lookup
- DynamoDB queries and pagination
- Order event publishing
- S3 document upload and retrieval
- EventBridge-to-Lambda event processing
- EventBridge-to-SQS message delivery
- CloudWatch logging and alarms
- SNS notification configuration
- GitHub Actions manual workflow execution


## Local Setup

### Prerequisites
- Node.js
- npm
- AWS account and configured AWS credentials

### Install Lambda Dependencies

Navigate to the Lambda directory:

```bash
cd lambda
npm install
```

### Lambda Configuration
The Lambda function uses AWS SDK for JavaScript v3 and the following services:
- DynamoDB
- Amazon EventBridge
- Amazon S3

AWS credentials and permissions must be configured securely before running or deploying the function.


## Region
Asia Pacific (Sydney) — ap-southeast-2

## CI/CD Status
A GitHub Actions workflow was created and manually tested successfully. Automatic AWS Lambda deployment using OIDC remains a planned enhancement.

## Learning Outcomes
- Serverless application architecture
- AWS IAM and least-privilege permissions
- DynamoDB data modelling and querying
- Event-driven application design
- Object storage using S3
- Monitoring using CloudWatch
- CI/CD fundamentals using GitHub Actions

## Future Improvements
- Complete automated Lambda deployment
- Complete EventBridge-to-Lambda processor integration
- Add automated API tests
- Implement infrastructure provisioning using CloudFormation

## Repository Structure

```text
aws-serverless-order-management/
├── lambda/
│   ├── index.js
│   └── eventbridge-processor.py
├── configs/
│   ├── apigateway.json
│   └── dynamodb.json
├── docs/
│   └── project-summary.md
├── .github/
│   └── workflows/
│       └── deploy-lambda.yml
├── .gitignore
└── README.md
```


## Author

**Madda Naga Venkata Karthikeya**

- GitHub: https://github.com/2003-mnvk
- LinkedIn: https://www.linkedin.com/in/mnvkarthikeya/
- Project Repository: https://github.com/2003-mnvk/aws-serverless-order-management

*Built as a hands-on AWS cloud learning and portfolio project.*



