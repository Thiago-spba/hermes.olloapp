// Garante o par VAPID no .env do servidor (gera na primeira vez, mantem
// depois). Nao imprime valores. Uso no deploy: node scripts/garantir-vapid.mjs
import path from "path";
import { fileURLToPath } from "url";
import { garantirVapid } from "../src/services/vapid.js";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const r = garantirVapid({ envPath: path.join(raiz, ".env") });
console.log(r.gerado ? "VAPID gerado e guardado no .env do servidor." : "VAPID ja configurado no servidor.");
