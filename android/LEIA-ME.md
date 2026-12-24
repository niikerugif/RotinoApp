# Rotino para Android

O app Android abre o mesmo Rotino do site em tela cheia. Mudou o site, mudou o app: só é preciso gerar outro arquivo quando mudar algo daqui (nome, ícone, cores, endereço do site ou versão).

- `twa-manifest.json`: configuração usada pela ferramenta do Google ([Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap)).
- `../.well-known/assetlinks.json`: diz ao Android que este app é dono do site. Sem ele, o app abre com a barra do navegador.

## Cuidados

- **Tipos de arquivo do "Compartilhar":** em `shareTarget`, use só tipos no formato `texto/csv`. Extensões como `.csv`, que o site aceita, fazem o Android recusar a instalação.
- **Chave:** o app de teste é assinado com a chave de teste deste computador (`.android/debug.keystore`, na pasta do usuário). A Play Store precisa de uma chave definitiva, guardada fora do GitHub, e a impressão dela (SHA-256) entra em `assetlinks.json`.
- **Nome do pacote (`page.upbase.rotino`) e endereço do site:** o nome não muda mais depois de publicar. Se o Rotino for ter domínio próprio, troque os dois antes.
- **Nova versão:** aumente `appVersionCode` (1, 2, 3...) e `appVersion`.
