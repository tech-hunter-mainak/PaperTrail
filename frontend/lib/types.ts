export type Service = "POLICE_CERT" | "APOSTILLE" | "FINGERPRINT";

export type Stage =
  | "RECEIVED"
  | "DOCS_CHECKED"
  | "SUBMITTED"
  | "ISSUED"
  | "DELIVERED"
  | "ON_HOLD";

export type OrderAction = "ADVANCE" | "HOLD" | "RELEASE";

export type OrderFlag = "LATE" | "AT_RISK" | "ON_TRACK" | null;

export const STAGE_LABELS: Record<Stage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Docs checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};

export const FLAG_LABELS: Record<Exclude<OrderFlag, null>, string> = {
  LATE: "Late",
  AT_RISK: "At risk",
  ON_TRACK: "On track",
};

export const STAGE_OPTIONS: readonly Stage[] = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
  "ON_HOLD",
] as const;

export interface ApiOrder {
  reference: string;
  customerName: string;
  email: string;
  service: Service;
  serviceLabel: string;
  receivedOn: string;
  stage: Stage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: Stage | null;
  holdReason: string | null;
  dueDate: string;
  flag: OrderFlag;
  warnings: string[];
  allowedActions: OrderAction[];
}

export interface ApiOrderEvent {
  id: number;
  action: OrderAction;
  fromStage: Stage;
  toStage: Stage;
  reason: string | null;
  actorName: string;
  createdAt: string;
}

export interface ApiOrderDetail extends ApiOrder {
  events: ApiOrderEvent[];
}

export interface OrdersListResponse {
  today: string;
  orders: ApiOrder[];
}

export interface OrderDetailResponse {
  today: string;
  order: ApiOrderDetail;
}

export interface TodaysTenOrder extends ApiOrder {
  rank: number;
  urgencyDate: string;
  pickReason: string;
}

export interface TodaysTenResponse {
  today: string;
  orders: TodaysTenOrder[];
}

export interface CustomerStatusResponse {
  reference: string;
  serviceName: string;
  statusTitle: string;
  statusMessage: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
  };
}
