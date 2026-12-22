<p align="center">
  <img src="docs/logo.gif" alt="Rotino" width="420">
</p>

<p align="center">
  <b>Sua rotina em um só lugar.</b><br>
  Dinheiro e saúde na mesma tela.
</p>

<p align="center">
  <a href="https://rotino.upbase.page"><b>Abrir o app</b></a>
  &nbsp;·&nbsp;
  <a href="https://www.behance.net/gallery/259706825/Rotino-App-UIUX"><b>Ver o projeto no Behance</b></a>
</p>

<p align="center">
  <img src="docs/inicio-dark.png" alt="Tela inicial do Rotino" width="900">
</p>

## Sobre o projeto

O Rotino é um app que fiz para acompanhar a rotina de um jeito simples: quanto gastei no mês, quanto falta para a próxima compra, se bebi água e se treinei hoje. Tudo aparece na mesma tela, porque planilha cansa e app de banco não fala de saúde.

Ele não pede acesso à conta bancária. Você lança o que quer acompanhar, e cada tela se ajusta ao seu jeito: blocos, ordem, contadores, categorias e metas.

Cuidei do projeto inteiro, do design (marca, interface e telas) ao código e à publicação.

## O que ele faz

**Dinheiro.** Gastos e fatura do mês, categorias (com regras que classificam sozinhas), contas fixas e vencimentos, orçamento por categoria, reserva de emergência e metas de compra que mostram quando cabem no bolso.

**Comparador de produtos.** De 2 a 8 opções lado a lado: preço à vista, parcelado, juros, nota e critérios que você mesmo cria, como garantia, frete e prazo. A tabela marca a mais barata e a de melhor custo-benefício.

**Saúde.** Água, refeições, treinos, peso e hábitos, com metas diárias e resumo da semana. Também importa o `export.xml` do Apple Saúde (peso, passos, sono e treinos).

**No dia a dia.** Tema claro e escuro, backup em arquivo, login com e-mail, instalação no celular e no computador como app (PWA) e animações que respeitam a opção de reduzir movimento do sistema.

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

## Design

A identidade e as telas estão no [Behance](https://www.behance.net/gallery/259706825/Rotino-App-UIUX). O símbolo é um círculo aberto com um ponto verde, o texto é em Poppins e o tema escuro é o principal. Cores e escala de texto estão em [`assets/tokens.css`](assets/tokens.css).

## Como foi feito

- **Front-end:** HTML, CSS e JavaScript puros, sem framework e sem etapa de build.
- **Servidor:** Node, com cadastro, login e o salvamento dos dados de cada pessoa.
- **Banco:** Postgres.
- **Hospedagem:** Upbase, em um container só que entrega o site e a API.

Rodar localmente: `cp .env.example .env`, defina o `AUTH_SECRET` e rode `node --env-file=.env server/server.mjs`. Os detalhes de publicação estão no [GUIA-DEPLOY.md](GUIA-DEPLOY.md).

## O que ainda não tem

- Integração direta com relógios e pulseiras. Os dados de saúde entram à mão ou pelo `export.xml` do Apple Saúde.
- Recuperação de senha por e-mail: o servidor ainda não envia e-mails.
- Se o mesmo campo do mesmo item for mudado em dois aparelhos ao mesmo tempo, fica o valor do último que salvou. O resto das mudanças dos dois é juntado.

## Autor

[github.com/niikerugif](https://github.com/niikerugif)

## Licença

Todos os direitos reservados. Veja [LICENSE](LICENSE).
