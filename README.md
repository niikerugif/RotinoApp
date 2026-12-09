<p align="center">
  <img src="docs/logo.gif" alt="Rotino" width="420">
</p>

<p align="center">
  <b>Sua rotina em um só lugar.</b><br>
  Dinheiro e saúde na mesma tela. Seu app de cuidados do dia a dia.
</p>

<p align="center">
  <!-- TROQUE o endereço abaixo pelo link do seu projeto no Behance -->
  <a href="https://www.behance.net/COLE-O-LINK-AQUI"><b>Identidade de marca no Behance</b></a>
</p>

<p align="center">
  <img src="docs/inicio-dark.png" alt="Tela inicial do Rotino" width="900">
</p>

## Por que existe

O Rotino mostra numa tela só quanto entrou e saiu no mês, quanto falta para a próxima compra, quanta água você já bebeu e se treinou hoje. Planilha cansa e app de banco não fala de saúde, então o Rotino junta os dois. Ele não pede acesso à conta bancária: você lança o que quer acompanhar.

Tudo se ajusta ao seu jeito: os blocos de cada tela, a ordem deles, os contadores, listas, categorias e metas.

## O que dá para fazer

**Dinheiro.** Lançar gastos e a fatura do mês, separar por categoria (com regras que categorizam sozinhas), acompanhar contas fixas e vencimentos, definir orçamento por categoria, montar reserva de emergência e ver quando uma meta de compra cabe no bolso.

**Comparar produtos.** De 2 a 8 opções lado a lado: preço à vista, parcelado, juros, nota, e critérios que você mesmo cria (garantia, frete, prazo). A tabela destaca a mais barata e o melhor custo-benefício.

**Saúde.** Água, refeições, treinos, peso e hábitos, com metas diárias e resumo da semana. Dá para importar o `export.xml` do Apple Saúde (peso, passos, sono e treinos).

**No dia a dia.** Tema claro e escuro, backup em arquivo, login com Google ou e-mail, instalação no celular e no computador como app (PWA), e animações que respeitam a opção de reduzir movimento do sistema.

## Telas

<table>
  <tr>
    <td><img src="docs/gastos-dark.png" alt="Gastos e fatura"></td>
    <td><img src="docs/dinheiro-dark.png" alt="Dinheiro"></td>
  </tr>
  <tr>
    <td><img src="docs/metas-dark.png" alt="Metas de compra"></td>
    <td><img src="docs/saude-dark.png" alt="Saúde"></td>
  </tr>
</table>

<img src="docs/comparacao-dark.png" alt="Comparação de produtos lado a lado" width="900">

<table>
  <tr>
    <td width="62%"><img src="docs/inicio-light.png" alt="Tema claro"></td>
    <td><img src="docs/mobile-inicio.png" alt="No celular"></td>
    <td><img src="docs/mobile-saude.png" alt="Saúde no celular"></td>
  </tr>
</table>

## Identidade de marca

Logo, cores, tipografia e aplicações estão no Behance:

> **[COLE AQUI O LINK DO BEHANCE](https://www.behance.net/COLE-O-LINK-AQUI)**

Resumo: Poppins nos textos, tema escuro como principal, e um círculo aberto com um ponto verde como símbolo. As cores e a escala de texto estão em [`assets/tokens.css`](assets/tokens.css).

## Rodando

É um site estático, sem build e sem framework. Para ver rodando agora:

```
python3 -m http.server 3000
```

Abra `http://localhost:3000`. Sem backend configurado, o app abre em modo demonstração e guarda os dados só no navegador.

Para ter contas e sincronizar entre aparelhos, escolha um backend em [`assets/config.js`](assets/config.js):

- **Supabase**: login com e-mail e Google, banco Postgres, sem servidor para manter.
- **Servidor próprio** (pasta [`server/`](server)): Node sem dependências, login com e-mail e Google, e o banco que você quiser (arquivo, SQLite ou o seu, por um adaptador pequeno).

E hospede onde preferir: Vercel, Netlify, Cloudflare Pages, GitHub Pages, Docker ou uma VPS. O passo a passo de cada caso está no [GUIA-DEPLOY.md](GUIA-DEPLOY.md).

## Estrutura

```
index.html            página inicial
entrar/               login e cadastro
app/                  o app
assets/               estilos, scripts, ícones e logos
  config.js           único arquivo que você edita
  backend.js          camada que fala com Supabase ou com a API própria
server/               servidor opcional (Node, sem dependências)
supabase/schema.sql   tabela e regras de segurança do Supabase
manifest.webmanifest  instalação como app
sw.js                 funcionamento offline da casca do app
docs/                 imagens deste README
```

## Limites

- Sem notificações push. Isso exige um servidor enviando mensagens e fica para uma próxima etapa.
- Sem integração direta com relógios e pulseiras; a entrada de dados de saúde é manual ou pelo `export.xml` do Apple Saúde.
- Editar a mesma conta em dois aparelhos ao mesmo tempo grava a última alteração.

## Autor

[github.com/niikerugif](https://github.com/niikerugif)

## Licença

Todos os direitos reservados. Veja [LICENSE](LICENSE).
