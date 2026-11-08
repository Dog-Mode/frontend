# frontend

Interface de cadastro e saneamento de materiais (Hackathon VX, Desafio 01). Monta a especificação pelo
PDM, confere a duplicidade na base e registra cada decisão com a origem de cada dado.

Direção visual, tokens e componentes: [`docs/design.md`](docs/design.md). Rotas de servidor e uso do
cadastro-service: [`docs/api.md`](docs/api.md). Convenções para quem mexe no código: [`AGENTS.md`](AGENTS.md).

## Rodar localmente

Requer Node 24 (`.nvmrc`).

### Com mock (padrão)

Não precisa de backend. Busca de classe, base de materiais e gravação usam os dados reais do desafio
(PDM, amostra da base e pedidos), e a tela mostra a etiqueta **Dados simulados**.

```bash
npm ci
npm run dev            # http://localhost:3000/cadastro
```

### Contra o backend

```bash
FRONTEND_DATA_MODE=api GATEWAY_URL=http://127.0.0.1:8080 npm run dev
```

O gateway exige token Cognito. Enquanto o login no navegador (card F7) não existe, as chamadas voltam
401 e a tela avisa "Sessão ausente ou vencida". Classe PDM e busca de classe continuam no mock nos dois
modos, porque nenhum serviço as expõe ainda.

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
