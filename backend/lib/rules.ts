import type { OrderAction, Service, Stage } from "@/generated/prisma/enums";
import { addWorkingDays, formatShortDate, parseUtcDate } from "./dates";

export const SERVICES: readonly Service[] = [
  "POLICE_CERT",
  "APOSTILLE",
  "FINGERPRINT",
] as const;

export const STAGES: readonly Stage[] = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
  "ON_HOLD",
] as const;

const ACTIVE_STAGE_FLOW: readonly Stage[] = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;

export const SERVICE_INFO: Record<Service, { label: string; targetWorkingDays: number }> = {
  POLICE_CERT: { label: "Police certificate", targetWorkingDays: 10 },
  APOSTILLE: { label: "Apostille", targetWorkingDays: 7 },
  FINGERPRINT: { label: "Fingerprinting", targetWorkingDays: 3 },
};

export const CUSTOMER_STAGE_COPY: Record<Stage, { title: string; message: string }> = {
  RECEIVED: {
    title: "Order received",
    message: "We have your order and will check your documents next.",
  },
  DOCS_CHECKED: {
    title: "Documents checked",
    message: "Your documents are checked. We will submit your application next.",
  },
  SUBMITTED: {
    title: "Application submitted",
    message: "Your application has been submitted. We are waiting for your document to be issued.",
  },
  ISSUED: {
    title: "Document issued",
    message: "Your document has been issued. We will deliver it next.",
  },
  DELIVERED: {
    title: "Delivered",
    message: "Your document has been delivered.",
  },
  ON_HOLD: {
    title: "Paused",
    message: "Your order is paused for now. Our team may contact you.",
  },
};

export type OrderFlag = "LATE" | "AT_RISK" | "ON_TRACK" | null;

export interface OrderRecord {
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

export interface ComputedOrder extends OrderRecord {
  serviceLabel: string;
  dueDate: string;
  flag: OrderFlag;
  warnings: string[];
  allowedActions: OrderAction[];
}

export interface TodaysTenItem extends ComputedOrder {
  rank: number;
  urgencyDate: string;
  pickReason: string;
}

export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normaliseReference(reference: string): string {
  return reference.trim().toUpperCase();
}

export function calculateDueDate(receivedOn: string, service: Service): string {
  const target = SERVICE_INFO[service].targetWorkingDays;
  return addWorkingDays(receivedOn, target);
}

export function calculateFlag(dueDate: string, stage: Stage, today: string): OrderFlag {
  parseUtcDate(dueDate);
  parseUtcDate(today);

  if (stage === "DELIVERED") {
    return null;
  }

  if (dueDate < today) {
    return "LATE";
  }

  const secondWorkingDay = addWorkingDays(today, 2);
  if (dueDate <= secondWorkingDay) {
    return "AT_RISK";
  }

  return "ON_TRACK";
}

export function getAllowedActions(stage: Stage): OrderAction[] {
  if (stage === "DELIVERED") {
    return [];
  }
  if (stage === "ON_HOLD") {
    return ["RELEASE"];
  }
  return ["ADVANCE", "HOLD"];
}

export function buildDuplicateKey(order: Pick<OrderRecord, "email" | "service" | "receivedOn">): string {
  return `${normaliseEmail(order.email)}|${order.service}|${order.receivedOn}`;
}

export function findDuplicateKeys(
  orders: ReadonlyArray<Pick<OrderRecord, "email" | "service" | "receivedOn">>
): Set<string> {
  const counts = new Map<string, number>();
  for (const order of orders) {
    const key = buildDuplicateKey(order);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const duplicates = new Set<string>();
  for (const [key, count] of counts.entries()) {
    if (count > 1) {
      duplicates.add(key);
    }
  }
  return duplicates;
}

export function computeWarnings(
  order: OrderRecord,
  dueDate: string,
  isPossibleDuplicate: boolean
): string[] {
  const warnings: string[] = [];

  if (order.stage === "ON_HOLD" && (!order.holdReason || order.holdReason.trim().length === 0)) {
    warnings.push("Reason missing");
  }

  if (order.neededBy !== null && order.neededBy < dueDate) {
    warnings.push("Needed before due date");
  }

  if (isPossibleDuplicate) {
    warnings.push("Possible duplicate");
  }

  return warnings;
}

export function enrichOrder(
  order: OrderRecord,
  today: string,
  duplicateKeys: ReadonlySet<string>
): ComputedOrder {
  const dueDate = calculateDueDate(order.receivedOn, order.service);
  const flag = calculateFlag(dueDate, order.stage, today);
  const isDuplicate = duplicateKeys.has(buildDuplicateKey(order));
  const warnings = computeWarnings(order, dueDate, isDuplicate);

  return {
    ...order,
    serviceLabel: SERVICE_INFO[order.service].label,
    dueDate,
    flag,
    warnings,
    allowedActions: getAllowedActions(order.stage),
  };
}

export function enrichOrders(orders: readonly OrderRecord[], today: string): ComputedOrder[] {
  const duplicateKeys = findDuplicateKeys(orders);
  return orders.map((order) => enrichOrder(order, today, duplicateKeys));
}

export type TransitionResult =
  | {
      ok: true;
      nextOrder: {
        stage: Stage;
        stageSince: string;
        heldFrom: Stage | null;
        holdReason: string | null;
      };
      event: {
        action: OrderAction;
        fromStage: Stage;
        toStage: Stage;
        reason: string | null;
        actorName: string;
      };
    }
  | {
      ok: false;
      status: 400 | 409;
      code: string;
      message: string;
    };

export function evaluateStageTransition(
  current: Pick<OrderRecord, "stage" | "heldFrom" | "holdReason">,
  input: {
    action: OrderAction;
    actorName: unknown;
    expectedStage: unknown;
    reason?: unknown;
    today: string;
  }
): TransitionResult {
  parseUtcDate(input.today);

  if (typeof input.actorName !== "string" || input.actorName.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      message: "Staff name is required.",
    };
  }
  const actorName = input.actorName.trim();

  if (!isStage(input.expectedStage)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      message: "A valid expectedStage is required.",
    };
  }

  if (input.action === "HOLD") {
    if (typeof input.reason !== "string" || input.reason.trim().length === 0) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_INPUT",
        message: "Hold reason is required.",
      };
    }
  }

  if (input.expectedStage !== current.stage) {
    return {
      ok: false,
      status: 409,
      code: "STAGE_CHANGED",
      message: `Order stage changed to ${current.stage}. Refresh and try again.`,
    };
  }

  if (input.action === "ADVANCE") {
    if (current.stage === "ON_HOLD") {
      return {
        ok: false,
        status: 409,
        code: "INVALID_TRANSITION",
        message: "Cannot advance an order while it is on hold.",
      };
    }
    if (current.stage === "DELIVERED") {
      return {
        ok: false,
        status: 409,
        code: "INVALID_TRANSITION",
        message: "Cannot advance an order that has already been delivered.",
      };
    }

    const currentIndex = ACTIVE_STAGE_FLOW.indexOf(current.stage);
    const nextStage = ACTIVE_STAGE_FLOW[currentIndex + 1];
    if (currentIndex === -1 || !nextStage) {
      return {
        ok: false,
        status: 409,
        code: "INVALID_TRANSITION",
        message: `Cannot advance from stage ${current.stage}.`,
      };
    }

    return {
      ok: true,
      nextOrder: {
        stage: nextStage,
        stageSince: input.today,
        heldFrom: null,
        holdReason: null,
      },
      event: {
        action: "ADVANCE",
        fromStage: current.stage,
        toStage: nextStage,
        reason: null,
        actorName,
      },
    };
  }

  if (input.action === "HOLD") {
    const reason = (input.reason as string).trim();

    if (current.stage === "ON_HOLD") {
      return {
        ok: false,
        status: 409,
        code: "INVALID_TRANSITION",
        message: "Order is already on hold.",
      };
    }
    if (current.stage === "DELIVERED") {
      return {
        ok: false,
        status: 409,
        code: "INVALID_TRANSITION",
        message: "Cannot place a delivered order on hold.",
      };
    }

    return {
      ok: true,
      nextOrder: {
        stage: "ON_HOLD",
        stageSince: input.today,
        heldFrom: current.stage,
        holdReason: reason,
      },
      event: {
        action: "HOLD",
        fromStage: current.stage,
        toStage: "ON_HOLD",
        reason,
        actorName,
      },
    };
  }

  // RELEASE
  if (current.stage !== "ON_HOLD") {
    return {
      ok: false,
      status: 409,
      code: "INVALID_TRANSITION",
      message: "Only orders that are on hold can be released.",
    };
  }

  if (!current.heldFrom || current.heldFrom === "ON_HOLD") {
    return {
      ok: false,
      status: 409,
      code: "INVALID_TRANSITION",
      message: "Order does not have a valid previous stage to return to.",
    };
  }

  return {
    ok: true,
    nextOrder: {
      stage: current.heldFrom,
      stageSince: input.today,
      heldFrom: null,
      holdReason: null,
    },
    event: {
      action: "RELEASE",
      fromStage: "ON_HOLD",
      toStage: current.heldFrom,
      reason: null,
      actorName,
    },
  };
}

export interface CustomerStatusView {
  reference: string;
  serviceName: string;
  statusTitle: string;
  statusMessage: string;
}

export function buildCustomerStatus(
  order: Pick<OrderRecord, "reference" | "service" | "stage">
): CustomerStatusView {
  const copy = CUSTOMER_STAGE_COPY[order.stage];
  return {
    reference: order.reference,
    serviceName: SERVICE_INFO[order.service].label,
    statusTitle: copy.title,
    statusMessage: copy.message,
  };
}

function buildPickReason(order: ComputedOrder, today: string): string {
  let baseReason: string;

  if (order.neededBy !== null && order.neededBy < order.dueDate) {
    if (order.neededBy < today) {
      baseReason = `Customer needed it by ${formatShortDate(order.neededBy)}`;
    } else if (order.neededBy === today) {
      baseReason = `Customer needs it today (${formatShortDate(order.neededBy)})`;
    } else {
      baseReason = `Customer needs it on ${formatShortDate(order.neededBy)}`;
    }
  } else if (order.flag === "LATE") {
    baseReason = `Late: was due ${formatShortDate(order.dueDate)}`;
  } else if (order.dueDate === today) {
    baseReason = `At risk: due today (${formatShortDate(order.dueDate)})`;
  } else if (order.flag === "AT_RISK") {
    baseReason = `At risk: due ${formatShortDate(order.dueDate)}`;
  } else {
    baseReason = `Next up: due ${formatShortDate(order.dueDate)}`;
  }

  if (order.stage === "ON_HOLD") {
    return `${baseReason} · On hold`;
  }

  return baseReason;
}

export function selectTodaysTen(orders: readonly OrderRecord[], today: string): TodaysTenItem[] {
  const enriched = enrichOrders(orders, today);
  const openOrders = enriched.filter((order) => order.stage !== "DELIVERED");

  const withUrgency = openOrders.map((order) => {
    const urgencyDate =
      order.neededBy !== null && order.neededBy < order.dueDate ? order.neededBy : order.dueDate;
    return { order, urgencyDate };
  });

  withUrgency.sort((a, b) => {
    if (a.urgencyDate !== b.urgencyDate) {
      return a.urgencyDate.localeCompare(b.urgencyDate);
    }
    if (a.order.dueDate !== b.order.dueDate) {
      return a.order.dueDate.localeCompare(b.order.dueDate);
    }
    if (a.order.receivedOn !== b.order.receivedOn) {
      return a.order.receivedOn.localeCompare(b.order.receivedOn);
    }
    return a.order.reference.localeCompare(b.order.reference);
  });

  return withUrgency.slice(0, 10).map(({ order, urgencyDate }, index) => ({
    ...order,
    rank: index + 1,
    urgencyDate,
    pickReason: buildPickReason(order, today),
  }));
}
