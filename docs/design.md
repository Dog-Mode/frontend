# Design — Cadastro e saneamento de materiais

Este documento fixa a direção visual, os tokens, a escala tipográfica, as animações e os componentes
do frontend. Toda tela parte daqui. O código dos tokens vive em `src/app/tokens.css`; se os dois
divergirem, o código vale e este documento é corrigido no mesmo PR.

## 1. Direção: azul de traçagem

Na usinagem, antes de cortar, a peça é pintada com tinta de traçagem (o azul Dykem). O traçador risca
a tinta com uma ponta de metal duro e cada linha riscada expõe o aço claro: é ali que a medida vale.
Pintar, riscar, conferir com o paquímetro. É exatamente o que a cadastrista faz com um pedido: parte
de um texto livre, e cada atributo confirmado vira uma linha que não se discute mais.

A interface usa essa ideia em três camadas:

- **A superfície é aço azulado** (escuro) ou **papel de folha técnica** (claro). Nada de creme, nada de
  preto genérico: o escuro é um grafite com o mesmo matiz do azul de destaque, para que a cor de
  destaque pareça tinta sobre metal, não neon sobre o vazio.
- **O azul de traçagem é a única cor de destaque.** Marca o que está riscado (confirmado, em foco,
  selecionado) e a ação principal. Sucesso, atenção e erro são cores separadas, sempre com ícone e texto.
- **Os dados técnicos são o protagonista.** Códigos de 8 dígitos, NCM, referência de fabricante e a
  descrição padronizada do PDM aparecem em fonte monoespaçada, alinhados por coluna, com a mesma
  precisão de um quadro de legenda de desenho técnico. Rótulos de interface ficam na sans, em caixa
  baixa; caixa alta aparece só onde o próprio dado é caixa alta (o texto do PDM).

**Por que esta direção e não outra.** O pedido descarta o template de dashboard SaaS. As duas saídas
óbvias para "industrial" são o amarelo de sinalização (que colidiria com a cor de atenção) e o azul de
planta baixa com grade (clichê de "engenharia"). A tinta de traçagem vem do chão da oficina de
manutenção, onde estão Rafael e Bruno, e dá um gesto visual único (riscar) para o elemento de
assinatura. O que foi revisado na primeira passada: troquei o fundo quase preto por um grafite azulado,
que evita o vício "preto + uma cor ácida", e abandonei o raio zero com filetes de jornal: os raios
existem e variam por hierarquia (2/4/6 px).

### O elemento de assinatura: a faixa de especificação

A descrição longa padronizada do PDM (`ROLAMENTO RIGIDO ESFERAS; REFERENCIA: 6205-2RS/C3; VEDACAO:
BORRACHA AMBOS LADOS; FOLGA: C3`) é exibida como uma **faixa de especificação** fixa no topo do
formulário. Cada par `ATRIBUTO: VALOR` é um segmento:

```
┌──────────────────────────┐ ┌───────────────────────┐ ┌ ─ ─ ─ ─ ─ ─ ─ ─ ┐ ┌──────────┐
│ ROLAMENTO RIGIDO ESFERAS │;│ REFERENCIA 6205-2RS/C3 │;  VEDACAO  ·····   ;│ FOLGA C3 │
└──────────────────────────┘ └───────────────────────┘ └ ─ ─ ─ ─ ─ ─ ─ ─ ┘ └──────────┘
   riscado (sólido)              riscado                  em aberto (tracejado)
```

- Segmento em aberto: contorno tracejado, nome do atributo esmaecido, sem valor.
- Ao preencher, o segmento é "riscado": uma linha azul percorre a base da esquerda para a direita e o
  valor entra deslizando. É a animação mais marcante do produto.
- Obrigatório em aberto tem um marcador de exigência; opcional em aberto não ocupa espaço na
  descrição final (segue a regra 7 do PDM).
- O contador da descrição curta (máx. 40) fica ao lado da faixa, em mono, e muda para a cor de atenção
  quando o texto é truncado, com o aviso escrito ("truncada em 40 caracteres").

### Etiquetas de origem

Todo dado mostrado tem uma etiqueta que diz de onde ele veio. É o que faz a cadastrista confiar sem
refazer a investigação.

| Origem | Ícone (Phosphor) | Quando |
|---|---|---|
| Formulário | `PencilSimpleLine` | Digitado ou escolhido pela cadastrista |
| PDM | `BookOpenText` | Grupo, unidade, NCM da classe, valores permitidos |
| Sistema | `Cpu` | Código gerado, status, data, descrição montada |
| Base | `Database` | Valor lido de um material já cadastrado |
| Catálogo | `FileText` | Valor de catálogo de fabricante (enriquecimento) |
| Identidade | `IdentificationBadge` | Usuário vindo do gateway |

A etiqueta é neutra (contorno fino, texto `--text-muted`): quem diferencia é o ícone e a palavra.
Cor é reservada para estado.

## 2. Tokens

### Cor

Os nomes são de papel, não de matiz. Contraste medido contra `--surface` (o fundo dos painéis), alvo
AA: 4,5:1 para texto e 3:1 para contornos de controle e foco. Os valores medidos estão em
`tests/unit/contraste.test.ts`, que falha se algum par cair abaixo do alvo.

| Token | Escuro (padrão) | Claro | Papel |
|---|---|---|---|
| `--bg` | `#14181F` | `#EEF1F5` | Fundo da página |
| `--surface` | `#1A1F27` | `#FFFFFF` | Painéis, campos |
| `--surface-raised` | `#222833` | `#F5F7FA` | Cabeçalho de tabela, segmento riscado |
| `--surface-sunken` | `#10141A` | `#E4E8EE` | Faixa de especificação, trilhas |
| `--line` | `#2E3542` | `#D3D9E2` | Filetes e divisórias |
| `--line-strong` | `#647086` | `#8A94A3` | Contorno de campo, segmento em aberto |
| `--text` | `#E7EAF0` | `#141922` | Texto principal |
| `--text-muted` | `#A3ACBA` | `#4C5565` | Rótulos, metadados |
| `--text-faint` | `#8892A2` | `#5D6676` | Placeholder, nome de atributo em aberto |
| `--accent` | `#6E9BFF` | `#1F4FD1` | Azul de traçagem: foco, seleção, ação |
| `--accent-strong` | `#8FB3FF` | `#173EA8` | Hover da ação, texto de link |
| `--accent-ink` | `#0A1633` | `#FFFFFF` | Texto sobre fundo de destaque |
| `--accent-wash` | `#6E9BFF1F` | `#1F4FD114` | Fundo de item selecionado |
| `--ok` | `#4FC98E` | `#106B40` | Sucesso (sempre com ícone + texto) |
| `--warn` | `#EDB547` | `#8A5A00` | Atenção |
| `--danger` | `#FF6B70` | `#C02631` | Erro, divergência |
| `--ok-wash` / `--warn-wash` / `--danger-wash` | 12% da cor | 8% da cor | Fundo de aviso |

### Tipografia

- **Archivo** (variável, eixos `wght` 100–900 e `wdth` 62–125): a sans da interface. Grotesca de
  origem técnica, com o eixo de largura usado de propósito: títulos e cabeçalhos de tabela em
  semicondensado (`wdth 82`), como o carimbo de um desenho técnico; texto corrido em largura normal.
- **Martian Mono** (variável, `wght` 100–800 e `wdth` 75–112,5): **só** para dado que é código:
  `CODIGO_MATERIAL`, NCM, `REFERENCIA_FABRICANTE`, descrição padronizada, código PDM e nomes de coluna
  da base. Usada em `wdth 87` nas descrições longas para caber mais caracteres por linha sem perder
  legibilidade. Nunca em rótulo de interface.

Fontes empacotadas pelo `@fontsource-variable` (sem download no build, sem dependência do Google).

### Escala tipográfica

Escala clássica (Bringhurst: 12, 14, 16, 18, 21, 24, 36), em px, base 16 no `html`:

| Token | Tamanho / entrelinha | Fonte e peso | Uso |
|---|---|---|---|
| `--fs-caption` | 12 / 16 | Archivo 500 | Etiqueta de origem, dica de formato, metadado |
| `--fs-body` | 14 / 20 | Archivo 400 | Texto de interface, tabela |
| `--fs-input` | 16 / 24 | Archivo 400 | Valor de campo (16 evita zoom no iOS) |
| `--fs-h3` | 16 / 22 | Archivo 600, `wdth 90` | Título de bloco |
| `--fs-h2` | 21 / 26 | Archivo 650, `wdth 82` | Título de etapa |
| `--fs-h1` | 24 / 30 | Archivo 700, `wdth 78` | Título da tela |
| `--fs-display` | 36 / 40 | Martian Mono 500 | Código novo, contadores grandes |
| `--fs-code` | 13 / 20 | Martian Mono 400, `wdth 87` | Descrição padronizada, valores de base |
| `--fs-code-lg` | 15 / 22 | Martian Mono 500 | Código de material em destaque |

Medida de linha: no máximo 72 caracteres em texto corrido (`max-width: 72ch`).
Números em tabela usam algarismos tabulares (`font-variant-numeric: tabular-nums`).

### Espaço, raio e elevação

- Espaço em base 4: `--s-1` 4 · `--s-2` 8 · `--s-3` 12 · `--s-4` 16 · `--s-5` 24 · `--s-6` 32 · `--s-7` 48 · `--s-8` 64.
- Raio por hierarquia, nunca um só para tudo: `--r-1` 2 px (etiqueta, segmento da faixa),
  `--r-2` 4 px (campo, botão), `--r-3` 6 px (painel, diálogo).
- Elevação: o tema escuro não usa sombra, separa por luminância de superfície. O claro usa uma sombra
  só, para camadas flutuantes (lista de sugestões, diálogo, barra inferior): `0 8px 24px -12px #14192240`.
- Foco: anel de 2 px `--accent` com 2 px de afastamento, sempre visível (`:focus-visible`).

### Movimento

| Token | Valor | Uso |
|---|---|---|
| `--ease-scribe` | `cubic-bezier(0.22, 1, 0.36, 1)` | Risco da faixa, entrada de resultado |
| `--ease-standard` | `cubic-bezier(0.32, 0.72, 0, 1)` | Abrir e fechar painéis, troca de etapa |
| `--d-fast` | 120 ms | Hover, pressão de botão |
| `--d-base` | 200 ms | Troca de estado de campo |
| `--d-slow` | 360 ms | Troca de etapa, painel |
| `--d-scribe` | 560 ms | Risco de um segmento |

Só `transform` e `opacity` são animados. Com `prefers-reduced-motion: reduce`, tudo assume o estado
final na hora (o `MotionConfig` global usa `reducedMotion="user"` e o CSS zera as durações): nada
fica escondido esperando uma animação.

## 3. Layout

Grade de 12 colunas com calha de 24 px, conteúdo máximo de 1320 px e margem lateral de 16 px no
celular. Tudo alinhado à esquerda; números alinhados à direita nas tabelas.

```
1440 / 1024
┌──────────────────────────────────────────────────────────────────────────────┐
│ ▣ Materiais     Cadastro  Saneamento                 Dados simulados  ◐ Tema │
├──────────────────────────────────────────────────────────────────────────────┤
│ Cadastro de material      [ Individual | Lote ]                              │
│ ┌ faixa de especificação (fixa ao rolar) ─────────────────────┐  ┌ Porta ───┐ │
│ │ PARAFUSO SEXTAVADO ; BITOLA M12 ; COMPRIMENTO 50MM ; ┆ …   │  │ de       │ │
│ └─────────────────────────────────────────────────────────────┘  │ qualidade│ │
│ 1 Dados da solicitação                                          │ 72%      │ │
│ 2 Classe PDM          [ busca semântica ▾ ]                     │ ✓ classe │ │
│ 3 Atributos           grupo · unidade · NCM (somente leitura)   │ ○ rosca  │ │
│ 4 Checagem de duplicidade                                       │ [Checar] │ │
│                                                                 └──────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘

768: a Porta de qualidade desce para baixo do formulário, em largura total.

390
┌────────────────────────┐
│ ▣ Materiais        ☰  │
│ Individual | Lote      │
│ faixa (rolagem lateral │
│ só dentro da faixa)    │
│ 1 … 4 em coluna única  │
├────────────────────────┤
│ 72% · 2 pendências  ⌃  │  ← Porta de qualidade como barra inferior expansível
└────────────────────────┘
```

A numeração 1–4 é legítima: as etapas são uma sequência real (o diagrama do pipeline). Fora disso,
não há números decorativos.

Na comparação lado a lado (possível duplicata), as colunas "Pedido" e "Candidato" ficam lado a lado
a partir de 768 px. No celular, cada atributo vira um bloco empilhado com o valor do pedido em cima e
o do candidato embaixo, e só as diferenças vêm abertas; atributos iguais ficam recolhidos sob
"N atributos iguais".

## 4. Animações previstas

1. **Riscar a faixa** (assinatura). Ao preencher um atributo, o segmento passa de tracejado a sólido:
   a linha de base faz `scaleX 0 → 1` (origem à esquerda, `--d-scribe`, `--ease-scribe`) e o valor
   entra com `translateY 4px → 0` e `opacity 0 → 1`. Ao apagar, o processo é inverso e mais curto.
2. **Checagem de duplicidade.** Do "buscando" ao resultado: um contador mono percorre os registros da
   classe consultados ("214 de 518 registros PDM040"), uma trilha avança e os candidatos aparecem um a
   um, ordenados por score. Quando a decisão sai, o painel muda de altura (animação de layout) e o
   resultado entra com o selo do estado. É a segunda animação marcante, e a única que dura mais de
   meio segundo, porque comunica trabalho real feito.
3. **Busca semântica revelando sugestões.** As sugestões entram em cascata curta (30 ms entre itens) e
   a barra de similaridade de cada uma cresce até o valor. Navegação por teclado não anima.
4. **Troca de etapa** (lote, saneamento): o marcador da etapa ativa desliza entre as etapas
   (`layoutId`), a etapa concluída ganha o risco azul.
5. **Progresso do saneamento:** contadores com algarismos tabulares que sobem sem pular de largura,
   barras empilhadas "regra × IA".

Hover e pressão em todo controle clicável (`--d-fast`): botão escurece/clareia e afunda 1 px ao
pressionar. Nenhuma entrada por rolagem, nenhum parallax, nada que se mexa sem ação do usuário além
das animações 2 e 5, que mostram processamento em curso.

## 5. Componentes

| Componente | Papel |
|---|---|
| `AppHeader` | Marca, navegação Cadastro/Saneamento, etiqueta "Dados simulados" no modo mock, tema |
| `ThemeToggle` | Escuro (padrão) / claro, persistido em `localStorage` com leitura protegida |
| `Button` | Variantes `primary` (azul de traçagem), `secondary` (contorno), `ghost`, `danger`; tamanhos `md`/`sm` |
| `Field`, `TextInput`, `Select`, `TextArea` | Campo com rótulo, dica de formato, erro com ícone; foco visível |
| `OriginTag` | Etiqueta de origem (tabela da seção 1) |
| `StatusBadge` | Estados semânticos: Cadastrado, Já existe, Possível duplicata, Falta informação, Fora do PDM, Serviço |
| `SpecStrip` | Faixa de especificação com segmentos riscados |
| `ClassSearch` | Combobox ARIA (`role="combobox"` + `listbox`), teclado completo, estados vazio/carregando/resultados/sem resultados |
| `SimilarityMeter` | Barra + porcentagem textual (nunca só cor) |
| `ReadonlyDatum` | Valor derivado (grupo, unidade, NCM) com etiqueta de origem |
| `QualityGate` | Painel lateral; vira barra inferior expansível < 768 px |
| `DuplicateCheck` | Sequência buscando → resultado |
| `CompareTable` | Comparação lado a lado com diferenças, empilhada no celular |
| `MaterialRecord` | Registro completo da base com origem por coluna |
| `Dialog` | Radix Dialog com visual próprio (justificativa obrigatória, painel do lote) |
| `StepRail` | Etapas do saneamento e do lote com marcador deslizante |
| `CounterTile` | Contador clicável que filtra (lote, saneamento) |

Bibliotecas: Radix só como base headless (Dialog, Tabs), sem nenhum estilo padrão; Phosphor Icons no
peso `regular` para traço fino e preciso; Motion para animações.

## 6. Voz

Português, frase em caixa baixa, verbo no imperativo nos botões e o mesmo nome da ação do começo ao
fim ("Usar este código" → "Código 10293847 usado"). Erros dizem o que aconteceu e o que fazer, sem
pedir desculpas. Nada de "→" pendurado em botão. Dado ausente é escrito como estado ("não informado"),
nunca como campo vazio.
