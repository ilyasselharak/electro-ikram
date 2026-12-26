// Run: node --test src/lib/darna-order.test.mjs   (Node 22.18+/24 strips the TypeScript types)
import { test } from "node:test";
import assert from "node:assert/strict";
import { toDarnaOrder } from "../../convex/lib/darnaOrder.ts";

const order = {
  _id: "o1",
  _creationTime: 1798250000000.25,
  orderNumber: "EI-261226-00042",
  accessToken: "secret-token",
  customerId: "c1",
  customer: { fullName: "Client Test", phone: "0600000000", city: "Rabat", address: "1 rue Test", email: "client@example.com" },
  notes: "Appeler avant",
  internalNotes: "note interne",
  items: [
    { productId: "p1", nameFr: "Four", nameAr: "فرن", slug: "four", sku: "F-1", price: 999.5, quantity: 2, lineTotal: 1999 },
  ],
  subtotal: 1999,
  discount: 100,
  couponCode: "PROMO",
  deliveryFee: 40,
  total: 1939,
  paymentMethod: "cod",
  status: "pending",
  locale: "fr",
  searchText: "",
  updatedAt: 0,
};

test("maps an order to the Electro Darna body, without private fields", () => {
  assert.deepEqual(toDarnaOrder(order), {
    number: "EI-261226-00042",
    createdAt: 1798250000000,
    customer: {
      name: "Client Test",
      phone: "0600000000",
      city: "Rabat",
      address: "1 rue Test",
      email: "client@example.com",
      note: "Appeler avant",
    },
    items: [{ name: "Four", sku: "F-1", quantity: 2, unitPrice: 999.5, lineTotal: 1999 }],
    subtotal: 1999,
    discount: 100,
    deliveryFee: 40,
    total: 1939,
    paymentMethod: "cod",
  });
});

test("leaves out optional fields the order does not have", () => {
  const body = toDarnaOrder({
    ...order,
    customer: { ...order.customer, email: undefined },
    notes: undefined,
    items: [{ ...order.items[0], sku: "" }],
  });
  assert.ok(!("email" in body.customer));
  assert.ok(!("note" in body.customer));
  assert.ok(!("sku" in body.items[0]));
});
