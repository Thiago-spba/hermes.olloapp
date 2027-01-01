// Textos fixos do aviso de privacidade. Nao sao editaveis pela familia e
// o card so aparece no momento da troca de IA (nada fica salvo no aparelho).
export const PRIVACIDADE_IA = {
  "thiago-jr": {
    nivel: "Boa opção gratuita",
    cor: "#00e5aa",
    provedor: "Groq",
    texto: "Recebe esta conversa, sua memória, seu perfil e documentos da Base quando ela estiver ligada.",
    imagem: "Não lê imagem: o modelo atual da Groq é só texto. Foto de circuito, eletrodo ou fusível não é enviada para ele; o Hermes avisa e oferece Quebra-Galho/Analiza grátis ou Doutor pago, sem trocar sozinho.",
    cuidado: "Evite senhas e documentos muito sensíveis.",
  },
  "thiago-senior": {
    nivel: "Boa opção gratuita",
    cor: "#00e5aa",
    provedor: "Groq",
    texto: "Recebe esta conversa, sua memória, seu perfil e documentos da Base quando ela estiver ligada.",
    imagem: "Não lê imagem: o modelo atual da Groq é só texto. Foto de circuito, eletrodo ou fusível não é enviada para ele; o Hermes avisa e oferece Quebra-Galho/Analiza grátis ou Doutor pago, sem trocar sozinho.",
    cuidado: "Evite senhas e documentos muito sensíveis.",
  },
  "thiago-analiza": {
    nivel: "Use com cautela",
    cor: "#ffb020",
    provedor: "Cohere",
    texto: "Recebe esta conversa, sua memória, seu perfil e documentos da Base quando ela estiver ligada.",
    imagem: "Lê imagem grátis até o limite da Cohere, usando o Command A Vision. Serve para foto de circuito, eletrodo ou fusível, mas evite foto com documento ou dado pessoal.",
    cuidado: "Para dado pessoal importante, prefira o Doutor.",
  },
  "thiago-doutor": {
    nivel: "Mais indicado para dados importantes",
    cor: "#00e5ff",
    provedor: "Anthropic paga",
    texto: "Recebe esta conversa, sua memória, seu perfil, imagens e documentos da Base quando ela estiver ligada. A Anthropic informa que não treina modelos com o conteúdo da API.",
    imagem: "Lê imagem usando crédito Anthropic. É a opção paga mais indicada para foto importante de circuito, eletrodo ou fusível.",
    cuidado: "Mesmo assim, nunca envie senha.",
  },
  "thiago-especialista": {
    nivel: "Mais indicado para dados importantes",
    cor: "#00e5ff",
    provedor: "Anthropic paga",
    texto: "Recebe esta conversa, sua memória, seu perfil, imagens e documentos da Base quando ela estiver ligada. A Anthropic informa que não treina modelos com o conteúdo da API.",
    imagem: "Lê imagem usando crédito Anthropic, com custo maior que o Doutor.",
    cuidado: "Mesmo assim, nunca envie senha.",
  },
  "thiago-supremo": {
    nivel: "Mais indicado para dados importantes",
    cor: "#00e5ff",
    provedor: "Anthropic paga",
    texto: "Recebe esta conversa, sua memória, seu perfil, imagens e documentos da Base quando ela estiver ligada. A Anthropic informa que não treina modelos com o conteúdo da API.",
    imagem: "Lê imagem usando crédito Anthropic, com o maior custo das IAs do Hermes.",
    cuidado: "Mesmo assim, nunca envie senha.",
  },
  "thiago-quebra-galho": {
    nivel: "Não use para dados pessoais importantes",
    cor: "#ff6677",
    provedor: "Serviços gratuitos em rodízio",
    texto: "Pode passar por Cloudflare, Google ou OpenRouter gratuitos. O que você digitar e o histórico desta conversa podem ser registrados por esses serviços. Base, projeto, grade, memória salva e Humanizar ficam desligados aqui.",
    imagem: "Tenta ler imagem grátis só nas reservas com visão: Cloudflare Vision, Google Flash-Lite ou OpenRouter gratuito. Se nenhuma estiver configurada ou todas falharem, oferece Doutor pago sem trocar sozinho. Não envie foto com documento ou dado pessoal.",
    cuidado: "Não envie CPF, senha, endereço, documento ou dado de saúde.",
  },
};

export const avisoPrivacidadeIA = (modelKey) => PRIVACIDADE_IA[modelKey] || null;
