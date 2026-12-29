
import json
import logging

logger = logging.getLogger()
logger.setLevel(logging.INFO)


def lambda_handler(event, context):
    logger.info("Received EventBridge event: %s", json.dumps(event))

    detail = event.get("detail", {})

    customer_id = detail.get("customerId")
    order_id = detail.get("orderId")
    product = detail.get("product")
    amount = detail.get("amount")

    logger.info(
        "Processing order: customerId=%s, orderId=%s, product=%s, amount=%s",
        customer_id,
        order_id,
        product,
        amount
    )

    return {
        "statusCode": 200,
        "message": "Order processed successfully",
        "customerId": customer_id,
        "orderId": order_id
    }
