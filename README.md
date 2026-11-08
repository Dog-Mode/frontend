# frontend

Interface de cadastro e saneamento de materiais (Hackathon VX, Desafio 01). Monta a especificação pelo
PDM, confere a duplicidade na base e registra cada decisão com a origem de cada dado.

Direção visual, tokens e componentes: [`docs/design.md`](docs/design.md). Rotas de servidor e uso do
cadastro-service: [`docs/api.md`](docs/api.md). Convenções para quem mexe no código: [`AGENTS.md`](AGENTS.md).

## Rodar localmente

Requer Node 24 (`.nvmrc`).

### Com mock (padrão)

Não precisa de backend. Busca de classe, base de materiais e gravação usam os dados reais do desafio
(PDM, amostra da base e pedidos). A tela não exibe selo de modo; o modo ativo aparece em `GET /api/config`.

```bash
npm ci
npm run dev            # http://localhost:3000/cadastro
```

### Contra o backend

```bash
FRONTEND_DATA_MODE=api GATEWAY_URL=http://127.0.0.1:8080 npm run dev
```

O gateway exige access token Cognito do grupo User. Configure as quatro variáveis públicas de
login em `.env.example` com as saídas do stack Cognito e a origem exata da aplicação. Use Entrar/Sair
no cabeçalho; callback `/auth/callback`, saída `/auth/logout`. Senhas ficam no Cognito e tokens
na sessão da aba. O gateway continua responsável pela autorização. Sem configuração, o login
fica indisponível e chamadas reais falham fechadas. Veja [contrato HTTP](docs/api.md).

### Saneamento da base (saneamento-service)

A tela **Saneamento** (`/saneamento`) usa sempre o saneamento-service de verdade, nos dois modos: não há
mock de saneamento.

1. Suba o serviço na pasta dele: `uv run saneamento api`. Ele responde em `http://127.0.0.1:8000`; para
   o modo com agente, o serviço precisa de `CLAUDE_API_KEY` (ou `OPENAI_API_KEY`) no `.env` dele.
2. Configure SANEAMENTO_SERVICE_URL e INTERNAL_SERVICE_TOKEN no gateway e o mesmo token no serviço. Suba o front apontando para o gateway:

   ```bash
   GATEWAY_URL=http://127.0.0.1:8080 npm run dev    # http://localhost:3000/saneamento
   ```

Na tela:
- envie a base de materiais e a PDM;
- escolha **Com agente (IA)** ou **Direto, sem IA**;
- aperte **Sanitizar**. A tela mostra cada passo do agente e, no fim, os números, os quatro arquivos
  para baixar e a resposta do agente.

O navegador fala só com o próprio frontend: o proxy `/api/saneamento/*` repassa para `GATEWAY_URL/saneamento/api/*`, com bearer token Cognito User
([`docs/api.md`](docs/api.md)).

### Pelo Compose do DogMode

No repositório raiz: `docker compose up --build`. O frontend sobe em `http://127.0.0.1:${FRONTEND_PORT:-3000}`.

## Testes

```bash
npm run verificar      # tipos, lint e testes de componente (Vitest)
npm run build
npm run test:e2e       # fluxos no navegador (Playwright), modo mock
```

## CI/CD

O workflow único em `.github/workflows/ci.yml` executa os testes e verifica a imagem de produção.
O deploy confiável de `main` usa OIDC e a mesma imagem testada no ECS Express, com HTTPS gerenciado.
Configuração, verificação inicial pendente e limites: [`docs/deployment.md`](docs/deployment.md).
O primeiro ambiente usa dados simulados; login e integração real com a API continuam separados.
