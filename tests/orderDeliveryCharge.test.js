import test from "node:test";
import assert from "node:assert/strict";
import Order from "../server/models/Order.js";
import { canModifyOrderDeliveryCharge } from "../server/controllers/orderController.js";

test("Order schema defaults deliveryChargeStatus to pending and supports set + remark fields", () => {
  const paths = Order.schema.paths;
  assert.ok(paths.deliveryChargeStatus, "Expected deliveryChargeStatus field");
  assert.ok(paths.deliveryChargeRemark, "Expected deliveryChargeRemark field");
  assert.ok(paths.deliveryChargeUpdatedAt, "Expected deliveryChargeUpdatedAt field");
  assert.deepEqual(paths.deliveryChargeStatus.enumValues, ["pending", "set", "not_applicable"]);

  const draft = new Order({
    customer: "640000000000000000000001",
    shop: "640000000000000000000002",
    items: [{ product: "640000000000000000000003", name: "Item", quantity: 2, unitPrice: 500 }],
    subtotal: 1000,
    fulfillment: "delivery",
    total: 1000,
  });

  assert.equal(draft.deliveryChargeStatus, "pending");
  assert.equal(draft.deliveryCharge, 0);
  assert.equal(draft.deliveryChargeRemark, "");
  assert.equal(draft.validateSync(), undefined);

  draft.deliveryCharge = 180;
  draft.deliveryChargeStatus = "set";
  draft.deliveryChargeRemark = "দূরত্ব বেশি ও ভারী প্যাকেজিংয়ের জন্য কুরিয়ার চার্জ বেশি।";
  draft.total = draft.subtotal + draft.deliveryCharge;
  assert.equal(draft.validateSync(), undefined);
  assert.equal(draft.total, 1180);
});

test("Order schema rejects negative deliveryCharge and invalid deliveryChargeStatus", () => {
  const invalidCharge = new Order({
    customer: "640000000000000000000001",
    shop: "640000000000000000000002",
    items: [{ product: "640000000000000000000003", name: "Item", quantity: 1, unitPrice: 300 }],
    subtotal: 300,
    deliveryCharge: -20,
    fulfillment: "delivery",
  });
  assert.ok(invalidCharge.validateSync(), "Negative delivery charge should fail validation");

  const invalidStatus = new Order({
    customer: "640000000000000000000001",
    shop: "640000000000000000000002",
    items: [{ product: "640000000000000000000003", name: "Item", quantity: 1, unitPrice: 300 }],
    subtotal: 300,
    deliveryChargeStatus: "custom_unknown",
    fulfillment: "delivery",
  });
  assert.ok(invalidStatus.validateSync(), "Unsupported deliveryChargeStatus should fail validation");
});

test("Delivery charge modification locks once an order is completed or cancelled", () => {
  for (const active of ["placed", "accepted", "preparing", "ready", "out_for_delivery"]) {
    assert.equal(canModifyOrderDeliveryCharge({ fulfillment: "delivery", status: active }), true);
  }
  assert.equal(canModifyOrderDeliveryCharge({ fulfillment: "delivery", status: "completed" }), false);
  assert.equal(canModifyOrderDeliveryCharge({ fulfillment: "delivery", status: "cancelled" }), false);
  assert.equal(canModifyOrderDeliveryCharge({ fulfillment: "pickup", status: "placed" }), false);
});
