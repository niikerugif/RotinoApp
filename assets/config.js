// Configuração do Rotino. Este é o único arquivo que você edita para conectar um backend.
// Deixe tudo vazio para rodar em modo demonstração (dados só no navegador).
// Nada aqui é segredo: a chave "anon" do Supabase e o Client ID do Google são públicos por design.
window.ROTINO_CONFIG = {
  // "supabase" (padrão) ou "api" (servidor próprio, ver server/README.md)
  provider: "supabase",

  // provider "supabase"
  supabaseUrl: "",       // ex.: "https://abcdefgh.supabase.co"
  supabaseAnonKey: "",   // ex.: "eyJhbGciOi..."

  // provider "api"
  apiUrl: "",            // ex.: "/api" (mesmo domínio) ou "https://api.seudominio.com"
  googleClientId: ""     // ex.: "1234-abc.apps.googleusercontent.com" (opcional)
};
