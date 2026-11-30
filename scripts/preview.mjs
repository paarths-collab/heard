import { createServer } from "node:http";
import { PreviewStore } from "./preview-store.mjs";

const store=new PreviewStore("out");
const port = Number(process.env.PORT || 5173);
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".wasm": "application/wasm",
  ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2",
};
if (!(await store.refresh())) {
  throw new Error("No complete production build. Run npm run build before starting the preview.");
}
const updates=setInterval(()=>{void store.refresh().catch(()=>{/* Keep serving the last complete generation. */});},1000);
const servers=[];
for(const signal of ["SIGINT","SIGTERM"]) process.once(signal,()=>{
  clearInterval(updates);
  for(const server of servers) server.close();
  void store.close().finally(()=>process.exit(0));
});
const serve = async (request, response) => {
  if (!["GET", "HEAD"].includes(request.method)) {
    response.writeHead(405).end();
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const {body,extension}=await store.read(pathname);
    response.writeHead(200, {
      "Content-Type": types[extension] || "application/octet-stream",
      "Permissions-Policy": "camera=(self), microphone=(self)",
      "Cache-Control": pathname.endsWith("sw.js") || extension === ".html" ? "no-cache" : "public, max-age=0",
    });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch {
    response.writeHead(404, {"Content-Type": "text/plain"}).end("Page not found");
  }
};
// Chrome may resolve localhost to IPv6. Serve both loopback addresses without
// exposing this local preview to the surrounding network.
for (const host of ["127.0.0.1", "::1"]) {
  const server=createServer(serve);
  servers.push(server);
  server.on("error", (error) => {
    if (host === "::1" && ["EAFNOSUPPORT", "EADDRNOTAVAIL"].includes(error.code)) return;
    console.error(`Preview could not listen on ${host}: ${error.code}`);
    process.exitCode = 1;
  }).listen(port, host, () => {
    console.log(`Next.js production export listening on ${host}:${port}`);
  });
}
