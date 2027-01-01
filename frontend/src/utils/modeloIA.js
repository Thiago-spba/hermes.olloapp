// Regra de custo ao abrir o Hermes: padrao gratuito (Jr), valor salvo
// invalido cai no Jr e IA paga nunca fica selecionada ao reabrir.
export const MODELO_PADRAO = "thiago-jr";

export const MODELOS_GRATUITOS = [
  "thiago-analiza",
  "thiago-jr",
  "thiago-senior",
  "thiago-quebra-galho",
];

export const MODELOS_PAGOS = [
  "thiago-doutor",
  "thiago-especialista",
  "thiago-supremo",
];

export const modeloInicial = (salvo) =>
  MODELOS_GRATUITOS.includes(salvo) ? salvo : MODELO_PADRAO;

export const modeloValido = (key) =>
  MODELOS_GRATUITOS.includes(key) || MODELOS_PAGOS.includes(key)
    ? key
    : MODELO_PADRAO;

// So gratuita pode ser lembrada no aparelho. Paga vale so nesta sessao.
export const devePersistirModelo = (key) => MODELOS_GRATUITOS.includes(key);
