import type { Doc } from "../_generated/dataModel";

/** Body of the Electro Darna order request. Amounts are in MAD, as stored here. */
export function toDarnaOrder(order: Doc<"orders">) {
  const { customer } = order;
  return {
    number: order.orderNumber,
    createdAt: Math.round(order._creationTime),
    customer: {
      name: customer.fullName,
      phone: customer.phone,
      city: customer.city,
      address: customer.address,
      ...(customer.email && { email: customer.email }),
      ...(order.notes && { note: order.notes }),
    },
    items: order.items.map((i) => ({
      name: i.nameFr,
      ...(i.sku && { sku: i.sku }),
      quantity: i.quantity,
      unitPrice: i.price,
      lineTotal: i.lineTotal,
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    deliveryFee: order.deliveryFee,
    total: order.total,
    paymentMethod: order.paymentMethod,
  };
}
