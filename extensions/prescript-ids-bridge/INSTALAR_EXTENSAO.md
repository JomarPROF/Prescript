# Extensão Ponte Prescript ↔ IDS Saúde (Chrome / Edge)

Extensão **100% local e segura para LGPD** (sem servidores externos, sem gravação em disco — os dados da receita ficam apenas na RAM da sessão do navegador por no máximo 15 minutos e são apagados ao sair do Prescript ou fechar o navegador).

## Como instalar em 30 segundos (Chrome ou Microsoft Edge)

1. **Descompacte** o arquivo `prescript-ids-bridge.zip` em uma pasta fixa do computador (ex.: `C:\Prescript-Extensao\`).
2. Abra o navegador e digite na barra de endereço:
   - **Google Chrome:** `chrome://extensions`
   - **Microsoft Edge:** `edge://extensions`
3. Ative a chave **Modo do desenvolvedor** (canto superior direito no Chrome, ou menu lateral esquerdo no Edge).
4. Clique em **Carregar sem compactação** (*Load unpacked*) e selecione a pasta onde está o arquivo `manifest.json`.

## Como usar no plantão

- **No IDS Saúde (`feira.voipy.com.br`):** aparece uma pílula discreta **`Px`** no canto inferior direito:
  - **`Enviar p/ Prescript`**: lê automaticamente o paciente (e o texto/receita selecionada ou aberta na evolução) e abre o Prescript já preenchido.
  - **`Colar evolução`**: após imprimir ou copiar uma receita no Prescript, o botão fica iluminado com o nome do paciente — clique para inserir a evolução direto no campo de texto do IDS Saúde em 1 clique.
  - **`×`**: limpa imediatamente a memória temporária da ponte (LGPD).
- **No Prescript:** pressione **`Alt + I`** a qualquer momento para focar a aba do IDS Saúde já com a evolução copiada.
