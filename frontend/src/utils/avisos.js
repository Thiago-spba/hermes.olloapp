// Sistema único de avisos do Hermes (estilo C: vidro escuro roxo/ciano).
// Substitui alert/confirm nativos do navegador. Quem desenha é o
// componente AvisosHermes, montado uma vez em main.jsx; aqui só fica a fila.
let ouvinte = null;
let proximoId = 1;
const fila = [];

function publicar() {
  if (ouvinte) ouvinte([...fila]);
}

export function assinarAvisos(fn) {
  ouvinte = fn;
  publicar();
  return () => { if (ouvinte === fn) ouvinte = null; };
}

function enfileirar(aviso) {
  return new Promise((resolve) => {
    fila.push({ id: proximoId++, ...aviso, resolve });
    publicar();
  });
}

export function responderAviso(id, valor) {
  const i = fila.findIndex((a) => a.id === id);
  if (i === -1) return;
  const [aviso] = fila.splice(i, 1);
  publicar();
  aviso.resolve(valor);
}

// Confirmação (substitui window.confirm). Resolve true/false.
export function confirmarHermes({ titulo, texto = "", confirmar = "Confirmar", cancelar = "Cancelar", perigo = false }) {
  return enfileirar({ tipo: "confirmar", titulo, texto, confirmar, cancelar, perigo });
}

// Aviso importante em card central (substitui window.alert de erro/limite).
export function avisarHermes({ titulo, texto = "", botao = "Entendi", perigo = false }) {
  return enfileirar({ tipo: "aviso", titulo, texto, confirmar: botao, perigo });
}

// Sucesso rápido em faixa inferior, some sozinho.
export function sucessoHermes(titulo, texto = "") {
  return enfileirar({ tipo: "sucesso", titulo, texto });
}
