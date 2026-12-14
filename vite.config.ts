// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Connect, Plugin } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const SHARED_STORE_PATH = "/api/showroom-store";
const STORE_FILE = path.resolve(process.cwd(), ".showroom-store.json");
const MAX_BODY_BYTES = 5 * 1024 * 1024;

interface StoredFileEnvelope {
  version: number;
  data: {
    items: unknown[];
    movements: unknown[];
    saleDetails: Record<string, unknown>;
    bookings: unknown[];
  } | null;
}

function readEnvelope(): StoredFileEnvelope {
  try {
    if (!fs.existsSync(STORE_FILE)) return { version: 0, data: null };
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoredFileEnvelope>;
    if (
      !parsed?.data ||
      !Array.isArray(parsed.data.items) ||
      !Array.isArray(parsed.data.movements)
    ) {
      return { version: 0, data: null };
    }
    return {
      version: typeof parsed.version === "number" ? parsed.version : Date.now(),
      data: {
        items: parsed.data.items,
        movements: parsed.data.movements,
        saleDetails:
          parsed.data.saleDetails && typeof parsed.data.saleDetails === "object"
            ? parsed.data.saleDetails
            : {},
        bookings: Array.isArray(parsed.data.bookings) ? parsed.data.bookings : [],
      },
    };
  } catch {
    return { version: 0, data: null };
  }
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function attachSharedStoreMiddleware(middlewares: Connect.Server) {
  middlewares.use((req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const pathname = req.url?.split("?")[0];
    if (pathname !== SHARED_STORE_PATH) return next();

    if (req.method === "GET") {
      sendJson(res, 200, readEnvelope());
      return;
    }

    if (req.method === "POST") {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      req.on("data", (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes <= MAX_BODY_BYTES) chunks.push(chunk);
      });
      req.on("end", () => {
        if (totalBytes > MAX_BODY_BYTES) {
          sendJson(res, 413, { error: "Payload too large" });
          return;
        }
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
            items?: unknown;
            movements?: unknown;
            saleDetails?: unknown;
            bookings?: unknown;
          };
          if (!Array.isArray(parsed.items) || !Array.isArray(parsed.movements)) {
            sendJson(res, 400, { error: "Invalid showroom store payload" });
            return;
          }
          const envelope: StoredFileEnvelope = {
            version: Date.now(),
            data: {
              items: parsed.items,
              movements: parsed.movements,
              saleDetails:
                parsed.saleDetails &&
                typeof parsed.saleDetails === "object" &&
                !Array.isArray(parsed.saleDetails)
                  ? (parsed.saleDetails as Record<string, unknown>)
                  : {},
              bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
            },
          };
          fs.writeFileSync(STORE_FILE, JSON.stringify(envelope), "utf8");
          sendJson(res, 200, envelope);
        } catch {
          sendJson(res, 400, { error: "Invalid JSON payload" });
        }
      });
      return;
    }

    sendJson(res, 405, { error: "Method not allowed" });
  });
}

function showroomSyncPlugin(): Plugin {
  return {
    name: "showroom:multi-device-sync",
    configureServer(server) {
      attachSharedStoreMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachSharedStoreMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [showroomSyncPlugin()],
  vite: {
    server: {
      host: true,
      port: 8080,
      allowedHosts: true,
    },
    preview: {
      host: true,
      port: 8080,
      allowedHosts: true,
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
