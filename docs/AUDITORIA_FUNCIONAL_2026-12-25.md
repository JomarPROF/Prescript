# Prescript • Auditoria funcional de 25/12/2026

**Decisão recomendada: suspender a utilização clínica do modo Lote e revisar os documentos gerados por esse fluxo até a correção.** O editor aceitou entradas com decimais, condições e via explícita, mudou o conteúdo e sinalizou sucesso. A prévia e o guia repetem o resultado alterado. O console não acusou erro nesses casos. A revisão deve comparar a entrada original com o documento, pois conferir duas saídas geradas pelo mesmo erro não detecta o problema.

Também é prioritário conferir identificação por prontuário, predefinições de LME e Residências e a integridade da gravação antes de usar os automatismos relacionados. Não há evidência nesta auditoria de dano a um paciente ou de mistura efetiva de registros na produção.

## Método e evidência

- **Site** — [produção](https://prescript-yfza.vercel.app/) em navegador de desktop, sessão temporária de convidado. O titular autorizou expressamente o aceite do termo v1.0.0. Os exemplos abaixo usam rascunhos fictícios. Não houve impressão, registro de receita, alteração de cadastro clínico, envio de e-mail ou mudança administrativa. Foram removidos os itens de teste, o formulário LME foi limpo, a densidade voltou a 5, a janela foi restaurada e a sessão encerrada. O app pode manter os eventos de atividade do convidado.
- **Local** — arquivos de aplicação em src, api e index.html iguais à referência local [origin/main e51ed69](https://github.com/JomarPROF/Prescript/commit/e51ed69bd750472355b7421a0962222ba57892a1) no momento da comparação. HEAD local em 8840e20, quatro commits atrás, com alterações prévias no diretório. Não foi feito reset, commit ou deploy da auditoria. A equivalência integral do build servido com o código local não foi presumida.
- **Simulação** — dados sintéticos em memória, sem rede. Cliente de sincronização real com uma ponte de armazenamento simulada, impressão substituída por contadores, rotinas de texto e paginação isoladas. Os resultados dessas rotinas indicam riscos que exigem validação integrada. A simulação não comprova que um dado real foi gravado, perdido ou exibido.
- **Escopo** — consistência funcional, integridade das entradas e saídas, navegação e recuperação. Não constitui certificação clínica, jurídica, de segurança ou de acessibilidade. Os textos de reprodução são entradas para QA, sem valor de orientação terapêutica.

## Correções prioritárias

P0 indica possibilidade de alterar o sentido de um documento ou associá-lo à pessoa errada. P1 indica risco à integridade ou disponibilidade do fluxo. P2 indica problema de operação ou manutenção. Os identificadores agrupam ocorrências relacionadas.

### P0 • Documentos e identificação

Para repetir os casos de Lote use um ambiente isolado com identificação fictícia, ative Lote, cole uma linha por vez e adicione ao rascunho. Compare lista, folha e guia antes de qualquer impressão. A entrada por lote passa por mais de um tratamento de texto. A tabela dá precedência ao que foi observado no navegador.

| ID | Evidência | Entrada ou procedimento | Resultado observado | Correção e critério de aceite |
|---|---|---|---|---|
| 01 | Site e local | `FICTB 5MG 0.25-0-0` e `FICTC 5MG 1,5-0-0` | A primeira virou 25 às 12h. A segunda virou 01 às 06h e 05 às 12h. O guia repetiu ambas. Oito variações decimais falharam localmente. | Ler os decimais antes de dividir os campos. Rejeitar ambiguidades e exigir equivalência numérica por turno. |
| 02 | Site e local | `TESTEQA 1 AMPOLA IM A CADA 30 DIAS` | “01 comprimido pela manhã e 30 comprimidos pela tarde” com via intramuscular. Sem IM, a unidade e o intervalo desse exemplo foram mantidos. Outras seis formas explícitas de via também falharam em teste local. | Separar quantidade, apresentação, via e intervalo em dias. Impedir que dias sejam lidos como dose da tarde. |
| 03 | Site e local | `FICTGAMA 5MG 1 ML A CADA 15 DIAS` | Volume convertido em ampola, via intramuscular acrescentada. O teste local de FRASCO também virou ampola. | Preservar a unidade e solicitar confirmação de via quando ausente. |
| 04 | Site e local | `FICTE 5MG 01-00-01 SOS` | A indicação SOS sumiu. A folha passou a indicar um intervalo regular e o guia exibiu dois turnos. Em teste local “SE NECESSÁRIO” perdeu “SE”. | Tratar condição como campo obrigatório até o guia. Bloquear a saída quando a condição desaparecer. |
| 05 | Site e local | `FICTALFA 5MG OU FICTBETA 5MG 01-00-01` | Uma linha virou dois itens numerados sem “OU”. Com três itens anteriores, as alternativas caíram em partes diferentes do guia. | Preservar o grupo em todas as saídas ou impedir a inclusão. Não permitir que o grupo seja dividido sem contexto. |
| 06 | Site e local | `FICTEPSILON 5MG 1 CP 8/12H` | O app informou “Pronto” e escolheu 12/12. Também aceitou 0/0H localmente. | Rejeitar termos diferentes, zero e intervalos não suportados. Manter a linha para correção. |
| 07 | Simulação | Dois cadastros de mesmo nome, prontuários QA 1 e QA 2. Repetir com IDs distintos e uma receita por ID. | Sem ID prévio ambos usaram a mesma chave. Com IDs distintos o cache recebeu dois pacientes, mas o histórico agrupou ambas as receitas em uma entrada do nome. | Adotar ID persistente de paciente e unidade em cadastro, leitura, pesquisa e histórico. Conferir homônimos antes de migrar. Não fundir registros automaticamente. |
| 08 | Local | Em Residências, função de texto com a predefinição SOS sem quantidade para QA GOTAS, QA SOLUÇÃO e QA INJETÁVEL. | Todos viraram “Tomar por via oral 01 comprimido se necessário”. Com texto livre a observação separada não entrou na frase gerada. | Exigir dados explícitos ou manter o item pendente. Conferir observação, apresentação e via em cada transferência. |

**Onde começar no código** — em `src/scripts/script.js`, conferir `calcPoso` (3369), `validateLoteLine` (16640), `handleSave` (25234), expressões de frequência, injetáveis e quatro tomadas (25306–25309) e mapeamentos seguintes. O ramo especial de injetáveis só é usado quando não há via explícita. Separadores de turno conflitam com vírgula e ponto. A captura de letras junto ao último número consome o SOS. O renderizador ativo `masterPrescription` (24057) ignora as marcas de alternativa que o salvamento produz. A definição protegida em 24639 impede que uma atribuição posterior resolva o caso. Revisar também `lote-pro.js` (329–466, 3320–3385), `visual-schedule-guide.js` (189–205), `residencia-terapeutica.js` (181–211, 1383) e `realtime-sync.js` (301–347, 719–754).

### P1 • Cálculo, persistência e experiência de uso

| ID | Evidência | Reprodução e efeito | Aceite proposto |
|---|---|---|---|
| 09 | Site e local | Editor padrão com AMOSTRAQA 50MG e 0/0/0, sem uso livre. O item ficou “pronto” com instrução vazia e botão de impressão habilitado. A edição com dose explícita corrigiu o guia. A impressão física não foi acionada. | Impedir inclusão e impressão de item incompleto inclusive por atalho. |
| 10 | Site e local | Em LME, selecionar uma opção de catálogo com os três campos inicialmente zerados e incluir sem definir a dose. O app preencheu a noite com 1 e propôs 30 por mês, 180 no total. A prévia de seis meses repetiu a dose. Ainda faltavam paciente e CID para imprimir. | Remover o preenchimento automático ou exigir confirmação explícita por item. O padrão está em `lme-studio.js` 2632–2646. |
| 11 | Local | `QA 5MG 1 CP 8/8H` e `QA 5MG 1-1-1` produziram a mesma frase. As funções do cartão azul retornaram 60 e 90 unidades, as do amarelo 30 e 90, a LME 30 e 90. | Transformar texto e campos em uma estrutura única antes dos cálculos. Testar a equivalência em registros elegíveis. São testes aritméticos das funções, sem validar legislação ou enquadramento de medicamentos. |
| 12 | Local | Quatro campos iguais a 1 geraram 150 na projeção mensal em vez de 120 para a soma de quatro campos por 30. A rotina automática de internamento retornou três horários para o mesmo objeto. | Em `lme-studio.js` 275–282 evitar somar o primeiro valor do vetor q4 novamente. Em `internamento-pro.js` 332–350 preservar horários explícitos ou solicitar revisão. Confirmar os caminhos de importação em homologação. |
| 13 | Simulação | Falha simulada no cadastro do paciente. `savePrescription` e `saveLme` prosseguiram e retornaram sucesso quando o destino do documento aceitou a gravação. | Verificar o retorno da inclusão do paciente e concluir operações relacionadas em conjunto. Propagar falhas e preservar o rascunho para nova tentativa. |
| 14 | Simulação | Registro apenas com exame e justificativa via `addToDB`. A gravação retornou sucesso sem os dois campos no objeto enviado. As observações da LME também ficaram ausentes. | Verificar persistência e leitura de campos exigidos pelo produto, incluindo compatibilidade com o histórico. Ver `script.js` 5925–5961 e `realtime-sync.js` 787–904. |
| 15 | Código | A LME dispara `saveLme`, remove o rascunho e marca o estado como limpo antes de aguardar a gravação e antes do diálogo de impressão. | Distinguir gerar, enviar à impressora, confirmar e salvar. Testar cancelamento, falha e repetição sem registro duplicado. Ver `lme-studio.js` 3703–3752. |
| 16 | Local | Exportar uma série diária com oito ocorrências, uma exceção, notas e lembrete. Reimportar o ICS. Retornaram oito em vez de sete, as notas viraram “Lembrete” e o lembrete desapareceu. Horário de 13h UTC entrou como 13h local em vez de 10h no fuso testado. | Diferenciar evento e alarme, processar EXDATE e fusos. Ver `agenda-core.js` 1111–1165. |
| 17 | Local | Mover só a ocorrência de 01/12 para 10/12. No intervalo amplo aparecem duas ocorrências em 10/12. Ao consultar só 10/12 aparece uma. | Incluir exceções realocadas mesmo que a data original fique fora da janela de expansão. Ver `agenda-core.js` 733–796. |
| 18 | Simulação e código | Desfazer criação na agenda removeu o item localmente sem emitir a alteração incremental. O último estado remoto o trouxe de volta. O formulário também informa criação após chamar `addEvent` sem verificar o retorno. | Propagar desfazer e refazer, validar confirmação antes de limpar rascunho ou exibir sucesso. Ver `agenda-core.js` 481–497, `agenda-ui.js` 3564–3577. |
| 19 | Site | Manual exibe dados explicitamente fictícios com aviso de uso. Após pesquisar `zzzzqainexistente`, “Nenhum medicamento encontrado” coexiste com a ficha anterior de Paracetamol. | Ocultar ficha na ausência de resultado ou identificá-la como seleção anterior. Isolar exemplos da operação clínica até disponibilizar base revisada. |
| 20 | Site e código | O convidado visualizou uma lista inicial de moradores. O código define 15 nomes padrão em `residencia-terapeutica.js` 49 e inicializa a lista a partir deles. Não foi determinada sua origem. | Confirmar procedência internamente. Exibir apenas exemplos sintéticos inequivocamente marcados em demonstração. Nenhum nome foi reproduzido aqui. |
| 21 | Site | Largura 390 px com conteúdo de 942 px, impressão terminando em x=822 e rolagem horizontal oculta. “Fechar menu” não recuperou a área. Em 768 px também ocorreu corte. | Usar coluna única e navegação sobreposta nas larguras menores. Validar de novo em dispositivo real. |
| 22 | Site e código | Alt+L no campo Paciente não bloqueou. Com o foco em Prescrição o diálogo de quatro dígitos apareceu. | Permitir o atalho de bloqueio durante digitação. Ver `lgpd-compliance.js` 688–692. |
| 23 | Local | Em Minhas medicações, o cadastro é um objeto com nome e tipo. Ao montar o catálogo do Lote com esse formato, a função tentou executar `m.trim()` e falhou. | Normalizar textos e objetos no único ponto de entrada. Ver `custom-meds-studio.js` 701 e `lote-pro.js` 214–215. |
| 24 | Local | A consulta “NOME ERRADO 111” encontrou um cadastro por conter 111 no identificador sintético. A rotina de data converteu 31/02/2026 em 03/03 e ISO sem hora de 25/12 em 24/12. | Separar pesquisa textual e numérica e validar datas civis sem conversão de fuso. Ver `prontuario-panel.js` 137–157 e 1571–1613. |

### P2 • Interação e manutenção

- **25 • Feedback do lote.** O salvamento isolado de uma linha não reconhecida emitiu aviso e depois sucesso, sem inserir item. No site, digitar o paciente após o lote trocou “Adicionar 3 medicações à receita” por “Adicionar medicamento”. A inclusão processou as três. Manter resumo fiel e preservar linhas rejeitadas.
- **26 • Acessibilidade do zoom.** Ao destravar, o texto visível mudou para “Edição livre”, mas o nome acessível permaneceu “Edição travada”. Sincronizar aria-label, aria-pressed e título.
- **27 • Testes desconectados.** `npm test` executou os seis testes do suporte. `node --test scripts/visual-plan.test.cjs` falhou antes de testar por buscar `../visual-plan`. Com os três imports redirecionados em memória para `../src/scripts/visual-*`, os 11 testes passaram. Corrigir os imports e a descoberta da suíte no projeto.
- **28 • Validação duplicada.** Há várias redefinições de salvamento e renderização. Rodar o pré-processador separadamente mudou o resultado de alguns exemplos em relação ao navegador. Consolidar validação, normalização e criação do documento, depois conferir o fluxo inicial e o já carregado. Os testes por recortes não provam qual gancho ficou ativo no navegador.

## Cobertura e evidências positivas

| Área | Exercício realizado | Limite |
|---|---|---|
| Acesso e perfis | Acesso Offline, retorno, convidado, saída sem aceite, aceite autorizado na segunda entrada, menu de perfil, Alt+L e saída segura | Sem PIN digitado, autenticação de terceiros ou troca real de unidade |
| Navegação | Barra recolhida e expandida, Ferramentas flutuante e acordeão. Botões principais de 40 px com centro em x=48. Ctrl+K, Escape, Alt+R e bloqueio do Ctrl+P vazio | Sem alterar preferências de outro usuário |
| Editor | Entrada padrão, frações, uso livre e retorno, edição, exclusão por teclado e desfazer. Clique curto preservou item e lista. Simulação de 8 itens e outra de 5 | Não foi medido o tempo físico do gesto de segurar. Ditado real e microfone não testados |
| Documento | Limites de 1 a 8 com o guia anexado, navegação, zoom 100→120→100, ajuste à tela, cadeado, guia em duas partes | Sem impressão física, comparação de PDF ou envio de receita |
| LME e internamento | Busca, inclusão, prévias, quantidades mensais, limpar, simulações de 1, 2, 3 e 5 dias. Internamento voltou a 1 dia | Sem completar laudo identificável ou aplicar condutas clínicas |
| Pacientes, agenda, residências | Busca sem resultado, Novo paciente, quatro vistas da agenda, novo evento, pendência e cancelamento. Painel de Residências aberto sem editar moradores | Criação e alteração de registros apenas simuladas |
| Recursos | Manual, favoritos, quatro modos de uso pessoal, relatórios vazios, abas de notificações e 13 abas de configurações | Nenhum backup restaurado, modelo salvo ou base oficial importada |
| Suporte | Pergunta sobre lote no convidado preservou o texto e pediu conta Google. Na etapa anterior houve uma resposta HTTP 200 com Google e sem erros no console durante a resposta, antes do ajuste final do aviso | Não houve repetição autenticada após a última revisão. Em outra etapa apareceu uma requisição de término do Firestore bloqueada pelo cliente, sem relação demonstrada com o chat |
| Interface | 390×844, 768×1024, 1024×768, 1366×768 e retorno a 1659×901. Não apareceram erros ou avisos nos registros consultados na sessão temporária | Um navegador, sem teste físico multissistema ou medição contínua de FPS |

As 13 abas foram Aparência & Tema, Modo Lote & IA, Interação, Teclas de Atalho, Dados do Médico, Unidade de Saúde, Assinatura & Carimbo, Receituário & Folhas, Cópia Prontuário (PEP), Formulário LME, Medicamentos Base, Favoritos Clínicos e Backup & Armazenamento. Cada aba selecionou e exibiu o título correspondente. Isso mede navegação, não persistência de todas as preferências.

## Repetição local

No diretório do projeto, com Node 26.13.1, executar `node scripts/auditoria-funcional.cjs`. Para saída estruturada usar `node scripts/auditoria-funcional.cjs --json`. Código de saída 1 indica divergências e 2 indica falha na execução assíncrona. O script usa módulos nativos e os fontes do repositório. Parte do código legado foi isolada por intervalos de linhas desta versão. Conferir esses recortes se os arquivos forem editados.

| Grupo da bateria | Verificações | Divergências |
|---|---:|---:|
| Guia, turnos, horários e intervalos | 612 | 0 |
| Paginação e espaçamento de 1 a 24 itens com limites de 1 a 8 | 192 | 0 |
| Lote, intervalos, unidades, condições, alternativas e retorno | 29 | 24 |
| Equivalência, LME, internamento | 9 | 5 |
| Agenda local, recorrência e ICS | 20 | 5 |
| Residências, Minhas medicações e catálogo | 46 | 5 |
| Prontuário e filtros | 15 | 3 |
| Seleção de páginas e confirmação de impressão simulada | 4 | 0 |
| Sincronização simulada e ponte de gravação | 33 | 9 |
| Formulário LME e pesquisa do manual | 22 | 1 |
| **Total** | **982** | **52** |

**930 verificações passaram.** Os valores representam comparações, não funções distintas nem percentual de cobertura do aplicativo. O guia foi testado com entradas estruturadas válidas. Ele ainda pode reproduzir erros ocorridos antes da geração. A medição de escala para a paginação ficou fixa em 1, sem teste de transbordamento de textos longos na impressora.

Fora da contagem, o HTML inicial apresentou 345 IDs sem duplicatas e nenhum recurso local ausente nas referências estáticas verificadas. Foram conferidos os 53 scripts da pasta principal quanto à sintaxe. No DOM simulado, a confirmação de impressão em modo estático encerrou por Escape, clique e cancelamento, sem empilhar duas instâncias. Não houve validação visual do movimento completo nesta rodada.

## Próxima validação antes da liberação

1. Corrigir os P0 com bloqueio de entradas ambíguas. Comparar o texto original com o dado estruturado, a prévia, o guia e a cópia de prontuário. Repetir com decimais, frações, via, SOS e alternativas que cruzam folhas.
2. Em homologação, cadastrar dois homônimos em duas unidades fictícias. Conferir prontuário, agenda, renovação, cópia, histórico e sincronização em duas sessões. Simular desconexão, reconexão e concorrência, medindo gravação efetiva antes da confirmação.
3. Testar a conta Google e os papéis de acesso autorizados, PIN de teste, importação e recuperação de backup sintético, voz, impressora de teste e exportações. Conferir papel e PDF com 1–8 itens, textos extensos, duas vias do guia, datas e ausência dos cartões auxiliares.
4. Repetir a bateria com o fluxo real de inicialização do navegador e revisar as saídas com o responsável clínico antes de retomar o uso dos automatismos. Esta rodada não cobriu 100% das combinações nem substitui esse aceite.
