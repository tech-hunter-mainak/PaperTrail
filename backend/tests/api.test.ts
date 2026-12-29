import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order, OrderAction, OrderEvent, Service, Stage } from "@/generated/prisma/client";
import { parseUtcDate } from "@/lib/dates";
import { normaliseEmail } from "@/lib/rules";

interface RawSeedOrder {
  reference: string;
  customerName: string;
  email: string;
  service: Service;
  receivedOn: string;
  stage: Stage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: Stage | null;
  holdReason: string | null;
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rawSeedOrders = JSON.parse(
  fs.readFileSync(path.join(currentDir, "..", "prisma", "orders.json"), "utf8")
) as RawSeedOrder[];

let ordersStore: Order[] = [];
let eventsStore: OrderEvent[] = [];
let nextEventId = 1;

function resetInMemoryDb(): void {
  ordersStore = rawSeedOrders.map((item, idx) => ({
    id: idx + 1,
    reference: item.reference,
    customerName: item.customerName,
    email: normaliseEmail(item.email),
    service: item.service,
    receivedOn: parseUtcDate(item.receivedOn),
    stage: item.stage,
    stageSince: parseUtcDate(item.stageSince),
    neededBy: item.neededBy ? parseUtcDate(item.neededBy) : null,
    heldFrom: item.heldFrom,
    holdReason: item.holdReason,
  }));
  eventsStore = [];
  nextEventId = 1;
}

async function findUniqueOrder(args: {
  where: { reference?: string; id?: number };
  include?: { events?: boolean | object };
}): Promise<(Order & { events?: OrderEvent[] }) | null> {
  const found = ordersStore.find(
    (o) =>
      (args.where.reference !== undefined && o.reference === args.where.reference) ||
      (args.where.id !== undefined && o.id === args.where.id)
  );
  if (!found) {
    return null;
  }
  if (args.include?.events) {
    const orderEvents = eventsStore
      .filter((e) => e.orderId === found.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id);
    return { ...found, events: orderEvents };
  }
  return { ...found };
}

const mockOrderOps = {
  findMany: async () =>
    [...ordersStore].sort((a, b) => a.reference.localeCompare(b.reference)),
  findUnique: findUniqueOrder,
  findUniqueOrThrow: async (args: {
    where: { reference?: string; id?: number };
    include?: { events?: boolean | object };
  }) => {
    const result = await findUniqueOrder(args);
    if (!result) {
      throw new Error("Order not found");
    }
    return result;
  },
  count: async (args: {
    where: { email: string; service: Service; receivedOn: Date };
  }) =>
    ordersStore.filter(
      (o) =>
        o.email === args.where.email &&
        o.service === args.where.service &&
        o.receivedOn.getTime() === args.where.receivedOn.getTime()
    ).length,
  updateMany: async (args: {
    where: { id: number; stage: Stage };
    data: {
      stage: Stage;
      stageSince: Date;
      heldFrom: Stage | null;
      holdReason: string | null;
    };
  }) => {
    const index = ordersStore.findIndex(
      (o) => o.id === args.where.id && o.stage === args.where.stage
    );
    if (index === -1) {
      return { count: 0 };
    }
    ordersStore[index] = {
      ...ordersStore[index],
      ...args.data,
    };
    return { count: 1 };
  },
};

const mockOrderEventOps = {
  create: async (args: {
    data: {
      orderId: number;
      action: OrderAction;
      fromStage: Stage;
      toStage: Stage;
      reason: string | null;
      actorName: string;
    };
  }) => {
    const created: OrderEvent = {
      id: nextEventId++,
      orderId: args.data.orderId,
      action: args.data.action,
      fromStage: args.data.fromStage,
      toStage: args.data.toStage,
      reason: args.data.reason,
      actorName: args.data.actorName,
      createdAt: new Date(Date.UTC(2027, 0, 11, 9, 0, nextEventId)),
    };
    eventsStore.push(created);
    return created;
  },
};

interface MockTx {
  order: typeof mockOrderOps;
  orderEvent: typeof mockOrderEventOps;
}

const mockTx: MockTx = {
  order: mockOrderOps,
  orderEvent: mockOrderEventOps,
};

const mockClient = {
  ...mockTx,
  $transaction: async <T>(fn: (tx: MockTx) => Promise<T>): Promise<T> => fn(mockTx),
};

vi.mock("@/lib/db", () => ({
  getDb: () => mockClient,
}));

import { GET as getOrders } from "@/app/api/orders/route";
import { GET as getOrderByRef } from "@/app/api/orders/[reference]/route";
import { POST as postAdvance } from "@/app/api/orders/[reference]/advance/route";
import { POST as postHold } from "@/app/api/orders/[reference]/hold/route";
import { POST as postRelease } from "@/app/api/orders/[reference]/release/route";
import { POST as postCustomerStatus } from "@/app/api/customer/status/route";
import { GET as getToday } from "@/app/api/today/route";

const TEST_API_KEY = "unit-test-secret-key";

function authHeaders(apiKey: string | null = TEST_API_KEY): HeadersInit {
  if (apiKey === null) {
    return { "content-type": "application/json" };
  }
  return {
    "content-type": "application/json",
    "x-api-key": apiKey,
  };
}

describe("backend API route handlers", () => {
  beforeEach(() => {
    process.env.API_KEY = TEST_API_KEY;
    process.env.APP_TODAY = "2027-01-11";
    resetInMemoryDb();
  });

  it("rejects missing, wrong, or unset API keys with 401 across every endpoint", async () => {
    const context = { params: Promise.resolve({ reference: "PT-1001" }) };

    for (const badKey of [null, "", "wrong-key", "unit-test-secret-ke"]) {
      expect(
        (await getOrders(new Request("http://localhost:3001/api/orders", { headers: authHeaders(badKey) }))).status
      ).toBe(401);

      expect(
        (
          await getOrderByRef(
            new Request("http://localhost:3001/api/orders/PT-1001", { headers: authHeaders(badKey) }),
            context
          )
        ).status
      ).toBe(401);

      expect(
        (
          await postAdvance(
            new Request("http://localhost:3001/api/orders/PT-1001/advance", {
              method: "POST",
              headers: authHeaders(badKey),
              body: JSON.stringify({ actorName: "Asha", expectedStage: "SUBMITTED" }),
            }),
            context
          )
        ).status
      ).toBe(401);

      expect(
        (
          await postHold(
            new Request("http://localhost:3001/api/orders/PT-1001/hold", {
              method: "POST",
              headers: authHeaders(badKey),
              body: JSON.stringify({ actorName: "Asha", expectedStage: "SUBMITTED", reason: "Check" }),
            }),
            context
          )
        ).status
      ).toBe(401);

      expect(
        (
          await postRelease(
            new Request("http://localhost:3001/api/orders/PT-1004/release", {
              method: "POST",
              headers: authHeaders(badKey),
              body: JSON.stringify({ actorName: "Asha", expectedStage: "ON_HOLD" }),
            }),
            { params: Promise.resolve({ reference: "PT-1004" }) }
          )
        ).status
      ).toBe(401);

      expect(
        (
          await postCustomerStatus(
            new Request("http://localhost:3001/api/customer/status", {
              method: "POST",
              headers: authHeaders(badKey),
              body: JSON.stringify({ reference: "PT-1001", email: "asha.menon@example.com" }),
            })
          )
        ).status
      ).toBe(401);

      expect(
        (await getToday(new Request("http://localhost:3001/api/today", { headers: authHeaders(badKey) }))).status
      ).toBe(401);
    }

    // Also reject all requests if API_KEY is not configured on the server
    delete process.env.API_KEY;
    const noServerKeyRes = await getOrders(
      new Request("http://localhost:3001/api/orders", { headers: authHeaders(TEST_API_KEY) })
    );
    expect(noServerKeyRes.status).toBe(401);
  });

  it("lists orders, combines stage and flag filters, and rejects invalid filter parameters", async () => {
    const allRes = await getOrders(
      new Request("http://localhost:3001/api/orders", { headers: authHeaders() })
    );
    expect(allRes.status).toBe(200);
    const allBody = (await allRes.json()) as {
      today: string;
      orders: Array<{ reference: string; flag: string | null }>;
    };
    expect(allBody.today).toBe("2027-01-11");
    expect(allBody.orders).toHaveLength(12);

    const combinedRes = await getOrders(
      new Request("http://localhost:3001/api/orders?stage=ON_HOLD&flag=LATE", {
        headers: authHeaders(),
      })
    );
    expect(combinedRes.status).toBe(200);
    const combinedBody = (await combinedRes.json()) as {
      orders: Array<{ reference: string }>;
    };
    expect(combinedBody.orders.map((o) => o.reference)).toEqual(["PT-1009"]);

    const badStage = await getOrders(
      new Request("http://localhost:3001/api/orders?stage=UNKNOWN", { headers: authHeaders() })
    );
    expect(badStage.status).toBe(400);

    const badFlag = await getOrders(
      new Request("http://localhost:3001/api/orders?flag=ON_TRACK", { headers: authHeaders() })
    );
    expect(badFlag.status).toBe(400);
  });

  it("enforces optimistic concurrency (expectedStage), records history newest-first, and blocks invalid moves", async () => {
    const refContext = { params: Promise.resolve({ reference: "pt-1003" }) };

    // 1. Advance PT-1003 from RECEIVED -> DOCS_CHECKED
    const advanceRes = await postAdvance(
      new Request("http://localhost:3001/api/orders/pt-1003/advance", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ actorName: "Rohan", expectedStage: "RECEIVED" }),
      }),
      refContext
    );
    expect(advanceRes.status).toBe(200);
    const advancedBody = (await advanceRes.json()) as {
      order: { stage: Stage; stageSince: string; events: Array<{ action: string; toStage: string }> };
    };
    expect(advancedBody.order.stage).toBe("DOCS_CHECKED");
    expect(advancedBody.order.stageSince).toBe("2027-01-11");
    expect(advancedBody.order.events).toHaveLength(1);

    // 2. Stale double-click with expectedStage = RECEIVED must fail with 409
    const duplicateClickRes = await postAdvance(
      new Request("http://localhost:3001/api/orders/pt-1003/advance", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ actorName: "Rohan", expectedStage: "RECEIVED" }),
      }),
      refContext
    );
    expect(duplicateClickRes.status).toBe(409);

    // 3. Place PT-1003 on hold with a reason
    const holdRes = await postHold(
      new Request("http://localhost:3001/api/orders/pt-1003/hold", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          actorName: "Neha",
          expectedStage: "DOCS_CHECKED",
          reason: "Waiting for fingerprint card",
        }),
      }),
      refContext
    );
    expect(holdRes.status).toBe(200);

    // 4. Release PT-1003 back to DOCS_CHECKED
    const releaseRes = await postRelease(
      new Request("http://localhost:3001/api/orders/pt-1003/release", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ actorName: "Rohan", expectedStage: "ON_HOLD" }),
      }),
      refContext
    );
    expect(releaseRes.status).toBe(200);

    // 5. Inspect history order (newest first: RELEASE, HOLD, ADVANCE)
    const detailRes = await getOrderByRef(
      new Request("http://localhost:3001/api/orders/PT-1003", { headers: authHeaders() }),
      { params: Promise.resolve({ reference: "PT-1003" }) }
    );
    expect(detailRes.status).toBe(200);
    const detailBody = (await detailRes.json()) as {
      order: { stage: Stage; heldFrom: Stage | null; holdReason: string | null; events: Array<{ action: string }> };
    };
    expect(detailBody.order.stage).toBe("DOCS_CHECKED");
    expect(detailBody.order.heldFrom).toBeNull();
    expect(detailBody.order.holdReason).toBeNull();
    expect(detailBody.order.events.map((e) => e.action)).toEqual(["RELEASE", "HOLD", "ADVANCE"]);
  });

  it("returns no private fields on customer lookup and identical 404 responses for unknown reference vs wrong email", async () => {
    // Lookup PT-1004 (which is ON_HOLD with holdReason) and PT-1003 (messy email)
    const heldCustomerRes = await postCustomerStatus(
      new Request("http://localhost:3001/api/customer/status", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          reference: "  pt-1004 ",
          email: "  LUCAS.PEREIRA@EXAMPLE.COM ",
        }),
      })
    );
    expect(heldCustomerRes.status).toBe(200);
    const heldCustomerBody = (await heldCustomerRes.json()) as Record<string, unknown>;

    expect(Object.keys(heldCustomerBody).sort()).toEqual([
      "reference",
      "serviceName",
      "statusMessage",
      "statusTitle",
    ]);
    expect(heldCustomerBody).toEqual({
      reference: "PT-1004",
      serviceName: "Police certificate",
      statusTitle: "Paused",
      statusMessage: "Your order is paused for now. Our team may contact you.",
    });

    const unknownRefRes = await postCustomerStatus(
      new Request("http://localhost:3001/api/customer/status", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          reference: "PT-9999",
          email: "lucas.pereira@example.com",
        }),
      })
    );

    const wrongEmailRes = await postCustomerStatus(
      new Request("http://localhost:3001/api/customer/status", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          reference: "PT-1004",
          email: "wrong.person@example.com",
        }),
      })
    );

    expect(unknownRefRes.status).toBe(404);
    expect(wrongEmailRes.status).toBe(404);
    expect(await unknownRefRes.json()).toEqual(await wrongEmailRes.json());
  });

  it("returns Today's 10 ranked orders with one-line pick reasons from GET /api/today", async () => {
    const res = await getToday(
      new Request("http://localhost:3001/api/today", { headers: authHeaders() })
    );
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      today: string;
      orders: Array<{ rank: number; reference: string; pickReason: string }>;
    };

    expect(body.today).toBe("2027-01-11");
    expect(body.orders.map((o) => o.reference)).toEqual([
      "PT-1009",
      "PT-1001",
      "PT-1010",
      "PT-1012",
      "PT-1002",
      "PT-1003",
      "PT-1007",
      "PT-1008",
      "PT-1011",
      "PT-1006",
    ]);
    expect(body.orders[0].rank).toBe(1);
    expect(body.orders[0].pickReason).toBe("Late: was due 6 Jan · On hold");
    expect(body.orders[6].pickReason).toBe("Customer needs it on 12 Jan");
  });
});
