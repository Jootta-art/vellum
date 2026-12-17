# Vellum — pacote para continuar o desenvolvimento

Estúdio de livros offline (escrever, prévia/leitura e exportar EPUB) em
WebView Android. Versão atual do APK: **1.1** (`versionCode 2`, **Android 11+**,
`minSdkVersion 30`, `targetSdkVersion 34`), pacote `studio.vellum.app`.

## Mapa do projeto

```
bookstudio/            app web + servidor opcional (Python)
  web/                 o app que roda no WebView (fonte principal)
    index.html         telas: biblioteca, editor, prévia/leitor, exportar
    app.css            design responsivo completo
    app.js             editor, biblioteca, leitor, aparência, imagem
    epub.js            gera/importa EPUB no navegador
    bookcss.js         CSS do livro (GERADO de core/epubgen.py — não editar à mão)
    assets/fonts/      Fraunces + Inter (woff2)
  core/
    epubgen.py         BOOK_CSS (fonte) + geração EPUB no servidor
    htmlutil.py        sanitizador HTML do servidor
    cover.py, jobs.py  capa e fila de exportação do servidor
  app.py               servidor opcional (a versão Android não usa)
  requirements.txt     ebooklib, beautifulsoup4, lxml, flask...
vellum-apk/            casca Android (WebView) + build sem Gradle
  src/studio/vellum/app/MainActivity.java
  AndroidManifest.xml  versão/minSdk ficam aqui (subir versionCode a cada build)
  res/                 ícone do launcher
  assets/www/          CÓPIA do web/ (o build sincroniza ../bookstudio/web)
  build/vellum.keystore  assinatura (alias vellum / senha na variável VELLUM_KS_PASS)
  tools/zipalign.py    zipalign em Python (resources.arsc STORED)
  build-apk.sh         compila e assina o APK
builds/                APKs de referência já compilados
```

## Como continuar

### Testar o web (sem Android)

```bash
cd bookstudio/web && python3 -m http.server 8765
# abrir http://localhost:8765
```

### Compilar o APK

```bash
cd vellum-apk && chmod +x build-apk.sh && ./build-apk.sh
# saída: ../Vellum-<versão>-android11+.apk
```

Precisa de JDK + Android SDK (`platforms/android-34`, build-tools recente;
variável `ANDROID_SDK`). **ARM64:** o `aapt2`/`zipalign` nativos do SDK são
x86 e não executam — no aparelho original usava-se o wrapper ARM
`/opt/tools/aapt2` (via `AAPT2=...`) e o `tools/zipalign.py`. Em x86_64, o
`aapt2` do próprio SDK funciona normalmente. O `d8`/`apksigner` do SDK rodam
via Java em qualquer arquitetura.

> **Chave de assinatura:** `vellum-apk/build/vellum.keystore` (alias `vellum`,
> senha na variável `VELLUM_KS_PASS`) é a MESMA dos APKs anteriores — com ela, os próximos builds
> instala por cima sem perder os dados dos usuários. Guarde este arquivo:
> perdê-lo = nunca mais atualizar quem já instalou.

### Regenerar o CSS do livro

`web/bookcss.js` é gerado de `core/epubgen.py` (constante `BOOK_CSS`):

```bash
cd bookstudio
python3 -c "import json;from core.epubgen import BOOK_CSS;open('web/bookcss.js','w').write('window.BOOK_CSS='+json.dumps(BOOK_CSS,ensure_ascii=False)+';')"
```

## O que já foi feito (do beta ao lançamento 1.0)

- **Android 11+:** `minSdkVersion 26 → 30`; removida
  `WRITE_EXTERNAL_STORAGE` (inútil no 11+); `setUseWideViewPort(true)` no
  WebView; zipalign com `resources.arsc` STORED.
- **Responsivo para todas as telas:** breakpoints 1280/1020/760/420/360,
  alturas em `dvh` respeitando telas baixas/paisagem, `safe-area`,
  tabelas/código/palavras longas sem vazar, alvos de toque maiores.
- **Posição exata da imagem:** tocar na imagem abre o painel *Posição da
  imagem* (alinhamento, largura %, esquerda %, espaços px). Os valores são
  guardados na própria `<img>` (`data-vw/data-vx/data-vmt/data-vmb` + `style`
  espelhado) e convertidos em estilo validado no EPUB — tanto no `epub.js`
  (navegador) quanto no `core/htmlutil.py` (servidor). Largura+esquerda ≤ 100%.
- **Aparência (DPI/fonte):** painel *Tela e fonte* no painel do livro (botão
  **T** no topo): escala da interface 80–150% (`body zoom`, equivalente web do
  DPI), fonte do app 85–140% (`--app-font-scale` no editor/títulos) e fonte da
  leitura 82–135% (sincronizada com A−/A+). Preferências em
  `localStorage` (`vellum.appearance.v1`).
- **Tela mais aproveitada:** app até 1760px, editor em altura cheia no
  celular/tablet (rolagem interna), papel até 880px em telas grandes e
  leitor maior (1360×94dvh).
- **1.1 — som, papel e voz:**
  - **Som de máquina de escrever** sintetizado (WebAudio, sem arquivos):
    4 perfis (Clássica, Silenciosa, Elétrica, Portátil leve) + volume;
    teclado físico via `keydown` e **teclado virtual via
    `beforeinput`/`input`** classificados por `inputType`, com
    deduplicação de 55 ms entre as duas vias.
  - **Texturas de papel do editor** (Fibra/Linho/Kraft/Envelhecido via
    gradientes CSS no `#paper::after`) com opacidade — prévia/leitor/EPUB
    intocados.
  - **Fundo do editor** claro/sépia/**preto total** (botão rápido na
    barra de ferramentas + Aparência), independente dos temas do papel
    da prévia/leitor.
  - **Tema Noturno OLED**: terceiro tema do app (`[data-theme="oled"]`,
    preto puro `#000`, sem orbes) no ciclo Claro → Noturno → OLED.
  - **Ditado por voz**: ponte `VellumVoice` no `MainActivity`
    (`SpeechRecognizer` no aparelho quando disponível — API 31+ — com
    `EXTRA_PREFER_OFFLINE`, permissão `RECORD_AUDIO` e `<queries>` no
    manifesto) → resultados parciais/finais ao vivo no cursor, reinício
    automático em pausas/erros curtos. Em aparelhos sem suporte offline
    real, o serviço padrão pode usar internet (o aviso na tela diz qual
    modo está ativo).

## Dados do usuário (localStorage do WebView)

- `vellum.library.v1` / `vellum.writer.v1` — biblioteca e livros (capítulos HTML)
- `vellum.readerScale`, `vellum.paper`, `vellum.theme` — leitura/tema
- `vellum.appearance.v1` — `{dpi, font, sound, soundVol, soundKind, texture, textureOpacity, editorBg}` de Aparência

## Próximos passos sugeridos

1. **Beta com 1 exportação grátis:** Fase 1 local (contador de exportações
   concluídas + paywall + ativação por chave Pix manual); Fase 2 com conta +
   servidor para a trava valer contra reinstalação. Só o EPUB contaria —
   backup `.vellum` e prévia seguiriam grátis. (Plano discutido, não implementado.)
2. Publicar na Play (teste fechado primeiro): subir `targetSdkVersion`
   conforme a exigência vigente e gerar AAB com a mesma chave.
3. Migrar o build para Gradle quando houver máquina x86_64 dedicada
   (hoje o pipeline manual com `aapt2`/`d8` basta e é reproduzível).

## Notas

- Sem git neste pacote — ao continuar, inicie um repositório e **não** versione
  `vellum.keystore` em repositório público.
- O servidor Python (`bookstudio/app.py`) é legado/opcional; o produto é o
  web + APK. As duas vias de EPUB (navegador e servidor) compartilham escolhas
  de design — ao mudar o HTML do livro, atualize os dois sanitizadores.
