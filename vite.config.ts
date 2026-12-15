// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Connect, Plugin } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { handleServerApiRequest } from "./src/lib/server-api";
import { createDiskStorageAdapter } from "./src/lib/server-storage";

const MAX_DEV_BODY_BYTES = 2 * 1024 * 1024;
const diskAdapter = createDiskStorageAdapter();

function toWebHeaders(rawHeaders: IncomingMessage["headers"]): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

function readNodeRequestBody(req: IncomingMessage): Promise<Buffer | undefined> {
  const method = (req.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") return Promise.resolve(undefined);
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    req.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes <= MAX_DEV_BODY_BYTES) chunks.push(chunk);
    });
    req.on("end", () => {
      if (totalBytes > MAX_DEV_BODY_BYTES) {
        reject(new Error("Payload too large"));
        return;
      }
      resolve(Buffer.concat(chunks));
    });
    req.on("error", reject);
  });
}

function attachShowroomApiMiddleware(middlewares: Connect.Server) {
  middlewares.use((req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const reqUrl = req.url ?? "/";
    const pathname = reqUrl.split("?")[0] ?? "/";
    if (!pathname.startsWith("/api/")) return next();

    void (async () => {
      try {
        const host = req.headers.host ?? "localhost:8080";
        const bodyBuf = await readNodeRequestBody(req);
        const init: RequestInit = {
          method: req.method ?? "GET",
          headers: toWebHeaders(req.headers),
          ...(bodyBuf !== undefined ? { body: new Uint8Array(bodyBuf) } : {}),
        };
        const webReq = new Request(`http://${host}${reqUrl}`, init);
        const webRes = await handleServerApiRequest(webReq, diskAdapter);

        res.statusCode = webRes.status;
        webRes.headers.forEach((value, key) => {
          if (key.toLowerCase() !== "set-cookie") {
            res.setHeader(key, value);
          }
        });
        const setCookies =
          typeof webRes.headers.getSetCookie === "function" ? webRes.headers.getSetCookie() : [];
        if (setCookies.length) {
          res.setHeader("Set-Cookie", setCookies);
        }
        const text = await webRes.text();
        res.end(text);
      } catch (err) {
        res.statusCode = err instanceof Error && err.message === "Payload too large" ? 413 : 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "Server API request failed." }));
      }
    })();
  });
}

function showroomSyncPlugin(): Plugin {
  return {
    name: "showroom:rbac-api",
    configureServer(server) {
      attachShowroomApiMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachShowroomApiMiddleware(server.middlewares);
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
