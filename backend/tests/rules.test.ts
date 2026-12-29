import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { addWorkingDays, isValidIsoDate, parseUtcDate } from "@/lib/dates";
import {
  calculateDueDate,
  calculateFlag,
  enrichOrders,
  evaluateStageTransition,
  normaliseEmail,
  normaliseReference,
  selectTodaysTen,
  type OrderFlag,
  type OrderRecord,
} from "@/lib/rules";

const TODAY = "2027-01-11";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sampleOrders = JSON.parse(
  fs.readFileSync(path.join(currentDir, "..", "prisma", "orders.json"), "utf8")
) as OrderRecord[];

describe("date calculations", () => {
  it("counts working days Monday to Friday across weekends and year end", () => {
    // Thursday 2026-12-24 + 10 working days -> Thursday 2027-01-07 (ignores public holidays)
    expect(calculateDueDate("2026-12-24", "POLICE_CERT")).toBe("2027-01-07");
    // Thursday 2026-12-31 + 7 working days -> Monday 2027-01-11
    expect(calculateDueDate("2026-12-31", "APOSTILLE")).toBe("2027-01-11");
    // Friday 2027-01-08 + 3 working days -> Wednesday 2027-01-13
    expect(calculateDueDate("2027-01-08", "FINGERPRINT")).toBe("2027-01-13");
  });

  it("starts counting on Monday when an order is received on a weekend", () => {
    // Saturday 2027-01-02 -> Day 1 is Monday 2027-01-04 -> Day 10 is Friday 2027-01-15
    expect(calculateDueDate("2027-01-02", "POLICE_CERT")).toBe("2027-01-15");
    // Sunday 2027-01-03 -> same result as Saturday
    expect(calculateDueDate("2027-01-03", "POLICE_CERT")).toBe("2027-01-15");
  });

  it("validates calendar dates strictly in UTC", () => {
    expect(isValidIsoDate("2027-01-11")).toBe(true);
    expect(isValidIsoDate("2027-02-29")).toBe(false);
    expect(() => parseUtcDate("2027-02-30")).toThrow();
    expect(addWorkingDays("2027-01-11", 2)).toBe("2027-01-13");
  });
});

describe("status flag boundaries on 2027-01-11", () => {
  it("evaluates 10, 11, 13, and 14 January boundaries accurately", () => {
    expect(calculateFlag("2027-01-10", "RECEIVED", TODAY)).toBe("LATE");
    expect(calculateFlag("2027-01-11", "RECEIVED", TODAY)).toBe("AT_RISK");
    expect(calculateFlag("2027-01-13", "ON_HOLD", TODAY)).toBe("AT_RISK");
    expect(calculateFlag("2027-01-14", "RECEIVED", TODAY)).toBe("ON_TRACK");
  });

  it("returns no flag for delivered orders even when due date was before today", () => {
    expect(calculateFlag("2026-12-30", "DELIVERED", TODAY)).toBeNull();
  });
});

describe("normalisation and sample data expectations (section 12)", () => {
  it("trims and lowercases messy emails and normalises references", () => {
    expect(normaliseEmail("Mei.Tanaka@Example.com ")).toBe("mei.tanaka@example.com");
    expect(normaliseEmail("  USER@Example.ORG\t")).toBe("user@example.org");
    expect(normaliseReference(" pt-1003 ")).toBe("PT-1003");
  });

  it("matches every expected due date and flag for all 12 sample orders", () => {
    const enriched = enrichOrders(sampleOrders, TODAY);
    const actual = Object.fromEntries(
      enriched.map((order) => [order.reference, { dueDate: order.dueDate, flag: order.flag }])
    );

    const expected: Record<string, { dueDate: string; flag: OrderFlag }> = {
      "PT-1001": { dueDate: "2027-01-07", flag: "LATE" },
      "PT-1002": { dueDate: "2027-01-11", flag: "AT_RISK" },
      "PT-1003": { dueDate: "2027-01-12", flag: "AT_RISK" },
      "PT-1004": { dueDate: "2027-01-18", flag: "ON_TRACK" },
      "PT-1005": { dueDate: "2026-12-30", flag: null },
      "PT-1006": { dueDate: "2027-01-15", flag: "ON_TRACK" },
      "PT-1007": { dueDate: "2027-01-13", flag: "AT_RISK" },
      "PT-1008": { dueDate: "2027-01-13", flag: "AT_RISK" },
      "PT-1009": { dueDate: "2027-01-06", flag: "LATE" },
      "PT-1010": { dueDate: "2027-01-08", flag: "LATE" },
      "PT-1011": { dueDate: "2027-01-22", flag: "ON_TRACK" },
      "PT-1012": { dueDate: "2027-01-08", flag: "LATE" },
    };

    expect(actual).toEqual(expected);
  });

  it("detects missing hold reasons, possible duplicates, and needed-before-due warnings", () => {
    const enriched = enrichOrders(sampleOrders, TODAY);
    const byRef = Object.fromEntries(enriched.map((o) => [o.reference, o]));

    expect(byRef["PT-1009"].warnings).toContain("Reason missing");
    expect(byRef["PT-1007"].warnings).toEqual(
      expect.arrayContaining(["Possible duplicate", "Needed before due date"])
    );
    expect(byRef["PT-1008"].warnings).toEqual(
      expect.arrayContaining(["Possible duplicate", "Needed before due date"])
    );
    expect(byRef["PT-1011"].warnings).toContain("Needed before due date");
  });

  it("produces the exact expected Today's 10 order for the sample data", () => {
    const todaysTen = selectTodaysTen(sampleOrders, TODAY);
    expect(todaysTen.map((item) => item.reference)).toEqual([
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
  });
});

describe("stage transitions", () => {
  it("allows advancing step-by-step from RECEIVED through DELIVERED and sets stageSince to today", () => {
    const steps = [
      ["RECEIVED", "DOCS_CHECKED"],
      ["DOCS_CHECKED", "SUBMITTED"],
      ["SUBMITTED", "ISSUED"],
      ["ISSUED", "DELIVERED"],
    ] as const;

    for (const [fromStage, toStage] of steps) {
      const result = evaluateStageTransition(
        { stage: fromStage, heldFrom: null, holdReason: null },
        { action: "ADVANCE", actorName: " Priya ", expectedStage: fromStage, today: TODAY }
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.nextOrder).toEqual({
          stage: toStage,
          stageSince: TODAY,
          heldFrom: null,
          holdReason: null,
        });
        expect(result.event).toEqual({
          action: "ADVANCE",
          fromStage,
          toStage,
          reason: null,
          actorName: "Priya",
        });
      }
    }
  });

  it("rejects advancing when on hold or already delivered", () => {
    const onHoldResult = evaluateStageTransition(
      { stage: "ON_HOLD", heldFrom: "RECEIVED", holdReason: "Missing scan" },
      { action: "ADVANCE", actorName: "Sam", expectedStage: "ON_HOLD", today: TODAY }
    );
    expect(onHoldResult.ok).toBe(false);
    if (!onHoldResult.ok) {
      expect(onHoldResult.status).toBe(409);
    }

    const deliveredResult = evaluateStageTransition(
      { stage: "DELIVERED", heldFrom: null, holdReason: null },
      { action: "ADVANCE", actorName: "Sam", expectedStage: "DELIVERED", today: TODAY }
    );
    expect(deliveredResult.ok).toBe(false);
    if (!deliveredResult.ok) {
      expect(deliveredResult.status).toBe(409);
    }
  });

  it("allows holding any non-delivered, non-held stage with a non-blank reason", () => {
    for (const stage of ["RECEIVED", "DOCS_CHECKED", "SUBMITTED", "ISSUED"] as const) {
      const result = evaluateStageTransition(
        { stage, heldFrom: null, holdReason: null },
        {
          action: "HOLD",
          actorName: "Alex",
          expectedStage: stage,
          reason: " Waiting for passport ",
          today: TODAY,
        }
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.nextOrder).toEqual({
          stage: "ON_HOLD",
          stageSince: TODAY,
          heldFrom: stage,
          holdReason: "Waiting for passport",
        });
        expect(result.event.reason).toBe("Waiting for passport");
      }
    }
  });

  it("rejects holding when already on hold, delivered, or given a blank reason", () => {
    const blankReason = evaluateStageTransition(
      { stage: "RECEIVED", heldFrom: null, holdReason: null },
      { action: "HOLD", actorName: "Alex", expectedStage: "RECEIVED", reason: "   ", today: TODAY }
    );
    expect(blankReason.ok).toBe(false);
    if (!blankReason.ok) {
      expect(blankReason.status).toBe(400);
    }

    const alreadyHeld = evaluateStageTransition(
      { stage: "ON_HOLD", heldFrom: "RECEIVED", holdReason: "Reason" },
      { action: "HOLD", actorName: "Alex", expectedStage: "ON_HOLD", reason: "New", today: TODAY }
    );
    expect(alreadyHeld.ok).toBe(false);
    if (!alreadyHeld.ok) {
      expect(alreadyHeld.status).toBe(409);
    }

    const deliveredHold = evaluateStageTransition(
      { stage: "DELIVERED", heldFrom: null, holdReason: null },
      {
        action: "HOLD",
        actorName: "Alex",
        expectedStage: "DELIVERED",
        reason: "Late change",
        today: TODAY,
      }
    );
    expect(deliveredHold.ok).toBe(false);
    if (!deliveredHold.ok) {
      expect(deliveredHold.status).toBe(409);
    }
  });

  it("allows releasing an order on hold (including PT-1009 with no holdReason) and rejects releasing active orders", () => {
    const releaseNoReason = evaluateStageTransition(
      { stage: "ON_HOLD", heldFrom: "DOCS_CHECKED", holdReason: null },
      { action: "RELEASE", actorName: "Jordan", expectedStage: "ON_HOLD", today: TODAY }
    );

    expect(releaseNoReason.ok).toBe(true);
    if (releaseNoReason.ok) {
      expect(releaseNoReason.nextOrder).toEqual({
        stage: "DOCS_CHECKED",
        stageSince: TODAY,
        heldFrom: null,
        holdReason: null,
      });
      expect(releaseNoReason.event).toEqual({
        action: "RELEASE",
        fromStage: "ON_HOLD",
        toStage: "DOCS_CHECKED",
        reason: null,
        actorName: "Jordan",
      });
    }

    const releaseActive = evaluateStageTransition(
      { stage: "SUBMITTED", heldFrom: null, holdReason: null },
      { action: "RELEASE", actorName: "Jordan", expectedStage: "SUBMITTED", today: TODAY }
    );
    expect(releaseActive.ok).toBe(false);
    if (!releaseActive.ok) {
      expect(releaseActive.status).toBe(409);
    }
  });

  it("rejects blank staff names with 400 and stale expectedStage with 409", () => {
    const blankActor = evaluateStageTransition(
      { stage: "RECEIVED", heldFrom: null, holdReason: null },
      { action: "ADVANCE", actorName: "   ", expectedStage: "RECEIVED", today: TODAY }
    );
    expect(blankActor.ok).toBe(false);
    if (!blankActor.ok) {
      expect(blankActor.status).toBe(400);
    }

    const staleStage = evaluateStageTransition(
      { stage: "DOCS_CHECKED", heldFrom: null, holdReason: null },
      { action: "ADVANCE", actorName: "Jordan", expectedStage: "RECEIVED", today: TODAY }
    );
    expect(staleStage.ok).toBe(false);
    if (!staleStage.ok) {
      expect(staleStage.status).toBe(409);
      expect(staleStage.code).toBe("STAGE_CHANGED");
    }
  });
});
