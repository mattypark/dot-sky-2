// Preview the site locally: node scripts/serve.mjs [port]
import { serve } from "./lib/serve.mjs";

const port = Number(process.argv[2] ?? 4792);
const server = await serve(new URL("..", import.meta.url).pathname, port);
console.log(`Serving ${server.url}  (Ctrl+C to stop)`);
