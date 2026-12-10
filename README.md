# MCHOSE V9 Pro Hub

Aplicativo nativo estilo **Windows 11 Mica / Acrylic** para controlar o headset sem fio **MCHOSE V9 Pro** (`VID 291D / PID 385D`) sem precisar do software oficial pesado.

## Recursos

- **Visual Windows 11 Fluent:** suporte a **Mica**, **Acrylic** e **Mica Alt** alternáveis em tempo real.
- **Bateria via USB HID (`0xFF90`):** leitura direta de porcentagem, status (*Em uso*, *Carregando*, *Carga completa*, *Em espera*) e notificação de bateria baixa (< 20%).
- **Firmware (`0xFF22`):** exibição da versão do firmware do dongle 2.4 GHz e do headset.
- **Equalizador Hardware (2.4 GHz):** alternância direta entre os perfis DSP internos (*Jogo 1*, *Jogo 2*, *Música*).
- **Áudio WASAPI nativo:** controle de volume/mudo dos alto-falantes, ganho/mudo do microfone e medidor de entrada (VU meter) em tempo real.
- **Sidetone (Retorno de Voz) de baixa latência:** ganho ajustável (0%–150%), filtro passa-alta de 80 Hz para reduzir ruído de sopro e sincronização automática com o mudo do microfone.
- **Bandeja do Sistema minimalista:**
  - Ícone transparente mostrando apenas a porcentagem da bateria + barrinha fina de status.
  - **Botão direito:** abre um **Toast Flyout** compacto em Mica/Acrylic acima da barra de tarefas com bateria, volume, microfone, sidetone e EQ.
  - **Clique esquerdo:** abre o painel principal centralizado na tela.
- **Iniciar com o Windows:** opção integrada para iniciar silenciosamente na bandeja (`--hidden`).

## Instalação

Baixe o instalador `MCHOSE-V9-Pro-Hub-Setup-1.0.0.exe` na aba **[Releases](../../releases)**.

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
