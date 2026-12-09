// Configuração do Rotino. Este é o único arquivo que você edita para conectar um backend.
// Sem backend preenchido, o login fica indisponível e o app não abre.
// Nada aqui é segredo: o Client ID do Google é público por design.
window.ROTINO_CONFIG = {
  provider: "api",

  // provider "api" (servidor em server/, hospedado na Upbase junto com o site)
  apiUrl: "/api",        // mesmo domínio do site
  googleClientId: ""     // ex.: "1234-abc.apps.googleusercontent.com" (opcional)
};
