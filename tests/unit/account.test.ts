import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Data export and account deletion: the CSV writer, the delete order, and the
 * access rules of DELETE /api/account, the export route and the Clerk
 * webhook (with Clerk, Prisma and the session mocked).
 */

const mocks = vi.hoisted(() => ({
  user: { id: "u1", externalId: "user_clerk1", isDemo: false } as {
    id: string;
    externalId: string | null;
    isDemo: boolean;
  },
  calls: [] as string[],
  clerkDelete: vi.fn(),
  verifyWebhook: vi.fn(),
  deleteAccountData: vi.fn(),
  buildExport: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(async () => mocks.user),
}));
vi.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({ users: { deleteUser: mocks.clerkDelete } }),
}));
vi.mock("@clerk/nextjs/errors", () => ({
  isClerkAPIResponseError: (e: unknown) =>
    !!e && (e as { clerk?: boolean }).clerk === true,
}));
vi.mock("@clerk/nextjs/webhooks", () => ({
  verifyWebhook: mocks.verifyWebhook,
}));
vi.mock("@/lib/db", () => ({
  db: {
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn("tx")),
  },
}));
vi.mock("@/lib/account", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/account")>()),
  deleteAccountData: mocks.deleteAccountData,
}));
vi.mock("@/lib/account-export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/account-export")>()),
  buildExport: mocks.buildExport,
}));

import { deleteUserRows } from "@/lib/account";
import { csvCell, isExportKey, toCsv } from "@/lib/account-export";
import { DELETE } from "@/app/api/account/route";
import { GET as exportGet } from "@/app/api/account/export/[type]/route";
import { POST as webhook } from "@/app/api/webhooks/clerk/route";

const ctx = (params: Record<string, string> = {}) => ({
  params: Promise.resolve(params),
});
const deleteRequest = (body: unknown) =>
  new Request("http://x/api/account", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  mocks.user = { id: "u1", externalId: "user_clerk1", isDemo: false };
  mocks.calls.length = 0;
  mocks.clerkDelete.mockReset().mockImplementation(async () => {
    mocks.calls.push("clerk");
  });
  mocks.deleteAccountData.mockReset().mockImplementation(async () => {
    mocks.calls.push("data");
    return true;
  });
  mocks.verifyWebhook.mockReset();
  mocks.buildExport.mockReset().mockResolvedValue("﻿a,b\r\n");
});

describe("CSV writer", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a, b")).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
  });

  it("defuses text that a spreadsheet would run as a formula", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("=1,2")).toBe(`"'=1,2"`);
  });

  it("keeps numbers as numbers (a negative weight is not a formula)", () => {
    expect(csvCell(-10)).toBe("-10");
    expect(csvCell(62.5)).toBe("62.5");
    expect(csvCell(Number.NaN)).toBe("");
  });

  it("writes empties, booleans and UTC dates", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(true)).toBe("yes");
    expect(csvCell(new Date("2026-12-07T05:30:00Z"))).toBe(
      "2026-12-07T05:30:00.000Z",
    );
  });

  it("starts with a BOM (Excel reads UTF-8) and uses CRLF rows", () => {
    const csv = toCsv(["food", "kcal"], [["Dal, tadka", 180]]);
    expect(csv).toBe('﻿food,kcal\r\n"Dal, tadka",180\r\n');
  });

  it("only accepts real export names", () => {
    expect(isExportKey("sets")).toBe(true);
    expect(isExportKey("toString")).toBe(false);
    expect(isExportKey("__proto__")).toBe(false);
  });
});

describe("deleteUserRows", () => {
  it("removes sessions, templates and meals before the user", async () => {
    const order: string[] = [];
    const model = (name: string) => ({
      deleteMany: vi.fn(async () => {
        order.push(name);
        return { count: 1 };
      }),
    });
    const tx = {
      workoutSession: model("sessions"),
      workoutTemplate: model("templates"),
      meal: model("meals"),
      food: model("estimate-foods"),
      user: model("user"),
    };
    await deleteUserRows(tx as never, "u1");
    expect(order).toEqual([
      "sessions",
      "templates",
      "meals",
      "estimate-foods",
      "user",
    ]);
  });
});

describe("DELETE /api/account", () => {
  it("deletes the Clerk login first, then the data", async () => {
    const res = await DELETE(deleteRequest({ confirm: "DELETE" }), ctx());
    expect(res.status).toBe(200);
    expect(mocks.clerkDelete).toHaveBeenCalledWith("user_clerk1");
    expect(mocks.deleteAccountData).toHaveBeenCalledWith("tx", "user_clerk1");
    expect(mocks.calls).toEqual(["clerk", "data"]);
  });

  it("needs the typed confirmation", async () => {
    for (const body of [{}, { confirm: "delete" }, { confirm: "yes" }]) {
      const res = await DELETE(deleteRequest(body), ctx());
      expect(res.status).toBe(400);
    }
    expect(mocks.clerkDelete).not.toHaveBeenCalled();
    expect(mocks.deleteAccountData).not.toHaveBeenCalled();
  });

  it("refuses demo workspaces", async () => {
    mocks.user = { id: "d1", externalId: null, isDemo: true };
    const res = await DELETE(deleteRequest({ confirm: "DELETE" }), ctx());
    expect(res.status).toBe(403);
    expect(mocks.clerkDelete).not.toHaveBeenCalled();
  });

  it("deletes nothing if Clerk fails", async () => {
    mocks.clerkDelete.mockRejectedValueOnce(new Error("clerk down"));
    const res = await DELETE(deleteRequest({ confirm: "DELETE" }), ctx());
    expect(res.status).toBe(500);
    expect(mocks.deleteAccountData).not.toHaveBeenCalled();
  });

  it("still deletes the data if the Clerk user is already gone", async () => {
    mocks.clerkDelete.mockRejectedValueOnce({ clerk: true, status: 404 });
    const res = await DELETE(deleteRequest({ confirm: "DELETE" }), ctx());
    expect(res.status).toBe(200);
    expect(mocks.deleteAccountData).toHaveBeenCalled();
  });
});

describe("GET /api/account/export/[type]", () => {
  it("downloads the caller's CSV", async () => {
    const res = await exportGet(new Request("http://x"), ctx({ type: "sets" }));
    expect(res.status).toBe(200);
    expect(mocks.buildExport).toHaveBeenCalledWith("sets", "u1");
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toMatch(
      /^attachment; filename="gymlog-sets-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
  });

  it("404s an unknown file", async () => {
    const res = await exportGet(
      new Request("http://x"),
      ctx({ type: "passwords" }),
    );
    expect(res.status).toBe(404);
    expect(mocks.buildExport).not.toHaveBeenCalled();
  });
});

describe("POST /api/webhooks/clerk", () => {
  const post = () =>
    webhook(new Request("http://x", { method: "POST", body: "{}" }) as never);

  it("rejects an unverified request without deleting anything", async () => {
    mocks.verifyWebhook.mockRejectedValueOnce(new Error("bad signature"));
    const res = await post();
    expect(res.status).toBe(400);
    expect(mocks.deleteAccountData).not.toHaveBeenCalled();
  });

  it("deletes the data of a user deleted in Clerk", async () => {
    mocks.verifyWebhook.mockResolvedValueOnce({
      type: "user.deleted",
      data: { id: "user_clerk9", deleted: true },
    });
    const res = await post();
    expect(res.status).toBe(200);
    expect(mocks.deleteAccountData).toHaveBeenCalledWith("tx", "user_clerk9");
  });

  it("ignores other events", async () => {
    mocks.verifyWebhook.mockResolvedValueOnce({
      type: "user.updated",
      data: { id: "user_clerk9" },
    });
    const res = await post();
    expect(res.status).toBe(200);
    expect(mocks.deleteAccountData).not.toHaveBeenCalled();
  });
});
