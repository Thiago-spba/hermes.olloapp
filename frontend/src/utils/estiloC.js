// Estilo C aprovado (vidro escuro roxo/ciano; claro = lavanda) reutilizado
// por Supremo, PIN, Agenda e Minha grade, no mesmo desenho dos avisos.
export const CSS_ESTILO_C = `
.hermes-c-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(3,4,18,.66);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px)}
.hermes-c-card{width:min(560px,100%);max-height:calc(100dvh - 24px);overflow:auto;border-radius:22px;padding:20px;color:#eef1ff;background:linear-gradient(155deg,rgba(43,35,102,.96),rgba(8,12,38,.98));border:1px solid #7c6cff;box-shadow:0 0 0 1px rgba(0,229,255,.13),0 24px 70px rgba(0,0,0,.8),0 0 38px rgba(109,92,255,.33);font-family:inherit;box-sizing:border-box}
.hermes-c-kicker{font-size:10px;letter-spacing:2px;text-transform:uppercase;font-weight:900;color:#9be7ff}
.hermes-c-title{font-size:20px;font-weight:900;line-height:1.18;margin-top:3px}
.hermes-c-sub{color:#c7cdf5;font-size:13px;line-height:1.55}
.hermes-c-input{width:100%;box-sizing:border-box;border-radius:12px;border:1px solid #5962b8;background:rgba(255,255,255,.05);color:#eef1ff;padding:12px;font:inherit;font-size:14px;outline:none}
.hermes-c-input:focus{border-color:#67e8f9;box-shadow:0 0 0 3px rgba(103,232,249,.25)}
.hermes-c-btn{min-height:48px;padding:12px 16px;border-radius:12px;font:inherit;font-weight:850;font-size:14px;cursor:pointer;border:1px solid #5962b8;background:rgba(255,255,255,.04);color:#c7cdf5}
.hermes-c-btn:disabled{opacity:.45;cursor:default}
.hermes-c-primary{border:0;color:#04101d;background:linear-gradient(135deg,#67e8f9,#a78bfa);box-shadow:0 0 24px rgba(103,232,249,.33)}
.hermes-c-danger{border:0;color:#fff;background:linear-gradient(135deg,#ff3d81,#7c3aed)}
html.light .hermes-c-overlay{background:rgba(38,32,86,.38)}
html.light .hermes-c-card{color:#191238;background:linear-gradient(155deg,rgba(255,255,255,.96),rgba(231,228,255,.98));border-color:#a78bfa;box-shadow:0 24px 70px rgba(64,48,160,.35)}
html.light .hermes-c-kicker{color:#6d28d9}
html.light .hermes-c-sub{color:#443a75}
html.light .hermes-c-input{background:rgba(255,255,255,.8);color:#191238;border-color:#b7aef0}
html.light .hermes-c-btn{border-color:#b7aef0;background:rgba(255,255,255,.65);color:#443a75}
`;
