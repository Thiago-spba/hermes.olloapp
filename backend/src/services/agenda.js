// Regras puras da agenda (testáveis sem banco): quando um compromisso
// está vencido para pop-up e o que cada botão faz.
export const REPETICOES = ["none", "daily", "weekly"];

export const validarCompromisso = (entrada = {}) => {
  const title = typeof entrada.title === "string" ? entrada.title.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  const startsAt = typeof entrada.starts_at === "string" ? entrada.starts_at : "";
  const repeat = REPETICOES.includes(entrada.repeat) ? entrada.repeat : "none";
  const quando = new Date(startsAt);
  if (!title) return { erro: "Escreva o compromisso." };
  if (!startsAt || Number.isNaN(quando.getTime())) return { erro: "Escolha dia e hora válidos." };
  return { title, starts_at: quando.toISOString(), repeat };
};

export const dataSaoPaulo = (agora = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);

export const compromissoVencido = (c, agora = new Date()) => {
  if (!c || c.status === "done") return false;
  if (new Date(c.starts_at).getTime() > agora.getTime()) return false;
  if (c.snooze_until && new Date(c.snooze_until).getTime() > agora.getTime()) return false;
  if (c.ignored_on === dataSaoPaulo(agora)) return false;
  return true;
};

const avancar = (iso, repeat, agora) => {
  const passo = repeat === "daily" ? 86400000 : 7 * 86400000;
  let t = new Date(iso).getTime();
  do { t += passo; } while (t <= agora.getTime());
  return new Date(t).toISOString();
};

// Devolve os campos novos conforme o botão tocado no pop-up.
export const aplicarAcaoAgenda = (c, acao, agora = new Date()) => {
  if (acao === "feito") {
    if (c.repeat === "daily" || c.repeat === "weekly") {
      return { starts_at: avancar(c.starts_at, c.repeat, agora), status: "pending", snooze_until: null, ignored_on: null, last_done_at: agora.toISOString() };
    }
    return { status: "done", snooze_until: null, last_done_at: agora.toISOString() };
  }
  if (acao === "adiar") return { snooze_until: new Date(agora.getTime() + 3600000).toISOString() };
  if (acao === "ignorar") return { ignored_on: dataSaoPaulo(agora), snooze_until: null };
  return null;
};


// Identidade de uma ocorrencia para nao repetir o push: adiar muda o
// vencimento, ignorar libera novo aviso no dia seguinte, editar limpa o log.
export const chaveOcorrenciaAgenda = (c) =>
  [c.starts_at, c.snooze_until || '', c.ignored_on || ''].join('|');
