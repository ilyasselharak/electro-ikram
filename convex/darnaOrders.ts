import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalQuery } from "./_generated/server";
import { toDarnaOrder } from "./lib/darnaOrder";

export { toDarnaOrder };

/**
 * Sends each new order to the Electro Darna admin.
 * Convex env: ELECTRODARNA_ORDERS_URL (full URL), ELECTRODARNA_ORDERS_KEY (this shop's key).
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
/** Wait before each new attempt. Electro Darna ignores a number it already has, so a repeat is safe. */
const RETRY_DELAYS = [MINUTE, 5 * MINUTE, 30 * MINUTE, 2 * HOUR, 12 * HOUR, 24 * HOUR];
const RESEND_SPACING = 200;

export const read = internalQuery({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const order = await ctx.db.get(orderId);
    return order && toDarnaOrder(order);
  },
});

export const send = internalAction({
  args: { orderId: v.id("orders"), attempt: v.optional(v.number()) },
  handler: async (ctx, { orderId, attempt = 0 }): Promise<void> => {
    const url = process.env.ELECTRODARNA_ORDERS_URL;
    const key = process.env.ELECTRODARNA_ORDERS_KEY;
    if (!url || !key) {
      console.log("Electro Darna orders: ELECTRODARNA_ORDERS_URL / ELECTRODARNA_ORDERS_KEY not set, order not sent");
      return;
    }
    const order = await ctx.runQuery(internal.darnaOrders.read, { orderId });
    if (!order) return;

    let reason: string;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(order),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) return;
      if (res.status === 400) {
        console.error(`Electro Darna refused order ${order.number}`, await res.text().catch(() => ""));
        return;
      }
      reason = `HTTP ${res.status}`;
    } catch (e) {
      // Name only: the message can contain the request headers.
      reason = e instanceof Error ? e.name : "network error";
    }

    if (attempt >= RETRY_DELAYS.length) {
      console.error(`Electro Darna: order ${order.number} not sent after ${attempt + 1} attempts (${reason})`);
      return;
    }
    await ctx.scheduler.runAfter(RETRY_DELAYS[attempt], internal.darnaOrders.send, { orderId, attempt: attempt + 1 });
  },
});

export const _idsSince = internalQuery({
  args: { since: v.number(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { since, paginationOpts }) => {
    const result = await ctx.db
      .query("orders")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .paginate(paginationOpts);
    return { ids: result.page.map((o) => o._id), isDone: result.isDone, cursor: result.continueCursor };
  },
});

/** Sends again every order created since `since` (ms), e.g. those placed before the keys were set. Safe to repeat. */
export const resend = internalAction({
  args: { since: v.number() },
  handler: async (ctx, { since }): Promise<number> => {
    let cursor: string | null = null;
    let count = 0;
    while (true) {
      const page: { ids: Id<"orders">[]; isDone: boolean; cursor: string } = await ctx.runQuery(
        internal.darnaOrders._idsSince,
        { since, paginationOpts: { numItems: 100, cursor } },
      );
      for (const orderId of page.ids) {
        await ctx.scheduler.runAfter(count++ * RESEND_SPACING, internal.darnaOrders.send, { orderId });
      }
      if (page.isDone) return count;
      cursor = page.cursor;
    }
  },
});
