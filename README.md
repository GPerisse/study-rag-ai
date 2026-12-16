# Study RAG AI

Aplicação web de estudo universitário fundamentada em **RAG (Retrieval-Augmented Generation)** para disciplinas de Exatas e Computação. O sistema organiza materiais acadêmicos em PDF por disciplina, mantém um tutor conversacional multimodal ancorado nos documentos enviados e gera simulados inéditos com renderização matemática em LaTeX/KaTeX.

---

## Visão Geral

Estudar disciplinas como Pesquisa Operacional, Cálculo, Álgebra Linear ou Algoritmos com assistentes genéricos costuma esbarrar em três problemas práticos: respostas desconectadas da notação adotada pelo professor nos slides/listas, fórmulas matemáticas mal formatadas e dificuldade para enviar enunciados com gráficos ou tabelas de provas anteriores.

O **Study RAG AI** resolve esse fluxo criando um `FileSearchStore` dedicado no Google Gemini para cada disciplina cadastrada e sincronizando metadados e histórico no PostgreSQL:

- O tutor consulta diretamente os PDFs indexados da matéria, cita os arquivos e páginas de origem e avisa explicitamente quando o conteúdo perguntado não consta nos materiais enviados.
- O chat aceita prints de questões colados direto da área de transferência (`Ctrl+V`) junto com texto ou arquivos `.txt`/`.md`, permitindo revisar resoluções passo a passo com notação matemática renderizada via KaTeX.
- O gerador de simulados elabora questões inéditas de múltipla escolha calibradas por nível de dificuldade e tópico, com correção comentada e referência ao PDF utilizado.

---

## Principais Funcionalidades

- **Gestão de Disciplinas e Materiais (PDF):**
  - Criação e exclusão de disciplinas (com limpeza sincronizada no PostgreSQL e no `FileSearchStore` da API Gemini).
  - Upload múltiplo de PDFs (até 15 MB por arquivo) classificados como `SLIDE`, `LISTA`, `PROVA` ou `RESUMO`, com metadados customizados para filtragem nas buscas.
- **Chat Tutor Multimodal e Persistente:**
  - Histórico de conversas salvo automaticamente por disciplina no PostgreSQL (`ChatMessage`), incluindo filtro ativo por tipo de material e opção de limpar histórico.
  - Citações estruturadas com título do documento, páginas consultadas e trechos de referência extraídos do `groundingMetadata`.
  - Transparência sobre limites do acervo: aviso explícito quando os PDFs da disciplina não cobrem total ou parcialmente a dúvida, diferenciando conteúdo do material de explicações complementares.
  - Anexo de até **10 imagens por mensagem** (PNG, JPEG ou WEBP, até 5 MB por imagem e 25 MB acumulados) por seleção de arquivo ou `Ctrl+V` direto no campo de texto.
  - Edição inline de mensagens já enviadas (texto e imagens) com reenvio e truncamento consistente do histórico posterior, além de ação para refazer resposta.
  - Botão **Parar** durante a geração, cancelando imediatamente a requisição em andamento via `AbortController`.
  - Suporte a prompts longos e importação direta de arquivos `.txt` e `.md` para o campo de mensagem.
- **Gerador de Simulados Acadêmicos:**
  - Geração sob demanda de **3, 5 ou 10 questões** inéditas de múltipla escolha baseadas exclusivamente nos PDFs indexados.
  - Quatro níveis de dificuldade (`Fácil`, `Médio`, `Difícil` e `Muito Difícil`) e recorte opcional por tópico ou múltiplos tópicos combinados.
  - Correção interativa com pontuação final, gabarito comentado em Markdown/LaTeX e indicação da fonte (documento e página/seção).
- **Interface Responsiva e Acessível:**
  - Layout adaptativo com *drawer* deslizante em telas menores (`< lg`) e barra lateral recolhível em modo *mini-rail* com siglas no desktop (`lg+`).
  - Navegação completa por teclado (`Escape` fecha modais e *drawers*, `aria-label`, `aria-current`, `role="tablist"` e anéis `focus-visible`).

---

## Stack e Arquitetura

### Tecnologias

- **Front-end & Back-end:** Next.js 16 (App Router, Route Handlers, `cacheComponents`), React 19, TypeScript 5 (modo estrito)
- **Estilização & Matemática:** Tailwind CSS v4, `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `katex`, `lucide-react`
- **IA & RAG:** SDK oficial `@google/genai` (File Search Stores, Grounding Metadata e Structured Outputs)
- **Banco de Dados & Validação:** PostgreSQL (Neon Serverless), Prisma ORM 6 e Zod 4

### Mapa de Pastas

```text
study-rag-ai/
├── app/
│   ├── api/
│   │   ├── poc-rag/route.ts                     # Rota de prova de conceito inicial do fluxo File Search
│   │   └── subjects/
│   │       ├── route.ts                         # Listagem e criação de disciplinas
│   │       └── [id]/
│   │           ├── route.ts                     # Detalhes e exclusão de disciplina
│   │           ├── documents/route.ts           # Upload/indexação e listagem de PDFs da disciplina
│   │           ├── ask/route.ts                 # Consulta multimodal ao tutor RAG + persistência
│   │           ├── messages/route.ts            # Histórico persistido e limpeza da conversa
│   │           └── quiz/route.ts                # Geração de simulados estruturados
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── barra-lateral-disciplinas.tsx            # Drawer mobile/tablet, sidebar desktop e mini-rail
│   ├── chat-tutor.tsx                           # Chat multimodal, Ctrl+V, filtros e controle de aborto
│   ├── item-mensagem-chat.tsx                   # Bolhas de mensagem, citações e edição inline
│   ├── painel-materiais.tsx                     # Upload múltiplo e inventário de PDFs indexados
│   ├── gerador-simulado.tsx                     # Configuração, resolução e correção de simulados
│   └── texto-academico.tsx                      # Pipeline Markdown + pré-processador LaTeX/KaTeX
├── lib/
│   ├── banco/prisma.ts                          # Singleton do PrismaClient
│   ├── gemini/
│   │   ├── cliente.ts                           # Inicialização server-only do GoogleGenAI
│   │   ├── tipos.ts                             # Contratos e DTOs compartilhados
│   │   ├── busca-arquivos.ts                    # Stores, upload com polling e consulta RAG multimodal
│   │   └── simulado.ts                          # Geração JSON Schema, sanitização LaTeX e retry
│   ├── servicos/
│   │   ├── disciplina-servico.ts                # Regras de negócio de disciplinas
│   │   ├── documento-servico.ts                 # Coordenação entre File Search e PostgreSQL
│   │   └── mensagem-chat-servico.ts             # Persistência e truncamento transacional do chat
│   └── validadores/
│       ├── pdf.ts                               # Schema Zod + verificação binária do cabeçalho %PDF-
│       └── imagem.ts                            # Schema Zod + detecção real por magic bytes (PNG/JPEG/WEBP)
└── prisma/
    └── schema.prisma                            # Modelos Subject, Document e ChatMessage
```

---

## Decisões de Engenharia e Segurança

- **Isolamento estrito de segredos no servidor:** `GEMINI_API_KEY` e `DATABASE_URL` são lidas exclusivamente em módulos de servidor (`lib/gemini/cliente.ts` e `lib/banco/prisma.ts`), sem nenhum prefixo `NEXT_PUBLIC_`. Respostas HTTP de erro são sanitizadas para não expor *stack traces* ou detalhes internos de infraestrutura.
- **Validação em duas camadas (Zod + Assinatura Binária / Magic Bytes):** além de validar tipos MIME declarados, limites de tamanho e parâmetros de rota com Zod, o servidor inspeciona os bytes reais de cada arquivo recebido (`%PDF-` em `lib/validadores/pdf.ts` e assinaturas hexadecimais de PNG, JPEG e WEBP em `lib/validadores/imagem.ts`), bloqueando arquivos renomeados ou corrompidos antes de acionar a API externa.
- **Cancelamento ponta a ponta com `AbortController`:** o botão *Parar* aborta o `fetch` no cliente e propaga `request.signal` na rota `/api/subjects/[id]/ask` até o `abortSignal` do `ai.models.generateContent`, evitando processamento órfão e gravação indevida de respostas canceladas no banco.
- **Resiliência em JSON + LaTeX e pré-processamento defensivo para KaTeX:** fórmulas LaTeX dentro de JSON frequentemente quebram parsers por barras invertidas simples (`\frac`, `\le`, `\text`). O módulo `lib/gemini/simulado.ts` combina `responseSchema`, máquina de estados para sanitização de escapes em strings JSON e *retry* automático; na interface, `components/texto-academico.tsx` normaliza delimitadores `\[...\]`, `\(...\)`, ambientes soltos (`align*`, `cases`, matrizes) e comandos LaTeX emitidos sem `$` sem afetar prosa em português ou blocos de código.
- **Persistência leve no histórico multimodal:** no PostgreSQL são gravados o texto, as citações e apenas metadados leves dos anexos (`count` e `names` em `imageMeta`), evitando inflar o banco relacional com payloads binários em Base64.

---

## Como Rodar Localmente

### Pré-requisitos

- **Node.js** 20+ e `npm`
- Um banco **PostgreSQL** acessível (ex.: [Neon](https://neon.tech))
- Uma chave de API do **Google Gemini** ([Google AI Studio](https://aistudio.google.com/apikey))

### Passo a passo

1. **Clone o repositório e instale as dependências:**

   ```bash
   git clone <URL_DO_SEU_REPOSITORIO>
   cd study-rag-ai
   npm install
   ```

2. **Configure as variáveis de ambiente:**

   Copie o arquivo `.env.example` para `.env.local` (ou `.env`) e preencha com suas credenciais reais:

   ```bash
   cp .env.example .env.local
   ```

   Edite `.env.local` informando `GEMINI_API_KEY` e `DATABASE_URL`.

3. **Sincronize o schema do Prisma com o banco PostgreSQL:**

   Caso utilize `.env.local`, carregue o arquivo ao executar o CLI do Prisma:

   ```bash
   node --env-file=.env.local node_modules/prisma/build/index.js db push
   ```

   *(Se optar por usar `.env`, basta rodar `npx prisma db push`.)*

4. **Inicie o servidor de desenvolvimento:**

   ```bash
   npm run dev
   ```

   Acesse [http://localhost:3000](http://localhost:3000) no navegador.

---

## Deploy na Vercel

1. Importe o repositório na Vercel.
2. Em **Settings > Environment Variables**, configure `GEMINI_API_KEY` e `DATABASE_URL`.
3. O `package.json` já executa `prisma generate` automaticamente em `postinstall` e antes do `next build`.

---

## Próximos Passos (Roadmap — Fase 2)

Evoluções planejadas para abertura da plataforma em ambiente multiusuário público:

- **Autenticação e isolamento por usuário:** login social/institucional e escopo de disciplinas, `FileSearchStore` e histórico de chat vinculados ao `userId`.
- **Rate limiting por usuário/IP:** proteção de cotas nas rotas de geração (`/ask`, `/quiz` e upload de documentos).
- **Upload direto via armazenamento assinado:** envio direto do cliente para *object storage* antes da indexação para contornar o limite de payload de funções serverless em PDFs maiores em produção.
