// Gera o par VAPID UMA vez, no computador do dono. Escreve em arquivo local
// (permissao 600), nunca imprime os valores. Depois: colar cada valor no
// GitHub Secrets (Settings > Secrets and variables > Actions) e apagar o
// arquivo, guardando copia no gerenciador de senhas.
import webpush from 'web-push';
import { writeFileSync, existsSync } from 'fs';
const destino = process.argv[2] || 'vapid-hermes.txt';
if (existsSync(destino)) { console.error('Arquivo ja existe; nao vou sobrescrever.'); process.exit(2); }
const { publicKey, privateKey } = webpush.generateVAPIDKeys();
writeFileSync(destino,
  `HERMES_VAPID_PUBLIC_KEY=${publicKey}\nHERMES_VAPID_PRIVATE_KEY=${privateKey}\nHERMES_VAPID_SUBJECT=mailto:contato@olloapp.com.br\n`,
  { mode: 0o600 });
console.log(`Par VAPID gerado em ${destino} (valores nao exibidos). Cole no GitHub Secrets e apague o arquivo.`);
