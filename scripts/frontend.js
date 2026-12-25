import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../frontend", import.meta.url));
const ethersModule = fileURLToPath(new URL("../node_modules/ethers/dist/ethers.min.js", import.meta.url));
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

const server = createServer(async (request, response) => {
  const { method } = request;
  if (method !== "GET" && method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  try {
    const { pathname } = new URL(request.url, "http://localhost");
    const publicPath = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
    const path = publicPath === "/vendor/ethers.min.js" ? ethersModule : resolve(root, "." + publicPath);
    const type = mime[extname(path)];
    if ((path !== ethersModule && !path.startsWith(root + sep)) || !type || !(await stat(path)).isFile()) {
      response.writeHead(404).end();
      return;
    }

    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    if (method === "HEAD") response.end();
    else createReadStream(path).on("error", () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
});

server.on("error", (error) => {
  console.error(error.code === "EADDRINUSE" ? "Cổng 8080 đang được sử dụng." : error.message);
  process.exitCode = 1;
});
const port = Number(process.env.VOTING_WEB_PORT ?? 8080);
server.listen(port, "127.0.0.1", () => console.log(`VienVote: http://127.0.0.1:${port}`));
