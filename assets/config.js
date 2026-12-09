// Configuração do Rotino. Este é o único arquivo que você edita para conectar um backend.
// Sem backend preenchido, o login fica indisponível e o app não abre.
// Nada aqui é segredo: a chave "anon" do Supabase e o Client ID do Google são públicos por design.
window.ROTINO_CONFIG = {
  // "supabase" (padrão) ou "api" (servidor próprio, ver server/README.md)
  provider: "supabase",

  // provider "supabase"
  supabaseUrl: "https://eqsgiccahzulqnsahfvq.supabase.co",
  supabaseAnonKey: "sb_publishable_7YQpG8C4gtqILzDSdW3nFQ_VaY-gOwN",   // chave pública (publishable)

  // provider "api"
  apiUrl: "",            // ex.: "/api" (mesmo domínio) ou "https://api.seudominio.com"
  googleClientId: ""     // ex.: "1234-abc.apps.googleusercontent.com" (opcional)
};
