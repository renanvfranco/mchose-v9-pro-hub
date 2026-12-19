# RMZ-hub

Aplicativo nativo estilo **Windows 11 Mica / Acrylic** para monitorar a bateria dos seus periféricos sem fio (**MCHOSE V9 Pro**, **Lamzu Atlantis OG** e **Epomaker TH80 Pro**) e controlar o headset sem precisar dos softwares oficiais pesados.

## Recursos

- **Visual Windows 11 Quick Settings:** 3 cards iguais com fotos dos seus periféricos (**MCHOSE V9 Pro White**, **Lamzu Atlantis White/Blue** e **Epomaker TH80 Pro Black**), suporte a **Mica**, **Acrylic** e **Mica Alt**.
- **Layout & Widgets personalizáveis:** arraste qualquer card para mudar a ordem dos dispositivos, fixe/oculte cada widget do MCHOSE (*Volume*, *Microfone*, *Sidetone*, *Equalizador*) pelo botão **×** ou pelo menu **⚙**, e escolha qual bateria aparece no ícone da bandeja.
- **Bateria unificada (2.4 GHz via USB HID):**
  - **MCHOSE V9 Pro** (`291D:385D`, HID `0xFF90`): porcentagem, status e alerta de bateria baixa (< 20%).
  - **Lamzu Atlantis OG** (`25A7:FA7C` / `FA7B`, e compatíveis CompX `3554:F5xx`): porcentagem, status de carregamento e tensão (mV).
  - **Epomaker TH80 Pro** (`3151:4011` ROYUAN `0xF7`): porcentagem em tempo real pelo receptor 2.4 GHz.
- **Atualização automática (GitHub Releases):** verifica novas versões automaticamente (a cada 4 h ou clicando no botão de download na barra superior), baixa o instalador `.exe` e abre a atualização direto pelo app.
- **Firmware (`0xFF22`):** exibição da versão do firmware do dongle 2.4 GHz e do headset.
- **Equalizador Hardware (2.4 GHz):** alternância direta entre os perfis DSP internos (*Jogo 1*, *Jogo 2*, *Música*).
- **Áudio WASAPI nativo:** controle de volume/mudo dos alto-falantes, ganho/mudo do microfone e medidor de entrada (VU meter) em tempo real.
- **Sidetone (Retorno de Voz) de baixa latência:** ganho ajustável (0%–150%), filtro passa-alta de 80 Hz para reduzir ruído de sopro e sincronização automática com o mudo do microfone.
- **Bandeja do Sistema minimalista:**
  - Ícone transparente mostrando a porcentagem do dispositivo escolhido (*MCHOSE*, *Lamzu* ou *TH80 Pro*).
  - Hover com a bateria dos **3 dispositivos**.
  - **Botão direito:** abre o **Toast Flyout** em estilo Quick Settings com as 3 baterias (com fotos) e os widgets fixados.
  - **Clique esquerdo:** abre o painel principal centralizado na tela.
- **Iniciar com o Windows:** opção integrada para iniciar silenciosamente na bandeja (`--hidden`).

## Instalação

Baixe o instalador `RMZ-hub-Setup-1.2.0.exe` na aba **[Releases](../../releases)**.

## Compilar a partir do código-fonte (Windows 11)

Requisitos: **Node.js 18+** e **.NET Framework 4.8** (já incluso no Windows 10/11).

```powershell
npm install
npm run build:bridge
npm start
```

Para gerar o instalador `.exe` (NSIS):

```powershell
npm run dist
```
