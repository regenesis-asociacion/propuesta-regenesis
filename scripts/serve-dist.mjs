// Servidor estático para Lighthouse CI: sirve dist/ con gzip.
import { serveDist } from "./lib/server.mjs";

const port = Number(process.env.PORT ?? 4173);
await serveDist({ port });
console.log(`Servidor listo en http://127.0.0.1:${port}`);
