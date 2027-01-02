// Caixa de digitar expansível: cresce com o texto (digitado ou transcrito)
// até um teto ligado à altura da tela; depois disso rola por dentro,
// sem empurrar os botões nem cobrir a conversa inteira.

export const ALTURA_MINIMA_CAIXA = 120; // teto mínimo mesmo em tela baixa
export const ALTURA_MAXIMA_CAIXA = 320; // teto máximo mesmo em tela alta
export const FRACAO_TELA_CAIXA = 0.4; // no máximo 40% da altura da tela

export function alturaMaximaCaixa(alturaTela) {
  const tela = Number(alturaTela);
  if (!Number.isFinite(tela) || tela <= 0) return ALTURA_MINIMA_CAIXA;
  return Math.round(
    Math.min(ALTURA_MAXIMA_CAIXA, Math.max(ALTURA_MINIMA_CAIXA, tela * FRACAO_TELA_CAIXA))
  );
}

// Altura que a caixa deve ter para um conteúdo de `alturaConteudo` px.
export function alturaCaixa(alturaConteudo, alturaTela) {
  const conteudo = Number(alturaConteudo);
  if (!Number.isFinite(conteudo) || conteudo <= 0) return null;
  return Math.min(conteudo, alturaMaximaCaixa(alturaTela));
}

// Passou do teto? Então a rolagem é interna da caixa.
export function caixaPrecisaRolagem(alturaConteudo, alturaTela) {
  const conteudo = Number(alturaConteudo);
  if (!Number.isFinite(conteudo)) return false;
  return conteudo > alturaMaximaCaixa(alturaTela);
}
