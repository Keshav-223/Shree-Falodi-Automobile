import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BlobNotFoundError, get, put } from "@vercel/blob";
import type { ActivityLogRecord } from "./activity-logs";
import type { EmployeeUser } from "./auth-types";
import { generateRuntimeSecret } from "./server-crypto";
import {
  EMPTY_ENVELOPE,
  normalizeStoredEnvelope,
  SHOWROOM_BLOB_PATH,
  type StoredShowroomEnvelope,
} from "./showroom-envelope";
import { isRoleId, type PermissionOverrides, type RoleId } from "./rbac";

export const RBAC_BLOB_PATH = "showroom-rbac.json";
export const AUDIT_BLOB_PATH = "showroom-audit.json";
export const AUDIT_ARCHIVE_BLOB_PATH = "showroom-audit-archive.json";

export interface StoredUserRecord extends EmployeeUser {
  passwordHash: string;
}

export interface StoredSessionRecord {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredRbacEnvelope {
  version: number;
  signingSecret: string;
  users: StoredUserRecord[];
  sessions: StoredSessionRecord[];
  permissionOverrides: PermissionOverrides;
}

export interface StoredAuditEnvelope {
  version: number;
  logs: ActivityLogRecord[];
}

export interface ServerStorageAdapter {
  readShowroom(): Promise<StoredShowroomEnvelope>;
  writeShowroom(envelope: StoredShowroomEnvelope): Promise<void>;
  readRbac(): Promise<StoredRbacEnvelope>;
  writeRbac(envelope: StoredRbacEnvelope): Promise<void>;
  readAudit(): Promise<StoredAuditEnvelope>;
  writeAudit(envelope: StoredAuditEnvelope): Promise<void>;
  readAuditArchive(): Promise<StoredAuditEnvelope>;
  writeAuditArchive(envelope: StoredAuditEnvelope): Promise<void>;
}

/** Return whether private Vercel Blob credentials exist in the server runtime. */
export function hasVercelBlobCredentials(): boolean {
  if (typeof process === "undefined") return false;
  const rwToken = process.env["BLOB_READ_WRITE_TOKEN"]?.trim();
  if (rwToken) return true;
  const oidcToken = process.env["VERCEL_OIDC_TOKEN"]?.trim();
  const storeId = process.env["BLOB_STORE_ID"]?.trim();
  return Boolean(oidcToken && storeId);
}

function defaultSigningSecret(): string {
  const configured =
    typeof process !== "undefined" ? process.env["AUTH_SECRET"]?.trim() : undefined;
  if (configured) return configured;
  const blobToken =
    typeof process !== "undefined" ? process.env["BLOB_READ_WRITE_TOKEN"]?.trim() : undefined;
  if (blobToken) {
    return crypto.createHmac("sha256", blobToken).update("shree-falodi-rbac-v1").digest("hex");
  }
  return generateRuntimeSecret();
}

export function createEmptyRbacEnvelope(): StoredRbacEnvelope {
  return {
    version: 0,
    signingSecret: defaultSigningSecret(),
    users: [],
    sessions: [],
    permissionOverrides: {},
  };
}

export function createEmptyAuditEnvelope(): StoredAuditEnvelope {
  return {
    version: 0,
    logs: [],
  };
}

function normalizeUserRecord(raw: unknown): StoredUserRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r["id"] !== "string" ||
    typeof r["name"] !== "string" ||
    typeof r["email"] !== "string" ||
    typeof r["passwordHash"] !== "string" ||
    !isRoleId(r["role"])
  ) {
    return null;
  }
  return {
    id: r["id"],
    name: r["name"],
    email: r["email"],
    role: r["role"] as RoleId,
    active: Boolean(r["active"] ?? true),
    passwordHash: r["passwordHash"],
    createdAt: typeof r["createdAt"] === "string" ? r["createdAt"] : new Date().toISOString(),
    updatedAt: typeof r["updatedAt"] === "string" ? r["updatedAt"] : new Date().toISOString(),
    lastLoginAt: typeof r["lastLoginAt"] === "string" ? r["lastLoginAt"] : null,
  };
}

export function normalizeRbacEnvelope(raw: unknown): StoredRbacEnvelope {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return createEmptyRbacEnvelope();
  const obj = raw as Record<string, unknown>;
  const rawUsers = Array.isArray(obj["users"]) ? obj["users"] : [];
  const rawSessions = Array.isArray(obj["sessions"]) ? obj["sessions"] : [];
  const rawOverrides =
    obj["permissionOverrides"] &&
    typeof obj["permissionOverrides"] === "object" &&
    !Array.isArray(obj["permissionOverrides"])
      ? (obj["permissionOverrides"] as PermissionOverrides)
      : {};
  const secret =
    typeof obj["signingSecret"] === "string" && obj["signingSecret"].length >= 32
      ? obj["signingSecret"]
      : defaultSigningSecret();

  return {
    version: typeof obj["version"] === "number" ? obj["version"] : Date.now(),
    signingSecret: secret,
    users: rawUsers.map(normalizeUserRecord).filter((u): u is StoredUserRecord => Boolean(u)),
    sessions: rawSessions.filter(
      (s): s is StoredSessionRecord =>
        Boolean(s) &&
        typeof s === "object" &&
        typeof (s as StoredSessionRecord).id === "string" &&
        typeof (s as StoredSessionRecord).userId === "string" &&
        typeof (s as StoredSessionRecord).expiresAt === "string",
    ),
    permissionOverrides: rawOverrides,
  };
}

export function normalizeAuditEnvelope(raw: unknown): StoredAuditEnvelope {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return createEmptyAuditEnvelope();
  const obj = raw as Record<string, unknown>;
  const logs = Array.isArray(obj["logs"]) ? (obj["logs"] as ActivityLogRecord[]) : [];
  return {
    version: typeof obj["version"] === "number" ? obj["version"] : Date.now(),
    logs,
  };
}

async function readPrivateBlobJson(blobPath: string): Promise<unknown> {
  try {
    const result = await get(blobPath, { access: "private", useCache: false });
    if (!result || result.statusCode !== 200) return null;
    return (await new Response(result.stream).json()) as unknown;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

async function writePrivateBlobJson(blobPath: string, payload: unknown): Promise<void> {
  await put(blobPath, JSON.stringify(payload), {
    access: "private",
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });
}

/** Private Vercel Blob storage adapter for production deployments. */
export function createVercelBlobStorageAdapter(): ServerStorageAdapter {
  return {
    async readShowroom() {
      const parsed = await readPrivateBlobJson(SHOWROOM_BLOB_PATH);
      return normalizeStoredEnvelope(parsed);
    },
    async writeShowroom(envelope) {
      await writePrivateBlobJson(SHOWROOM_BLOB_PATH, envelope);
    },
    async readRbac() {
      const parsed = await readPrivateBlobJson(RBAC_BLOB_PATH);
      return normalizeRbacEnvelope(parsed);
    },
    async writeRbac(envelope) {
      await writePrivateBlobJson(RBAC_BLOB_PATH, envelope);
    },
    async readAudit() {
      const parsed = await readPrivateBlobJson(AUDIT_BLOB_PATH);
      return normalizeAuditEnvelope(parsed);
    },
    async writeAudit(envelope) {
      await writePrivateBlobJson(AUDIT_BLOB_PATH, envelope);
    },
    async readAuditArchive() {
      const parsed = await readPrivateBlobJson(AUDIT_ARCHIVE_BLOB_PATH);
      return normalizeAuditEnvelope(parsed);
    },
    async writeAuditArchive(envelope) {
      await writePrivateBlobJson(AUDIT_ARCHIVE_BLOB_PATH, envelope);
    },
  };
}

/** Disk JSON storage adapter for local Vite dev and preview servers. */
export function createDiskStorageAdapter(baseDir = process.cwd()): ServerStorageAdapter {
  const showroomFile = path.resolve(baseDir, ".showroom-store.json");
  const rbacFile = path.resolve(baseDir, ".showroom-rbac.json");
  const auditFile = path.resolve(baseDir, ".showroom-audit.json");
  const archiveFile = path.resolve(baseDir, ".showroom-audit-archive.json");

  const readJson = (file: string): unknown => {
    try {
      if (!fs.existsSync(file)) return null;
      return JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    } catch {
      return null;
    }
  };
  const writeJson = (file: string, data: unknown) => {
    fs.writeFileSync(file, JSON.stringify(data), "utf8");
  };

  return {
    async readShowroom() {
      return normalizeStoredEnvelope(readJson(showroomFile));
    },
    async writeShowroom(envelope) {
      writeJson(showroomFile, envelope);
    },
    async readRbac() {
      const normalized = normalizeRbacEnvelope(readJson(rbacFile));
      if (!fs.existsSync(rbacFile)) {
        // Persist generated signingSecret locally so dev restarts preserve valid session tokens.
        writeJson(rbacFile, normalized);
      }
      return normalized;
    },
    async writeRbac(envelope) {
      writeJson(rbacFile, envelope);
    },
    async readAudit() {
      return normalizeAuditEnvelope(readJson(auditFile));
    },
    async writeAudit(envelope) {
      writeJson(auditFile, envelope);
    },
    async readAuditArchive() {
      return normalizeAuditEnvelope(readJson(archiveFile));
    },
    async writeAuditArchive(envelope) {
      writeJson(archiveFile, envelope);
    },
  };
}

/** Isolated in-memory adapter for unit and RBAC security integration tests. */
export function createMemoryServerStorageAdapter(
  initialShowroom: StoredShowroomEnvelope = EMPTY_ENVELOPE,
): ServerStorageAdapter {
  let showroom = normalizeStoredEnvelope(initialShowroom);
  let rbac = createEmptyRbacEnvelope();
  let audit = createEmptyAuditEnvelope();
  let archive = createEmptyAuditEnvelope();

  return {
    async readShowroom() {
      return structuredClone(showroom);
    },
    async writeShowroom(envelope) {
      showroom = structuredClone(envelope);
    },
    async readRbac() {
      return structuredClone(rbac);
    },
    async writeRbac(envelope) {
      rbac = structuredClone(envelope);
    },
    async readAudit() {
      return structuredClone(audit);
    },
    async writeAudit(envelope) {
      audit = structuredClone(envelope);
    },
    async readAuditArchive() {
      return structuredClone(archive);
    },
    async writeAuditArchive(envelope) {
      archive = structuredClone(envelope);
    },
  };
}
