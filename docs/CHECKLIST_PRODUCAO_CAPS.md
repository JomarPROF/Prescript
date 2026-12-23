# Checklist de Produção — Infraestrutura CAPS III (Google Cloud / Firebase / Vercel)

Antes de colocar pacientes reais em produção no ambiente institucional do CAPS III, conclua todos os itens abaixo nos consoles oficiais:

---

## 1. Região e Backups do Cloud Firestore (LGPD — Residência de Dados)
- [ ] Acesse **Firebase Console → Firestore Database → Settings** e confirme que a região do banco de produção é **`southamerica-east1` (São Paulo, Brasil)**.
- [ ] No **Google Cloud Console → Firestore → Backups**, habilite **Backups automáticos diários** (retenção mínima recomendada de 30 dias) e **Point-in-Time Recovery (PITR)**.

## 2. Publicação das Regras Estritas e Índices Compostos (`firestore.rules` + `firestore.indexes.json`)
- [ ] Faça o deploy conjunto das regras de segurança e dos índices compostos do Cloud Firestore a partir da raiz do repositório:
  ```bash
  firebase deploy --only firestore:rules,firestore:indexes
  ```
- [ ] Aguarde todos os índices em **Firebase Console → Firestore Database → Indexes** mudarem para o estado **Enabled** (geralmente 1 a 3 minutos) antes do primeiro uso em consultório.
- [ ] No **Firebase Console → Firestore → Rules Playground**, teste:
  - Leitura/escrita sem autenticação → **NEGADA**.
  - `update` ou `delete` em `units/{unitId}/audit_logs/{id}` → **NEGADA**.
  - `delete` em `units/{unitId}/prescricoes/{id}`, `lmes/{id}`, `pacientes/{id}`, `agenda/{id}`, `residencias/{id}` ou `usuarios/{uid}/minhas_medicacoes/{id}` → **NEGADA**.
  - Usuário alterando próprio campo `role`, `ativo` ou `unitId` em `usuarios/{uid}` → **NEGADA**.
  - Médico A tentando ler ou editar `usuarios/{uidB}/minhas_medicacoes/{id}` ou `usuarios/{uidB}/rascunhos/prescricao_atual` → **NEGADA**.
  - Médico A e Médico B com o **mesmo `unitId`** lendo e gravando em `units/{unitId}/pacientes` e `units/{unitId}/prescricoes` → **PERMITIDA**.

## 3. Provisionamento RBAC dos Profissionais (`usuarios/{uid}`)
- [ ] Crie os documentos dos profissionais autorizados na coleção `usuarios/{uid}` (usando o UID do Firebase Auth) com a estrutura obrigatória:
  ```json
  {
    "nomeCompleto": "Dra. Nome Completo",
    "crm": "CRM-BA 00000",
    "role": "medico",
    "unitId": "unit_caps3_joao_carlos",
    "ativo": true
  }
  ```
- [ ] Defina `role: "admin_unidade"` apenas para a coordenação técnica responsável pela gestão de acessos e leitura de `units/{unitId}/audit_logs`.
- [ ] **Verificação obrigatória de `unitId` unificado (Sincronização Multi-Terminal CAPS III):** confirme que **TODOS** os profissionais do CAPS III possuem exatamente o **mesmo `unitId`** (ex.: `"unit_caps3_joao_carlos"`, sem espaços extras nem variação de maiúsculas/minúsculas) em `usuarios/{uid}`. Profissionais com `unitId` diferente ficam isolados em outra unidade e não verão os mesmos pacientes/prescrições em tempo real.
- [ ] Confirme no código de produção que o Cloud Firestore opera exclusivamente com **`memoryLocalCache()`** (sem `persistentLocalCache` / IndexedDB em disco), garantindo que PCs compartilhados do CAPS III nunca retenham dados clínicos após encerrar a sessão.
- [ ] Em caso de desligamento ou afastamento de um profissional, altere imediatamente `ativo: false` (nunca exclua o documento).

## 4. Restrição da API Key do Firebase no Google Cloud Console
- [ ] Acesse **Google Cloud Console → APIs & Services → Credentials → Browser key (Firebase API Key)**.
- [ ] Em **Application restrictions**, selecione **Websites (HTTP referrers)** e restrinja exclusivamente a:
  - `https://<seu-dominio-oficial>.vercel.app/*`
  - Domínio institucional customizado (se houver)
  - `http://localhost:3000/*` (apenas durante desenvolvimento; remover na chave de produção se possível)
- [ ] Em **API restrictions**, limite a chave apenas às APIs realmente usadas (Firebase Auth / Identity Toolkit, Cloud Firestore, Token Service).

## 5. Autenticação e 2FA nas Contas Administrativas
- [ ] No **Firebase Console → Authentication → Settings → User actions**, desative cadastro público livre se aplicável ou restrinja o acesso via lista de perfis `usuarios/{uid}` com `ativo: true`.
- [ ] Em **Firebase Authentication → Settings → Authorized domains**, registre **apenas** o domínio oficial da Vercel (e domínio customizado da unidade).
- [ ] Ative **Autenticação em Dois Fatores (2FA)** obrigatória na conta Google/Firebase e na conta Vercel da administração.

## 6. Validação Institucional e LGPD na Unidade (CAPS III)
- [ ] Formalize o **Termo de Autorização Institucional** junto à Coordenação do CAPS III / Secretaria Municipal de Saúde para uso do Prescript como ferramenta de apoio à formatação e impressão de receituários e LMEs.
- [ ] Informe o nome e e-mail do **Encarregado de Dados (DPO) / Coordenação** dentro do app (Menu do Perfil → *PIN, Termos e LGPD*).
- [ ] Oriente toda a equipe médica sobre:
  - Uso do atalho **`Alt + L`** (ou botão cadeado na sidebar) ao se levantar do consultório.
  - Uso obrigatório de **Sair com segurança** ao encerrar o turno em computadores compartilhados.
  - Validade legal exclusivamente após impressão, assinatura manuscrita e carimbo físico (e uso de talonário físico para Notificações B1/A — Portaria SVS/MS nº 344/1998).

---

## 7. Blindagem de Chaves e Infraestrutura (Ações Manuais Obrigatórias Pós-Commit)

> **Atenção crítica:** remover chaves do commit atual **não** apaga o histórico de commits anteriores do Git. Como as chaves do Gemini (`AIza...1hZ8`) e do Firebase (`AIza...22_s`) já estiveram presentes em revisões anteriores do repositório, execute **todas** as ações abaixo antes de disponibilizar o sistema em produção.

### 7.1. Rotação Obrigatória de Chaves (Google Cloud Console / AI Studio)
- [ ] **Chave Gemini (`GEMINI_API_KEY` — CRÍTICO):**
  1. Acesse **Google AI Studio → API Keys** ou **Google Cloud Console → APIs & Services → Credentials**.
  2. **Revogue / exclua** imediatamente a chave anterior (`AIza...1hZ8`) que existia no histórico do cliente.
  3. Gere uma **nova chave** exclusiva para uso no servidor (sem exposição no navegador), restrita apenas à **Generative Language API**, e cadastre-a somente em `GEMINI_API_KEY` na Vercel e no `.env.local` (nunca no código-fonte).
- [ ] **Chave Web do Firebase (`FIREBASE_API_KEY`):**
  1. Acesse **Google Cloud Console → APIs & Services → Credentials → Browser key**.
  2. Caso deseje rotação completa, gere uma nova Browser Key, atualize `FIREBASE_API_KEY` na Vercel e no `.env.local`, valide o login e só então exclua a chave antiga (`AIza...22_s`).
  3. (Opcional avançado) Caso o repositório seja ou tenha sido público no GitHub, considere reescrever o histórico com `git filter-repo` após a rotação das chaves.

### 7.2. Restrição Estrita da API Key do Firebase no Google Cloud Console
- [ ] Acesse **Google Cloud Console → APIs & Services → Credentials → Browser key (Firebase)**.
- [ ] **Application restrictions → Websites (HTTP referrers):** libere **exclusivamente**:
  - `https://<seu-dominio-oficial>.vercel.app/*`
  - `https://<dominio-institucional-customizado>/*` (se houver)
  - Remova `http://localhost:3000/*` da chave de produção (mantenha projeto/chave separados para dev, se possível).
- [ ] **API restrictions → Restrict key:** marque **somente** as APIs estritamente necessárias:
  - `Identity Toolkit API`
  - `Token Service API`
  - `Cloud Firestore API`
  - `Firebase Installations API`
  - `Firebase App Check API`
  - *(Não libere Generative Language API nesta chave pública do navegador.)*

### 7.3. Ativação Gradual do Firebase App Check (Anti-Abuso)
- [ ] No **Google Cloud Console → reCAPTCHA** (v3 ou Enterprise), crie uma chave de site vinculada ao domínio oficial da Vercel.
- [ ] Cadastre a Site Key em **`FIREBASE_APPCHECK_SITE_KEY`** (e `FIREBASE_APPCHECK_PROVIDER=recaptcha-v3` ou `recaptcha-enterprise`) nas variáveis de ambiente da Vercel.
- [ ] No **Firebase Console → App Check → Apps**, registre o app Web com a mesma chave reCAPTCHA.
- [ ] **Fase 1 (Monitoramento — 3 a 7 dias):** acompanhe as métricas de requisições verificadas vs. não verificadas no domínio real da Vercel, validando que 100% dos acessos legítimos chegam com token válido.
- [ ] **Fase 2 (Enforcement):** após confirmar 0 falsos positivos em produção, clique em **Enforce** para **Cloud Firestore** e **Authentication**.
- [ ] *(Desenvolvimento local)* Nunca ative debug token em produção. Em `localhost`, caso precise testar App Check, gere um debug token no console do Firebase e defina manualmente `localStorage.setItem('prescript_appcheck_debug_token', '<SEU_DEBUG_TOKEN>')` apenas na máquina local.

### 7.4. Cadastro das Environment Variables na Vercel
Acesse **Vercel → Projeto Prescript → Settings → Environment Variables** e cadastre todas as chaves definidas em `.env.example`, separando **Production** e **Preview**:

| Variável | Visibilidade | Obrigatória | Descrição |
|---|---|---|---|
| `FIREBASE_API_KEY` | Configuração Web em `/api/firebase-config` | Sim | Browser API Key restrita por HTTP Referrer. O chat verifica o ID Token com o Firebase Admin SDK e `FIREBASE_PROJECT_ID`. |
| `FIREBASE_AUTH_DOMAIN` | Servidor (`/api/firebase-config`) | Sim | Ex.: `prescript-232ed.firebaseapp.com` |
| `FIREBASE_PROJECT_ID` | Servidor (`/api/firebase-config`) | Sim | Ex.: `prescript-232ed` |
| `FIREBASE_STORAGE_BUCKET` | Servidor (`/api/firebase-config`) | Sim | Ex.: `prescript-232ed.firebasestorage.app` |
| `FIREBASE_MESSAGING_SENDER_ID` | Servidor (`/api/firebase-config`) | Sim | Sender ID do projeto Firebase |
| `FIREBASE_APP_ID` | Servidor (`/api/firebase-config`) | Sim | Web App ID do projeto Firebase |
| `FIREBASE_APPCHECK_SITE_KEY` | Servidor (`/api/firebase-config`) | Recomendada | Site Key reCAPTCHA v3/Enterprise para App Check |
| `FIREBASE_APPCHECK_PROVIDER` | Servidor (`/api/firebase-config`) | Opcional | `recaptcha-v3` (padrão) ou `recaptcha-enterprise` |
| `GEMINI_API_KEY` | **EXCLUSIVO SERVIDOR** (`/api/ai-gemini`) | Sim (se usar Chat IA) | Nova chave Gemini revogada/rotacionada (jamais exposta ao browser) |
| `GEMINI_MODEL` | **EXCLUSIVO SERVIDOR** (`/api/ai-gemini`) | Opcional | Padrão: `gemini-2.5-flash` |
| `ALLOWED_ORIGINS` | **EXCLUSIVO SERVIDOR** (`/api/*`) | Recomendada em Produção | Lista separada por vírgula de origens autorizadas (ex.: `https://prescript-caps.vercel.app`) |
| `ADMIN_KDF_SALT` | **EXCLUSIVO SERVIDOR** (`/api/admin/verify`) | Opcional | Salt hexadecimal para verificação administrativa PBKDF2 |
| `ADMIN_KDF_HASH` | **EXCLUSIVO SERVIDOR** (`/api/admin/verify`) | Opcional | Hash PBKDF2-HMAC-SHA256 (310.000 iterações) da senha administrativa |

- [ ] Após cadastrar as variáveis na Vercel, dispare um novo **Redeploy** sem cache e verifique:
  - `GET /api/firebase-config` retorna `200` no domínio oficial (e `403` com `Origin` externo).
  - `POST /api/ai-gemini` sem token retorna `401` (e funciona autenticado no chat de suporte).
  - `GET /robots.txt` retorna `Disallow: /` e o cabeçalho HTTP `X-Robots-Tag: noindex, nofollow, noarchive` está presente.
