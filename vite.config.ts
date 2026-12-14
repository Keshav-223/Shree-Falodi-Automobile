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
import {
  EMPTY_ENVELOPE,
  MAX_STORE_BODY_BYTES,
  normalizeStoredEnvelope,
  parseShowroomPayload,
  SHARED_STORE_PATH,
  type StoredShowroomEnvelope,
} from "./src/lib/showroom-envelope";

const STORE_FILE = path.resolve(process.cwd(), ".showroom-store.json");

function readEnvelope(): StoredShowroomEnvelope {
  try {
    if (!fs.existsSync(STORE_FILE)) return EMPTY_ENVELOPE;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    return normalizeStoredEnvelope(JSON.parse(raw));
  } catch {
    return EMPTY_ENVELOPE;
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
        if (totalBytes <= MAX_STORE_BODY_BYTES) chunks.push(chunk);
      });
      req.on("end", () => {
        if (totalBytes > MAX_STORE_BODY_BYTES) {
          sendJson(res, 413, { error: "Payload too large" });
          return;
        }
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
          const payload = parseShowroomPayload(parsed);
          if (!payload) {
            sendJson(res, 400, { error: "Invalid showroom store payload" });
            return;
          }
          const envelope: StoredShowroomEnvelope = {
            version: Date.now(),
            data: payload,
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
