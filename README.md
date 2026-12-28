<div align="center">

<img src="docs/banner.svg" alt="Hermes AI" width="100%"/>

**Um chat de IA próprio, com várias inteligências artificiais em um só lugar — com memória, voz, PDF e controle de gastos.**

![React](https://img.shields.io/badge/React-19-00e5ff?style=for-the-badge&logo=react&logoColor=white&labelColor=0b1740)
![Vite](https://img.shields.io/badge/Vite-8-7c4dff?style=for-the-badge&logo=vite&logoColor=white&labelColor=0b1740)
![Node.js](https://img.shields.io/badge/Node.js-Express-00e5ff?style=for-the-badge&logo=nodedotjs&logoColor=white&labelColor=0b1740)
![Firebase](https://img.shields.io/badge/Firebase-Hosting-7c4dff?style=for-the-badge&logo=firebase&logoColor=white&labelColor=0b1740)

</div>

---

## ✨ O que o Hermes faz

| | Recurso | Em uma frase |
|---|---|---|
| 💬 | **Chat com várias IAs** | Cada IA tem uma "personalidade" e uma função (rápida, analítica, avançada...). |
| 🛠️ | **Quebra-Galho** | IA gratuita para conversa comum: poupa o crédito das IAs pagas. |
| 🧠 | **Memória** | Lembra do que você contou, para não precisar repetir. |
| 🎤 | **Voz** | Você fala e o Hermes transcreve (Whisper). |
| 📄 | **PDF** | Anexe um PDF e pergunte sobre ele; também há base de conhecimento para arquivos grandes. |
| 🏷️ | **"via modelo"** | Em cada resposta do Quebra-Galho aparece qual IA respondeu de fato. |
| 🔁 | **Plano B automático** | Se uma IA demorar ou falhar, o Hermes pergunta qual outra usar. |

---

## 🗺️ Como funciona

<div align="center">
<img src="docs/fluxo.svg" alt="Fluxo do Hermes" width="100%"/>
</div>

1. Você escreve (ou fala) no site.
2. O Hermes junta sua pergunta com o que precisa (memória, PDF, estilo).
3. A pergunta vai para a IA mais adequada.
4. A resposta volta aos poucos, como digitação em tempo real.

---

## 🤖 As IAs

| IA | Para que serve | Custo |
|---|---|---|
| 🛠️ **Quebra-Galho** | Conversa do dia a dia, sem dados pessoais | Gratuita |
| ⚙️ **Jr** | Tarefas rápidas e memória | Gratuita |
| 🔎 **Analiza** | Análise e leitura de textos | Gratuita |
| 🧠 **Sênior** | Raciocínio mais forte | Gratuita |
| 🎓 **Doutor** | Respostas mais cuidadosas | Paga |
| 🔬 **Especialista** | Trabalhos complexos | Paga |
| 👑 **Supremo** | O mais avançado, com acesso protegido | Paga |

> 💡 A ideia é simples: **usar a IA gratuita sempre que der** e guardar as pagas para quando valer a pena.

---

## 🔒 Privacidade e segurança

- 🔑 Chaves de acesso ficam **somente no servidor**, em arquivo `.env` que **nunca vai para o GitHub**.
- 🛡️ O **Quebra-Galho recebe apenas a conversa** — sem nome, sem memória e sem dados pessoais.
- 🔐 Login protegido e acesso especial (PIN) para as IAs avançadas.
- 💸 Limites de gasto configurados nos provedores de IA.
- 🧹 Este repositório **não contém** senhas, chaves, endereços de servidor nem dados de usuários.

---

## 🧰 Tecnologias

| Parte | Ferramentas |
|---|---|
| **Site** | React 19, Vite, publicado no Firebase Hosting |
| **Servidor** | Node.js, Express, gerenciado com PM2 |
| **IAs** | Groq, Google AI Studio, OpenRouter, Cohere, Anthropic |
| **Voz** | Whisper |
| **PDF** | unpdf (com plano B) |

---

## 📁 Organização das pastas

```text
hermes.olloapp/
├── frontend/   → o site (React + Vite)
│   └── src/components/   → chat, mensagens, gravador de voz, painéis
├── backend/    → o servidor (Node + Express)
│   └── src/
│       ├── routes/     → chat, login, acesso protegido
│       └── services/   → IAs, voz (Whisper), PDF, banco de dados
├── docs/       → imagens animadas deste README
└── docker-compose.yml
```

---

## 🚀 Rodando no seu computador

```bash
# 1) Site
cd frontend
npm install
npm run dev

# 2) Servidor (em outro terminal)
cd backend
npm install
# crie o arquivo .env com as chaves das IAs que você for usar
npm start
```

> ⚠️ Nunca publique o arquivo `.env`. Ele já está no `.gitignore`.

---

## 🚀 Publicando atualizações

Use sempre o script seguro (faz backup, testa e só então reinicia). Passo a passo em [`docs/PUBLICAR.md`](docs/PUBLICAR.md).

---

## 🩺 Manutenção

Uma vez por mês é feita uma **curadoria**: testar todas as IAs, voz, PDF e memória, conferir limites de gasto e espaço do servidor. Planos gratuitos mudam sem aviso, então vale conferir sempre.

---

<div align="center">

Feito com ☕ e curiosidade por **Thiago** · parte do ecossistema [OLLO APP](https://olloapp.com.br)

</div>
