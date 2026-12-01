# Pick Champion como moldura de avatar

## Objetivo

No Tirar Time, o cosmético `pick-champion` deve aparecer como uma moldura Prisma ao redor do avatar do jogador. A arte não deve preencher o fundo do card do jogador.

## Escopo

- Preservar o item e os equipamentos existentes no slot `pick`, sem migração de banco.
- Converter apenas `pick-champion` para apresentação de moldura no Tirar Time.
- Usar o asset transparente `/shop-t3/assets/frames/avatar-prisma.svg`.
- Manter os demais cards de pick, incluindo `pick-phantom`, com o comportamento atual.
- Não alterar outros usos de `FramedAvatar`, o catálogo da loja ou a persistência de equipamentos.

## Design

Uma função pura normalizará os equipamentos para apresentação no Tirar Time. Quando encontrar `eq.pick.id === 'pick-champion'`, ela:

1. remove o `pick` da visão normalizada, impedindo que a arte seja usada como fundo do card;
2. fornece uma entrada `frame` apontando para a moldura Prisma;
3. preserva uma moldura explicitamente equipada, caso exista, para não sobrescrever a escolha do slot `frame`.

`PlayerChip` e o card de jogador disponível no lobby usarão a visão normalizada. Os efeitos transitórios de chegada do pick também não aplicarão a arte de card para `pick-champion`.

## Compatibilidade

O backend e o formato de `ShopT3Equipped` permanecem inalterados. Usuários que já equiparam `pick-champion` recebem o novo visual imediatamente. Outros cosméticos continuam usando os mesmos slots e assets.

## Testes

Um teste unitário da normalização deve comprovar que:

- `pick-champion` vira moldura Prisma e deixa de expor arte de card;
- uma moldura explicitamente equipada tem precedência;
- outros cards de pick permanecem inalterados;
- entrada vazia permanece vazia.

Depois da implementação, executar o teste direcionado e a verificação de build/typecheck do frontend.
