import { describe, expect, it } from "vitest";
import type { ActivityLogRecord } from "@/lib/activity-logs";
import type { RoleId } from "@/lib/rbac";
import { handleServerApiRequest } from "@/lib/server-api";
import { createMemoryServerStorageAdapter } from "@/lib/server-storage";
import type { StoredShowroomEnvelope } from "@/lib/showroom-envelope";

function buildSeededShowroom(): StoredShowroomEnvelope {
  return {
    version: 1,
    data: {
      items: [
        {
          id: "part-1",
          owner_id: null,
          kind: "part",
          name: "Front Brake Pad",
          sku: "FBP-001",
          category: "",
          model: "SPLENDOR PLUS",
          variant: "",
          colour: "",
          engine_cc: 0,
          vin: null,
          engine_number: null,
          quantity: 6,
          purchase_price: 0,
          selling_price: 320,
          supplier: "",
          arrival_date: "2026-12-01",
          created_at: "2026-12-01T10:00:00.000Z",
          updated_at: "2026-12-01T10:00:00.000Z",
          updated_by: null,
          updated_by_name: "Legacy Seed",
        },
        {
          id: "bike-1",
          owner_id: null,
          kind: "bike",
          name: "SPLENDOR PLUS",
          sku: null,
          category: "DRS · Single Channel ABS",
          model: "SPLENDOR PLUS",
          variant: "XTEC",
          colour: "Matte Grey",
          engine_cc: 0,
          vin: null,
          engine_number: null,
          quantity: 5,
          purchase_price: 0,
          selling_price: 0,
          supplier: "",
          arrival_date: "2026-12-01",
          created_at: "2026-12-01T10:00:00.000Z",
          updated_at: "2026-12-01T10:00:00.000Z",
          updated_by: null,
          updated_by_name: "Legacy Seed",
        },
      ],
      movements: [
        {
          id: "sale-1",
          inventory_id: "bike-1",
          item_name: "SPLENDOR PLUS",
          kind: "bike",
          action: "Stock out",
          change: -1,
          quantity_after: 5,
          created_at: "2026-12-10T11:00:00.000Z",
          modified_by: null,
          modified_by_name: "Cash",
        },
      ],
      saleDetails: {
        "sale-1": {
          customerName: "Amit Verma",
          customerPhone: "9829011223",
          customerAddress: "Phalodi",
          chassisNumber: "MBLHA11A126000401",
          engineNumber: "HA11E126000401",
          salePrice: 84000,
          paidByCustomer: 50000,
          invoiceNumber: "SFA-101",
          notes: "Initial booking cash balance",
        },
      },
      bookings: [
        {
          id: "booking-1",
          customerName: "Suresh Bishnoi",
          bikeModel: "SPLENDOR PLUS",
          colour: "Matte Grey",
          deliveryDate: "2026-12-28",
          soldBy: "IDFC",
          advancePayment: 10000,
          chassisNumber: "MBLHA11A126000499",
          delivered: false,
          deliveredAt: null,
          createdAt: "2026-12-12T08:00:00.000Z",
        },
      ],
    },
  };
}

function extractCookiePair(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) throw new Error("Missing expected Set-Cookie header");
  return setCookie.split(";")[0] ?? "";
}

async function callApi(
  adapter: ReturnType<typeof createMemoryServerStorageAdapter>,
  path: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
  } = {},
): Promise<{ status: number; data: Record<string, unknown>; response: Response }> {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");

  const req = new Request(`https://shree-falodi-automobile.vercel.app${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const response = await handleServerApiRequest(req, adapter);
  const data = (await response.json()) as Record<string, unknown>;
  return { status: response.status, data, response };
}

async function setupFullShowroomActors() {
  const adapter = createMemoryServerStorageAdapter(buildSeededShowroom());

  // 1. Setup initial Owner account
  const setupRes = await callApi(adapter, "/api/auth/setup-owner", {
    method: "POST",
    body: {
      name: "Keshav Owner",
      email: "owner@shreefalodi.in",
      password: "OwnerPassword123!",
    },
  });
  expect(setupRes.status).toBe(201);
  const ownerCookie = extractCookiePair(setupRes.response);
  const ownerUser = setupRes.data["user"] as { id: string; role: RoleId };

  // 2. Create every remaining predefined role account and sign each one in
  const roleSeeds: Array<{ role: Exclude<RoleId, "owner">; name: string; email: string }> = [
    { role: "manager", name: "Ramesh Manager", email: "manager@shreefalodi.in" },
    { role: "sales_manager", name: "Rahul Sales", email: "sales@shreefalodi.in" },
    { role: "financer", name: "Priya Financer", email: "financer@shreefalodi.in" },
    { role: "parts_manager", name: "Anil Parts", email: "parts@shreefalodi.in" },
    { role: "mechanic", name: "Vikas Mechanic", email: "mechanic@shreefalodi.in" },
    { role: "computer_operator", name: "Deepak Operator", email: "operator@shreefalodi.in" },
  ];

  const sessions: Record<RoleId, { cookie: string; id: string }> = {
    owner: { cookie: ownerCookie, id: ownerUser.id },
  } as Record<RoleId, { cookie: string; id: string }>;

  for (const seed of roleSeeds) {
    const created = await callApi(adapter, "/api/users", {
      method: "POST",
      cookie: ownerCookie,
      body: {
        name: seed.name,
        email: seed.email,
        password: "StaffPassword123!",
        role: seed.role,
      },
    });
    expect(created.status).toBe(201);

    const loginRes = await callApi(adapter, "/api/auth/login", {
      method: "POST",
      body: {
        email: seed.email,
        password: "StaffPassword123!",
      },
    });
    expect(loginRes.status).toBe(200);
    const createdUser = created.data["user"] as { id: string };
    sessions[seed.role] = {
      cookie: extractCookiePair(loginRes.response),
      id: createdUser.id,
    };
  }

  return { adapter, sessions };
}

describe("Server RBAC, multi-role isolation, and audit logs", () => {
  it("blocks unauthenticated requests, preserves existing data on Owner setup, and rejects duplicate setup", async () => {
    const adapter = createMemoryServerStorageAdapter(buildSeededShowroom());

    const initialSession = await callApi(adapter, "/api/auth/session");
    expect(initialSession.status).toBe(200);
    expect(initialSession.data["needsOwnerSetup"]).toBe(true);

    expect((await callApi(adapter, "/api/showroom/data")).status).toBe(401);
    expect((await callApi(adapter, "/api/users")).status).toBe(401);
    expect((await callApi(adapter, "/api/activity-logs")).status).toBe(401);

    const setup = await callApi(adapter, "/api/auth/setup-owner", {
      method: "POST",
      body: {
        name: "Keshav Owner",
        email: "owner@shreefalodi.in",
        password: "OwnerPassword123!",
      },
    });
    expect(setup.status).toBe(201);
    const ownerCookie = extractCookiePair(setup.response);

    // Existing seeded data remains intact
    const showroom = await callApi(adapter, "/api/showroom/data", { cookie: ownerCookie });
    expect(showroom.status).toBe(200);
    const snap = showroom.data["snapshot"] as {
      items: unknown[];
      movements: unknown[];
      bookings: unknown[];
    };
    expect(snap.items).toHaveLength(2);
    expect(snap.movements).toHaveLength(1);
    expect(snap.bookings).toHaveLength(1);

    // Second setup attempt must return 409
    const dupSetup = await callApi(adapter, "/api/auth/setup-owner", {
      method: "POST",
      body: {
        name: "Intruder",
        email: "intruder@shreefalodi.in",
        password: "Password123!",
      },
    });
    expect(dupSetup.status).toBe(409);

    // Legacy unguarded POST is blocked
    expect(
      (
        await callApi(adapter, "/api/showroom-store", {
          method: "POST",
          cookie: ownerCookie,
          body: {},
        })
      ).status,
    ).toBe(403);
  });

  it("enforces permissions for all 7 predefined roles across modules and fields", async () => {
    const { adapter, sessions } = await setupFullShowroomActors();

    // Financer: snapshot filters out Parts & Bookings; can ONLY update Sale Price, Paid by Customer, Sold By, Notes
    const financerData = await callApi(adapter, "/api/showroom/data", {
      cookie: sessions.financer.cookie,
    });
    expect(financerData.status).toBe(200);
    const fSnap = financerData.data["snapshot"] as {
      items: Array<{ kind: string }>;
      bookings: unknown[];
    };
    expect(fSnap.items.every((i) => i.kind === "bike")).toBe(true);
    expect(fSnap.bookings).toHaveLength(0);

    // Financer CAN update finance fields on existing sale
    const financerFinanceOk = await callApi(adapter, "/api/showroom/sales/sale-1/details", {
      method: "PATCH",
      cookie: sessions.financer.cookie,
      body: {
        soldBy: "IDFC",
        details: {
          salePrice: 86000,
          paidByCustomer: 70000,
          notes: "IDFC loan disbursed",
        },
      },
    });
    expect(financerFinanceOk.status).toBe(200);

    // Financer CANNOT modify customer/chassis/invoice details or create/delete sales/inventory
    const financerNonFinanceBlocked = await callApi(adapter, "/api/showroom/sales/sale-1/details", {
      method: "PATCH",
      cookie: sessions.financer.cookie,
      body: {
        details: {
          customerName: "Tampered Name",
          salePrice: 86000,
        },
      },
    });
    expect(financerNonFinanceBlocked.status).toBe(403);

    expect(
      (
        await callApi(adapter, "/api/showroom/sales/sale-1", {
          method: "DELETE",
          cookie: sessions.financer.cookie,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await callApi(adapter, "/api/showroom/items/part-1/movement", {
          method: "POST",
          cookie: sessions.financer.cookie,
          body: { expectedQuantity: 6, delta: -1 },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await callApi(adapter, "/api/showroom/bookings", {
          method: "POST",
          cookie: sessions.financer.cookie,
          body: {
            customerName: "Blocked",
            bikeModel: "SPLENDOR PLUS",
            colour: "Matte Grey",
            deliveryDate: "2026-12-28",
            soldBy: "Cash",
            advancePayment: 5000,
            chassisNumber: "MBL123",
            allowOutOfStock: true,
          },
        })
      ).status,
    ).toBe(403);

    // Sales Manager: full Sales, Bikes, Bookings; read-only Parts (403 on edit)
    expect(
      (
        await callApi(adapter, "/api/showroom/items/bike-1/movement", {
          method: "POST",
          cookie: sessions.sales_manager.cookie,
          body: { expectedQuantity: 5, delta: 1, meta: { addedBy: "Rahul Sales" } },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await callApi(adapter, "/api/showroom/items/part-1/movement", {
          method: "POST",
          cookie: sessions.sales_manager.cookie,
          body: { expectedQuantity: 6, delta: -1 },
        })
      ).status,
    ).toBe(403);
    expect(
      (await callApi(adapter, "/api/users", { cookie: sessions.sales_manager.cookie })).status,
    ).toBe(403);

    // Parts Inventory Manager: full Parts; read-only Bikes/Sales; no Bookings
    expect(
      (
        await callApi(adapter, "/api/showroom/items/part-1/movement", {
          method: "POST",
          cookie: sessions.parts_manager.cookie,
          body: { expectedQuantity: 6, delta: 2 },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await callApi(adapter, "/api/showroom/items/bike-1/movement", {
          method: "POST",
          cookie: sessions.parts_manager.cookie,
          body: { expectedQuantity: 6, delta: -1, meta: { isSale: true } },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await callApi(adapter, "/api/showroom/bookings/booking-1", {
          method: "DELETE",
          cookie: sessions.parts_manager.cookie,
        })
      ).status,
    ).toBe(403);

    // Mechanic: strict read-only (sees items/sales, Bookings stripped, zero mutations allowed)
    const mechanicSnap = (
      await callApi(adapter, "/api/showroom/data", { cookie: sessions.mechanic.cookie })
    ).data["snapshot"] as { items: unknown[]; bookings: unknown[] };
    expect(mechanicSnap.items).toHaveLength(2);
    expect(mechanicSnap.bookings).toHaveLength(0);
    expect(
      (
        await callApi(adapter, "/api/showroom/items/part-1/movement", {
          method: "POST",
          cookie: sessions.mechanic.cookie,
          body: { expectedQuantity: 8, delta: -1 },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await callApi(adapter, "/api/showroom/items", {
          method: "POST",
          cookie: sessions.mechanic.cookie,
          body: {
            kind: "part",
            name: "Clutch Cable",
            sku: null,
            model: "SPLENDOR PLUS",
            quantity: 5,
            selling_price: 150,
            category: "",
            variant: "",
            colour: "",
            engine_cc: 0,
            vin: null,
            engine_number: null,
            purchase_price: 0,
            supplier: "",
            arrival_date: "2026-12-15",
          },
        })
      ).status,
    ).toBe(403);

    // Computer Operator: full operational writes + restricted staff management, NO Activity Logs
    expect(
      (
        await callApi(adapter, "/api/showroom/items", {
          method: "POST",
          cookie: sessions.computer_operator.cookie,
          body: {
            kind: "part",
            name: "Air Filter",
            sku: null,
            model: "HF DELUXE",
            quantity: 10,
            selling_price: 190,
            category: "",
            variant: "",
            colour: "",
            engine_cc: 0,
            vin: null,
            engine_number: null,
            purchase_price: 0,
            supplier: "",
            arrival_date: "2026-12-15",
          },
        })
      ).status,
    ).toBe(201);
    expect(
      (await callApi(adapter, "/api/activity-logs", { cookie: sessions.computer_operator.cookie }))
        .status,
    ).toBe(403);
    expect(
      (
        await callApi(adapter, `/api/users/${sessions.owner.id}`, {
          method: "PATCH",
          cookie: sessions.computer_operator.cookie,
          body: { name: "Hacked Owner" },
        })
      ).status,
    ).toBe(403);

    // Manager: CAN view Activity Logs, CANNOT edit Owner or alter permission matrix
    expect(
      (await callApi(adapter, "/api/activity-logs", { cookie: sessions.manager.cookie })).status,
    ).toBe(200);
    expect(
      (
        await callApi(adapter, `/api/users/${sessions.owner.id}`, {
          method: "PATCH",
          cookie: sessions.manager.cookie,
          body: { active: false },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await callApi(adapter, "/api/rbac/permissions", {
          method: "PUT",
          cookie: sessions.manager.cookie,
          body: { overrides: { mechanic: { parts: { edit: true } } } },
        })
      ).status,
    ).toBe(403);

    // Owner: can update configurable role permissions & reflect immediately for staff
    const permRes = await callApi(adapter, "/api/rbac/permissions", {
      method: "PUT",
      cookie: sessions.owner.cookie,
      body: {
        overrides: {
          mechanic: {
            bookings: { view: true },
          },
        },
      },
    });
    expect(permRes.status).toBe(200);
    const refreshedMech = (
      await callApi(adapter, "/api/showroom/data", { cookie: sessions.mechanic.cookie })
    ).data["snapshot"] as { bookings: unknown[] };
    expect(refreshedMech.bookings).toHaveLength(1);
  });

  it("prevents self role escalation, blocks deactivated sessions, and enforces immutable audit logs", async () => {
    const { adapter, sessions } = await setupFullShowroomActors();

    // Self role escalation attempt by Manager
    const selfEsc = await callApi(adapter, `/api/users/${sessions.manager.id}`, {
      method: "PATCH",
      cookie: sessions.manager.cookie,
      body: { role: "owner" },
    });
    expect(selfEsc.status).toBe(403);

    // Deactivate Mechanic by Owner -> active cookie immediately invalid & login fails
    const deact = await callApi(adapter, `/api/users/${sessions.mechanic.id}`, {
      method: "PATCH",
      cookie: sessions.owner.cookie,
      body: { active: false },
    });
    expect(deact.status).toBe(200);
    expect(
      (await callApi(adapter, "/api/showroom/data", { cookie: sessions.mechanic.cookie })).status,
    ).toBe(401);
    expect(
      (
        await callApi(adapter, "/api/auth/login", {
          method: "POST",
          body: { email: "mechanic@shreefalodi.in", password: "StaffPassword123!" },
        })
      ).status,
    ).toBe(403);

    // Activity Log immutability (PUT / PATCH / DELETE rejected even for Owner & Manager)
    for (const method of ["PUT", "PATCH", "DELETE"]) {
      expect(
        (
          await callApi(adapter, "/api/activity-logs", {
            method,
            cookie: sessions.owner.cookie,
            body: {},
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await callApi(adapter, "/api/activity-logs", {
            method,
            cookie: sessions.manager.cookie,
            body: {},
          })
        ).status,
      ).toBe(403);
    }

    // Archive retention is strictly Owner-only
    expect(
      (
        await callApi(adapter, "/api/activity-logs/archive", {
          method: "POST",
          cookie: sessions.manager.cookie,
          body: { olderThanDays: 90 },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await callApi(adapter, "/api/activity-logs/archive", {
          method: "POST",
          cookie: sessions.owner.cookie,
          body: { olderThanDays: 90 },
        })
      ).status,
    ).toBe(200);

    // Verify audit logs capture Unauthorized attempts + diffs without any leaked credentials/tokens
    const logsRes = await callApi(adapter, "/api/activity-logs", {
      cookie: sessions.owner.cookie,
    });
    expect(logsRes.status).toBe(200);
    const logs = logsRes.data["logs"] as ActivityLogRecord[];
    expect(logs.some((l) => l.action === "Unauthorized")).toBe(true);
    expect(
      logs.some(
        (l) =>
          l.module === "User Management" &&
          l.changes.some(
            (c) => c.field === "active" && c.previousValue === "Yes" && c.newValue === "No",
          ),
      ),
    ).toBe(true);

    const serialized = JSON.stringify(logs);
    expect(serialized).not.toContain("OwnerPassword123!");
    expect(serialized).not.toContain("StaffPassword123!");
    expect(serialized).not.toContain("passwordHash");
  });
});
