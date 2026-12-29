
import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

import {
    DynamoDBDocumentClient,
    PutCommand,
    ScanCommand,
    GetCommand,
    QueryCommand,
    UpdateCommand,
    DeleteCommand
} from "@aws-sdk/lib-dynamodb";

import {
    EventBridgeClient,
    PutEventsCommand
} from "@aws-sdk/client-eventbridge";

import {
    S3Client,
    PutObjectCommand,
    GetObjectCommand
} from "@aws-sdk/client-s3";

// DynamoDB configuration
const client = new DynamoDBClient({});
const dynamodb = DynamoDBDocumentClient.from(client);
// EventBridge configuration
const eventBridge = new EventBridgeClient({});
const EVENT_BUS_NAME = "aws-learning-orders-bus";
const s3 = new S3Client({});
const S3_BUCKET_NAME = "aws-learning-advanced-s3-388439400465";

const TABLE_NAME = "aws-learning-users";

export const handler = async (event) => {
    const method = event.requestContext?.http?.method || "GET";
    const path = event.rawPath || "/";

    // GET /health
    if (method === "GET" && path === "/health") {
        return {
            statusCode: 200,
            body: JSON.stringify({
                status: "healthy",
                service: "aws-learning-api-lambda"
            })
        };
    }

    // GET /users - Retrieve users with pagination
    if (method === "GET" && path === "/users") {
        try {
            const queryParams = event.queryStringParameters || {};
            const rawLimit = queryParams.limit;

            if (
                rawLimit !== undefined &&
                !/^\d+$/.test(rawLimit)
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Limit must be a valid positive number"
                    })
                };
            }

            const requestedLimit = rawLimit === undefined
                ? 5
                : Number(rawLimit);

            if (
                !Number.isSafeInteger(requestedLimit) ||
                requestedLimit < 1
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Limit must be between 1 and 100"
                    })
                };
            }

            const limit = Math.min(requestedLimit, 100);

            // Decode and validate pagination token
            let lastKey;

            if (queryParams.lastKey) {
                try {
                    const decodedKey = Buffer
                        .from(queryParams.lastKey, "base64")
                        .toString("utf-8");

                    lastKey = JSON.parse(decodedKey);

                    if (
                        !lastKey ||
                        typeof lastKey !== "object" ||
                        Array.isArray(lastKey) ||
                        typeof lastKey.userId !== "string" ||
                        !lastKey.userId
                    ) {
                        throw new Error("Invalid pagination key");
                    }

                } catch (error) {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Invalid pagination token"
                        })
                    };
                }
            }

            const result = await dynamodb.send(
                new ScanCommand({
                    TableName: TABLE_NAME,
                    Limit: limit,
                    ExclusiveStartKey: lastKey
                })
            );

            const nextKey = result.LastEvaluatedKey
                ? Buffer.from(
                    JSON.stringify(result.LastEvaluatedKey)
                ).toString("base64")
                : null;

            return {
                statusCode: 200,
                body: JSON.stringify({
                    count: result.Items?.length || 0,
                    users: result.Items || [],
                    nextKey
                })
            };

        } catch (error) {
            console.error("Error retrieving users:", error);

            return {
                statusCode: 500,
                body: JSON.stringify({
                    message: "Failed to retrieve users"
                })
            };
        }
    }

    // GET /users/email/{email} - Find users using EmailIndex
    if (method === "GET" && path.startsWith("/users/email/")) {
        try {
            const email = decodeURIComponent(
                path.substring("/users/email/".length)
            ).trim();

            if (!email) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Email is required"
                    })
                };
            }

            const result = await dynamodb.send(
                new QueryCommand({
                    TableName: TABLE_NAME,
                    IndexName: "EmailIndex",
                    KeyConditionExpression: "#email = :email",
                    ExpressionAttributeNames: {
                        "#email": "email"
                    },
                    ExpressionAttributeValues: {
                        ":email": email
                    }
                })
            );

            if (!result.Items || result.Items.length === 0) {
                return {
                    statusCode: 404,
                    body: JSON.stringify({
                        message: "User not found"
                    })
                };
            }

            return {
                statusCode: 200,
                body: JSON.stringify({
                    count: result.Count,
                    users: result.Items
                })
            };

        } catch (error) {
            console.error("Error finding user by email:", error);

            return {
                statusCode: 500,
                body: JSON.stringify({
                    message: "Failed to retrieve user by email"
                })
            };
        }
    }

    // GET /users/{userId} - Retrieve one user
    if (method === "GET" && path.startsWith("/users/")) {
        try {
            const userId = path.split("/")[2];

            if (!userId) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "User ID is required"
                    })
                };
            }

            const result = await dynamodb.send(
                new GetCommand({
                    TableName: TABLE_NAME,
                    Key: { userId }
                })
            );

            if (!result.Item) {
                return {
                    statusCode: 404,
                    body: JSON.stringify({
                        message: "User not found"
                    })
                };
            }

            return {
                statusCode: 200,
                body: JSON.stringify({
                    user: result.Item
                })
            };

        } catch (error) {
            console.error("Error retrieving user:", error);

            return {
                statusCode: 500,
                body: JSON.stringify({
                    message: "Failed to retrieve user"
                })
            };
        }
    }

    // POST /users - Create a new user with strict validation
    if (method === "POST" && path === "/users") {
        try {
            let user;

            try {
                user = JSON.parse(event.body || "{}");
            } catch (error) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Request body must contain valid JSON"
                    })
                };
            }

            if (
                !user ||
                typeof user !== "object" ||
                Array.isArray(user)
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Request body must be a JSON object"
                    })
                };
            }

            const allowedFields = ["name", "email"];

            const hasUnexpectedFields = Object.keys(user).some(
                field => !allowedFields.includes(field)
            );

            if (hasUnexpectedFields) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Only name and email fields are allowed"
                    })
                };
            }

            if (
                typeof user.name !== "string" ||
                typeof user.email !== "string"
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Name and email must be strings"
                    })
                };
            }

            const name = user.name.trim();
            const email = user.email.trim();

            if (name.length < 2 || name.length > 100) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Name must be between 2 and 100 characters"
                    })
                };
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (
                email.length > 254 ||
                !emailRegex.test(email)
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Please provide a valid email address"
                    })
                };
            }

            const newUser = {
                userId: randomUUID(),
                name,
                email,
                createdAt: new Date().toISOString()
            };

            await dynamodb.send(
                new PutCommand({
                    TableName: TABLE_NAME,
                    Item: newUser
                })
            );

            return {
                statusCode: 201,
                body: JSON.stringify({
                    message: "User created successfully",
                    user: newUser
                })
            };

        } catch (error) {
            console.error("Error creating user:", error);

            return {
                statusCode: 500,
                body: JSON.stringify({
                    message: "Failed to create user"
                })
            };
        }
    }

    // PUT /users/{userId} - Update an existing user
    if (method === "PUT" && path.startsWith("/users/")) {
        try {
            const userId = path.split("/")[2];

            if (!userId) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "User ID is required"
                    })
                };
            }

            let user;

            try {
                user = JSON.parse(event.body || "{}");
            } catch (error) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Request body must contain valid JSON"
                    })
                };
            }

            if (
                !user ||
                typeof user !== "object" ||
                Array.isArray(user)
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Request body must be a JSON object"
                    })
                };
            }

            const allowedFields = ["name", "email"];

            const hasUnexpectedFields = Object.keys(user).some(
                field => !allowedFields.includes(field)
            );

            if (hasUnexpectedFields) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Only name and email fields are allowed"
                    })
                };
            }

            const fields = Object.keys(user);

            if (fields.length === 0) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "At least one valid field (name or email) is required"
                    })
                };
            }

            const expressionParts = [];
            const expressionValues = {};
            const expressionNames = {};

            if (Object.prototype.hasOwnProperty.call(user, "name")) {
                if (typeof user.name !== "string") {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Name must be a string"
                        })
                    };
                }

                const name = user.name.trim();

                if (name.length < 2 || name.length > 100) {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Name must be between 2 and 100 characters"
                        })
                    };
                }

                expressionParts.push("#name = :name");
                expressionNames["#name"] = "name";
                expressionValues[":name"] = name;
            }

            if (Object.prototype.hasOwnProperty.call(user, "email")) {
                if (typeof user.email !== "string") {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Email must be a string"
                        })
                    };
                }

                const email = user.email.trim();
                const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

                if (
                    email.length > 254 ||
                    !emailRegex.test(email)
                ) {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Please provide a valid email address"
                        })
                    };
                }

                expressionParts.push("#email = :email");
                expressionNames["#email"] = "email";
                expressionValues[":email"] = email;
            }

            const result = await dynamodb.send(
                new UpdateCommand({
                    TableName: TABLE_NAME,
                    Key: { userId },
                    UpdateExpression: "SET " + expressionParts.join(", "),
                    ExpressionAttributeNames: expressionNames,
                    ExpressionAttributeValues: expressionValues,
                    ConditionExpression: "attribute_exists(userId)",
                    ReturnValues: "ALL_NEW"
                })
            );

            return {
                statusCode: 200,
                body: JSON.stringify({
                    message: "User updated successfully",
                    user: result.Attributes
                })
            };

        } catch (error) {
            console.error("Error updating user:", error);

            if (error.name === "ConditionalCheckFailedException") {
                return {
                    statusCode: 404,
                    body: JSON.stringify({
                        message: "User not found"
                    })
                };
            }

            return {
                statusCode: 500,
                body: JSON.stringify({
                    message: "Failed to update user"
                })
            };
        }
    }

    // DELETE /users/{userId} - Delete an existing user
    if (method === "DELETE" && path.startsWith("/users/")) {
        const userId = path.split("/")[2];

        try {
            if (!userId) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "User ID is required"
                    })
                };
            }

            const result = await dynamodb.send(
                new DeleteCommand({
                    TableName: TABLE_NAME,
                    Key: { userId },
                    ConditionExpression: "attribute_exists(userId)",
                    ReturnValues: "ALL_OLD"
                })
            );

            return {
                statusCode: 200,
                body: JSON.stringify({
                    message: "User deleted successfully",
                    deletedUser: result.Attributes
                })
            };

        } catch (error) {
            if (error.name === "ConditionalCheckFailedException") {
                console.warn(
                    "Delete attempted for non-existent user:",
                    userId
                );

                return {
                    statusCode: 404,
                    body: JSON.stringify({
                        message: "User not found"
                    })
                };
            }

            console.error("Unexpected error deleting user:", error);

            return {
                statusCode: 500,
                body: JSON.stringify({
                    message: "Failed to delete user"
                })
            };
        }
    }

    // GET /products
    if (method === "GET" && path === "/products") {
        return {
            statusCode: 200,
            body: JSON.stringify({
                products: [
                    { id: 101, name: "Laptop" },
                    { id: 102, name: "Mobile" }
                ]
            })
        };
    }

        // POST /orders - Create a new order
        if (method === "POST" && path === "/orders") {
            try {
                let order;
    
                try {
                    order = JSON.parse(event.body || "{}");
                } catch {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Request body must contain valid JSON"
                        })
                    };
                }
    
                if (
                    !order ||
                    typeof order !== "object" ||
                    Array.isArray(order)
                ) {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Request body must be a JSON object"
                        })
                    };
                }
    
                const allowedFields = ["customerId", "product", "amount"];
    
                if (Object.keys(order).some(
                    field => !allowedFields.includes(field)
                )) {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Only customerId, product and amount are allowed"
                        })
                    };
                }
    
                const rawCustomerId = order.customerId;
const rawProduct = order.product;
const amount = order.amount;

if (
    typeof rawCustomerId !== "string" ||
    typeof rawProduct !== "string"
) {
    return {
        statusCode: 400,
        body: JSON.stringify({
            message: "Customer ID and product must be strings"
        })
    };
}

const customerId = rawCustomerId.trim();
const product = rawProduct.trim();
    
                if (
                    typeof customerId !== "string" ||
                    customerId.length < 3 ||
                    customerId.length > 50
                ) {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Valid customerId is required"
                        })
                    };
                }
    
                if (
                    typeof product !== "string" ||
                    product.length < 2 ||
                    product.length > 100
                ) {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Product must be between 2 and 100 characters"
                        })
                    };
                }
    
                if (
                    typeof amount !== "number" ||
                    !Number.isFinite(amount) ||
                    amount <= 0
                ) {
                    return {
                        statusCode: 400,
                        body: JSON.stringify({
                            message: "Amount must be a positive number"
                        })
                    };
                }
    
                const newOrder = {
                    customerId,
                    orderId: randomUUID(),
                    product,
                    amount,
                    status: "PLACED",
                    createdAt: new Date().toISOString()
                };
    
                await dynamodb.send(
                    new PutCommand({
                        TableName: "aws-learning-orders",
                        Item: newOrder,
                        ConditionExpression:
                            "attribute_not_exists(customerId) AND attribute_not_exists(orderId)"
                    })
                );
    
                // Publish order-created event to EventBridge
try {
    const eventResponse = await eventBridge.send(
        new PutEventsCommand({
            Entries: [
                {
                    Source: "com.learning.orders",
                    DetailType: "OrderPlaced",
                    EventBusName: EVENT_BUS_NAME,
                    Detail: JSON.stringify(newOrder)
                }
            ]
        })
    );

    if (eventResponse.FailedEntryCount > 0) {
        console.error("EventBridge failed to publish order event:", eventResponse.Entries);
    } else {
        console.log("OrderPlaced event published successfully");
    }
} catch (eventError) {
    console.error("EventBridge publishing error:", eventError);
}

return {
    statusCode: 201,
    body: JSON.stringify({
        message: "Order created successfully",
        order: newOrder
    })
};
    
            } catch (error) {
                console.error("Error creating order:", error);
    
                return {
                    statusCode: 500,
                    body: JSON.stringify({
                        message: "Failed to create order"
                    })
                };
            }
        }

            // GET /orders/{customerId} - Get all customer orders
    const orderPathParts = path.split("/").filter(Boolean);

    if (
        method === "GET" &&
        orderPathParts.length === 2 &&
        orderPathParts[0] === "orders"
    ) {
        try {
            const customerId = decodeURIComponent(orderPathParts[1]);

            const result = await dynamodb.send(
                new QueryCommand({
                    TableName: "aws-learning-orders",
                    KeyConditionExpression: "customerId = :customerId",
                    ExpressionAttributeValues: {
                        ":customerId": customerId
                    }
                })
            );

            return {
                statusCode: 200,
                body: JSON.stringify({
                    customerId,
                    count: result.Items?.length || 0,
                    orders: result.Items || []
                })
            };

        } catch (error) {
            console.error("Error retrieving customer orders:", error);

            return {
                statusCode: 500,
                body: JSON.stringify({
                    message: "Failed to retrieve orders"
                })
            };
        }
    }

        // GET /orders/{customerId}/{orderId} - Get one order
        if (
            method === "GET" &&
            orderPathParts.length === 3 &&
            orderPathParts[0] === "orders"
        ) {
            try {
                const customerId = decodeURIComponent(orderPathParts[1]);
                const orderId = decodeURIComponent(orderPathParts[2]);
    
                const result = await dynamodb.send(
                    new GetCommand({
                        TableName: "aws-learning-orders",
                        Key: {
                            customerId,
                            orderId
                        }
                    })
                );
    
                if (!result.Item) {
                    return {
                        statusCode: 404,
                        body: JSON.stringify({
                            message: "Order not found"
                        })
                    };
                }
    
                return {
                    statusCode: 200,
                    body: JSON.stringify({
                        order: result.Item
                    })
                };
    
            } catch (error) {
                console.error("Error retrieving order:", error);
    
                return {
                    statusCode: 500,
                    body: JSON.stringify({
                        message: "Failed to retrieve order"
                    })
                };
            }
        }

            // PUT /orders/{customerId}/{orderId} - Update an order
    if (
        method === "PUT" &&
        orderPathParts.length === 3 &&
        orderPathParts[0] === "orders"
    ) {
        try {
            let updates;

            try {
                updates = JSON.parse(event.body || "{}");
            } catch {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Request body must contain valid JSON"
                    })
                };
            }

            if (
                !updates ||
                typeof updates !== "object" ||
                Array.isArray(updates)
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Request body must be a JSON object"
                    })
                };
            }

            const allowedFields = ["product", "amount", "status"];
            const fields = Object.keys(updates);

            if (
                fields.length === 0 ||
                fields.some(field => !allowedFields.includes(field))
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Provide product, amount or status to update"
                    })
                };
            }

            if (
                "product" in updates &&
                (
                    typeof updates.product !== "string" ||
                    updates.product.trim().length < 2 ||
                    updates.product.trim().length > 100
                )
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Invalid product"
                    })
                };
            }

            if (
                "amount" in updates &&
                (typeof updates.amount !== "number" ||
                 !Number.isFinite(updates.amount) ||
                 updates.amount <= 0)
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Amount must be a positive number"
                    })
                };
            }

            if (
                "status" in updates &&
                !["PLACED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"]
                    .includes(updates.status)
            ) {
                return {
                    statusCode: 400,
                    body: JSON.stringify({
                        message: "Invalid order status"
                    })
                };
            }

            const expressionNames = {};
            const expressionValues = {};
            const setExpressions = [];

            for (const [field, value] of Object.entries(updates)) {
                expressionNames[`#${field}`] = field;
                expressionValues[`:${field}`] =
                    field === "product" ? value.trim() : value;
                setExpressions.push(`#${field} = :${field}`);
            }

            const result = await dynamodb.send(
                new UpdateCommand({
                    TableName: "aws-learning-orders",
                    Key: {
                        customerId: decodeURIComponent(orderPathParts[1]),
                        orderId: decodeURIComponent(orderPathParts[2])
                    },
                    UpdateExpression: `SET ${setExpressions.join(", ")}`,
                    ExpressionAttributeNames: expressionNames,
                    ExpressionAttributeValues: expressionValues,
                    ConditionExpression:
                        "attribute_exists(customerId) AND attribute_exists(orderId)",
                    ReturnValues: "ALL_NEW"
                })
            );

            return {
                statusCode: 200,
                body: JSON.stringify({
                    message: "Order updated successfully",
                    order: result.Attributes
                })
            };

        } catch (error) {
            if (error.name === "ConditionalCheckFailedException") {
                return {
                    statusCode: 404,
                    body: JSON.stringify({
                        message: "Order not found"
                    })
                };
            }

            console.error("Error updating order:", error);

            return {
                statusCode: 500,
                body: JSON.stringify({
                    message: "Failed to update order"
                })
            };
        }
    }

        // DELETE /orders/{customerId}/{orderId} - Delete an order
        if (
            method === "DELETE" &&
            orderPathParts.length === 3 &&
            orderPathParts[0] === "orders"
        ) {
            try {
                const customerId = decodeURIComponent(orderPathParts[1]);
                const orderId = decodeURIComponent(orderPathParts[2]);
    
                const result = await dynamodb.send(
                    new DeleteCommand({
                        TableName: "aws-learning-orders",
                        Key: {
                            customerId,
                            orderId
                        },
                        ConditionExpression:
                            "attribute_exists(customerId) AND attribute_exists(orderId)",
                        ReturnValues: "ALL_OLD"
                    })
                );
    
                return {
                    statusCode: 200,
                    body: JSON.stringify({
                        message: "Order deleted successfully",
                        order: result.Attributes
                    })
                };
    
            } catch (error) {
                if (error.name === "ConditionalCheckFailedException") {
                    return {
                        statusCode: 404,
                        body: JSON.stringify({
                            message: "Order not found"
                        })
                    };
                }
    
                console.error("Error deleting order:", error);
    
                return {
                    statusCode: 500,
                    body: JSON.stringify({
                        message: "Failed to delete order"
                    })
                };
            }
        }

        // POST /documents
if (method === "POST" && path === "/documents") {
    try {
        const body = JSON.parse(event.body || "{}");

        const { customerId, orderId, fileName, contentType, contentBase64 } = body;

        if (!customerId || !orderId || !fileName || !contentBase64) {
            return {
                statusCode: 400,
                body: JSON.stringify({ message: "Missing required document fields" })
            };
        }

        if (!/^[a-zA-Z0-9._-]{1,100}$/.test(fileName) || fileName === "." || fileName === "..") {
            return {
                statusCode: 400,
                body: JSON.stringify({ message: "Invalid file name" })
            };
        }

        const key = `documents/${customerId}/${orderId}/${fileName}`;

        await s3.send(new PutObjectCommand({
            Bucket: S3_BUCKET_NAME,
            Key: key,
            Body: Buffer.from(contentBase64, "base64"),
            ContentType: contentType || "application/octet-stream"
        }));

        return {
            statusCode: 201,
            body: JSON.stringify({
                message: "Document uploaded successfully",
                key
            })
        };
    } catch (error) {
        console.error("Document upload failed:", error);

        return {
            statusCode: 500,
            body: JSON.stringify({ message: "Document upload failed" })
        };
    }
}

// GET /documents/{customerId}/{orderId}/{fileName}
if (method === "GET" && path.startsWith("/documents/")) {
    try {
        const parts = path.split("/");

        if (parts.length !== 5) {
            return {
                statusCode: 400,
                body: JSON.stringify({ message: "Invalid document path" })
            };
        }

        const [, , customerId, orderId, fileName] = parts;

        const key = `documents/${customerId}/${orderId}/${fileName}`;

        const result = await s3.send(new GetObjectCommand({
            Bucket: S3_BUCKET_NAME,
            Key: key
        }));

        const chunks = [];
        for await (const chunk of result.Body) {
            chunks.push(chunk);
        }

        const contentBase64 = Buffer.concat(chunks).toString("base64");

        return {
            statusCode: 200,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                fileName,
                contentType: result.ContentType,
                contentBase64
            })
        };
    } catch (error) {
        console.error("Document download failed:", error);

        return {
            statusCode: error.name === "NoSuchKey" ? 404 : 500,
            body: JSON.stringify({ message: "Document download failed" })
        };
    }
}

    // Default 404
    return {
        statusCode: 404,
        body: JSON.stringify({
            message: "Route not found"
        })
    };
};
