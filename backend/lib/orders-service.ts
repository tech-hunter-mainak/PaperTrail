import type { Order, OrderAction, OrderEvent, Stage } from "@/generated/prisma/client";
import { getDb } from "./db";
import { formatUtcDate, parseUtcDate } from "./dates";
import {
  buildDuplicateKey,
  computeWarnings,
  calculateDueDate,
  calculateFlag,
  evaluateStageTransition,
  getAllowedActions,
  normaliseEmail,
  normaliseReference,
  SERVICE_INFO,
  type ComputedOrder,
  type OrderRecord,
} from "./rules";

export interface SerializedOrderEvent {
  id: number;
  action: OrderAction;
  fromStage: Stage;
  toStage: Stage;
  reason: string | null;
  actorName: string;
  createdAt: string;
}

export interface ComputedOrderDetail extends ComputedOrder {
  events: SerializedOrderEvent[];
}

export function toOrderRecord(row: Order): OrderRecord {
  return {
    reference: row.reference,
    customerName: row.customerName,
    email: normaliseEmail(row.email),
    service: row.service,
    receivedOn: formatUtcDate(row.receivedOn),
    stage: row.stage,
    stageSince: formatUtcDate(row.stageSince),
    neededBy: row.neededBy ? formatUtcDate(row.neededBy) : null,
    heldFrom: row.heldFrom,
    holdReason: row.holdReason,
  };
}

function serializeEvent(event: OrderEvent): SerializedOrderEvent {
  return {
    id: event.id,
    action: event.action,
    fromStage: event.fromStage,
    toStage: event.toStage,
    reason: event.reason,
    actorName: event.actorName,
    createdAt: event.createdAt.toISOString(),
  };
}

function buildOrderDetail(
  row: Order & { events: OrderEvent[] },
  today: string,
  isPossibleDuplicate: boolean
): ComputedOrderDetail {
  const record = toOrderRecord(row);
  const dueDate = calculateDueDate(record.receivedOn, record.service);
  const flag = calculateFlag(dueDate, record.stage, today);
  const warnings = computeWarnings(record, dueDate, isPossibleDuplicate);

  return {
    ...record,
    serviceLabel: SERVICE_INFO[record.service].label,
    dueDate,
    flag,
    warnings,
    allowedActions: getAllowedActions(record.stage),
    events: row.events.map(serializeEvent),
  };
}

async function hasDuplicateOrder(
  db: Pick<ReturnType<typeof getDb>, "order">,
  row: Pick<Order, "email" | "service" | "receivedOn">
): Promise<boolean> {
  const count = await db.order.count({
    where: {
      email: normaliseEmail(row.email),
      service: row.service,
      receivedOn: row.receivedOn,
    },
  });
  return count > 1;
}

export async function getOrderDetailByReference(
  rawReference: string,
  today: string
): Promise<ComputedOrderDetail | null> {
  const reference = normaliseReference(rawReference);
  if (!reference) {
    return null;
  }

  const db = getDb();
  const row = await db.order.findUnique({
    where: { reference },
    include: {
      events: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      },
    },
  });

  if (!row) {
    return null;
  }

  const duplicate = await hasDuplicateOrder(db, row);
  return buildOrderDetail(row, today, duplicate);
}

export type MutationOutcome =
  | { ok: true; order: ComputedOrderDetail }
  | { ok: false; status: 400 | 404 | 409; code: string; message: string };

export async function mutateOrderStage(params: {
  rawReference: string;
  action: OrderAction;
  actorName: unknown;
  expectedStage: unknown;
  reason?: unknown;
  today: string;
}): Promise<MutationOutcome> {
  const reference = normaliseReference(params.rawReference);
  if (!reference) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      message: "Order reference is required.",
    };
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { reference },
    });

    if (!existing) {
      return {
        ok: false,
        status: 404,
        code: "NOT_FOUND",
        message: `Order ${reference} was not found.`,
      };
    }

    const decision = evaluateStageTransition(
      {
        stage: existing.stage,
        heldFrom: existing.heldFrom,
        holdReason: existing.holdReason,
      },
      {
        action: params.action,
        actorName: params.actorName,
        expectedStage: params.expectedStage,
        reason: params.reason,
        today: params.today,
      }
    );

    if (!decision.ok) {
      return decision;
    }

    const updateResult = await tx.order.updateMany({
      where: {
        id: existing.id,
        stage: existing.stage,
      },
      data: {
        stage: decision.nextOrder.stage,
        stageSince: parseUtcDate(decision.nextOrder.stageSince),
        heldFrom: decision.nextOrder.heldFrom,
        holdReason: decision.nextOrder.holdReason,
      },
    });

    if (updateResult.count === 0) {
      return {
        ok: false,
        status: 409,
        code: "STAGE_CHANGED",
        message: "Order stage changed while saving. Refresh and try again.",
      };
    }

    await tx.orderEvent.create({
      data: {
        orderId: existing.id,
        action: decision.event.action,
        fromStage: decision.event.fromStage,
        toStage: decision.event.toStage,
        reason: decision.event.reason,
        actorName: decision.event.actorName,
      },
    });

    const refreshed = await tx.order.findUniqueOrThrow({
      where: { id: existing.id },
      include: {
        events: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        },
      },
    });

    const duplicateCount = await tx.order.count({
      where: {
        email: normaliseEmail(refreshed.email),
        service: refreshed.service,
        receivedOn: refreshed.receivedOn,
      },
    });

    return {
      ok: true,
      order: buildOrderDetail(refreshed, params.today, duplicateCount > 1),
    };
  }, { maxWait: 10_000, timeout: 15_000 });
}

export { buildDuplicateKey };
