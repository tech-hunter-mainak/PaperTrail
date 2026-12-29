import "server-only";
import type {
  ApiErrorEnvelope,
  CustomerStatusResponse,
  OrderDetailResponse,
  OrdersListResponse,
  Stage,
  TodaysTenResponse,
} from "./types";

export class BackendApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "BackendApiError";
    this.status = status;
    this.code = code;
  }
}

function getBackendConfig(): { baseUrl: string; apiKey: string } {
  const baseUrl = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");
  const apiKey = process.env.API_KEY;

  if (!baseUrl) {
    throw new Error("BACKEND_URL environment variable is not configured.");
  }
  if (!apiKey) {
    throw new Error("API_KEY environment variable is not configured.");
  }

  return { baseUrl, apiKey };
}

async function requestBackend<T>(path: string, init?: RequestInit): Promise<T> {
  const { baseUrl, apiKey } = getBackendConfig();
  const url = `${baseUrl}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new BackendApiError(
      503,
      "BACKEND_UNAVAILABLE",
      "Could not reach the PaperTrail service. Please try again."
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const envelope = body as Partial<ApiErrorEnvelope> | null;
    const code = envelope?.error?.code ?? "REQUEST_FAILED";
    const message =
      envelope?.error?.message ?? `Request failed with status ${response.status}.`;
    throw new BackendApiError(response.status, code, message);
  }

  return body as T;
}

export async function fetchOrders(filters?: {
  stage?: string;
  flag?: string;
}): Promise<OrdersListResponse> {
  const params = new URLSearchParams();
  if (filters?.stage) {
    params.set("stage", filters.stage);
  }
  if (filters?.flag) {
    params.set("flag", filters.flag);
  }
  const query = params.toString();
  return requestBackend<OrdersListResponse>(`/api/orders${query ? `?${query}` : ""}`);
}

export async function fetchOrderDetail(reference: string): Promise<OrderDetailResponse> {
  const encoded = encodeURIComponent(reference.trim());
  return requestBackend<OrderDetailResponse>(`/api/orders/${encoded}`);
}

export async function advanceOrder(
  reference: string,
  input: { actorName: string; expectedStage: Stage }
): Promise<OrderDetailResponse> {
  const encoded = encodeURIComponent(reference.trim());
  return requestBackend<OrderDetailResponse>(`/api/orders/${encoded}/advance`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function holdOrder(
  reference: string,
  input: { actorName: string; expectedStage: Stage; reason: string }
): Promise<OrderDetailResponse> {
  const encoded = encodeURIComponent(reference.trim());
  return requestBackend<OrderDetailResponse>(`/api/orders/${encoded}/hold`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function releaseOrder(
  reference: string,
  input: { actorName: string; expectedStage: Stage }
): Promise<OrderDetailResponse> {
  const encoded = encodeURIComponent(reference.trim());
  return requestBackend<OrderDetailResponse>(`/api/orders/${encoded}/release`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchTodaysTen(): Promise<TodaysTenResponse> {
  return requestBackend<TodaysTenResponse>("/api/today");
}

export async function lookupCustomerStatus(input: {
  reference: string;
  email: string;
}): Promise<CustomerStatusResponse> {
  return requestBackend<CustomerStatusResponse>("/api/customer/status", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
