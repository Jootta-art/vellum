# Vellum Studio

Estúdio de escrita offline com exportação de EPUB, mais o projeto Android
(WebView) que embute o app para uso sem internet e sem servidor.
**Android 11+** (`minSdkVersion 30`).

- **Versão atual:** app Android 1.1 (versionCode 2), pacote `studio.vellum.app`
- **APK pronto:** na [Release v1.1](https://github.com/Jootta-art/vellum/releases/tag/v1.1) (assinado; atualiza por cima da 1.0 sem perder os livros)
- **Tutorial completo:** [docs/TUTORIAL.md](docs/TUTORIAL.md) — cada função do app, passo a passo

## Novidades da 1.1

- **Ditado por voz** (microfone na barra de ferramentas): reconhecedor de voz do próprio aparelho, com preferência pelo modo **no aparelho/offline** em pt-BR, texto ao vivo no cursor
- **Som de máquina de escrever** ao digitar — também no **teclado virtual** — com 4 tipos (Clássica, Silenciosa, Elétrica, Portátil leve) e ajuste de **volume**
- **Texturas de papel só no editor** (Fibra, Linho, Kraft, Envelhecido) com ajuste de **opacidade** — prévia e EPUB ficam limpos
- **Fundo do editor** alternável: Claro, **Sépia** ou **Preto total** com letras brancas (botão rápido na barra de ferramentas)
- **Tema Noturno OLED** em preto puro, além do Claro e do Noturno atuais
- Tutorial completo atualizado com todas as funções

## Screenshots

| Editor no desktop | Leitura |
|---|---|
| ![Editor no desktop](docs/screenshots/desktop-editor.png) | ![Leitor com imagem posicionada](docs/screenshots/reader.png) |

| Posição exata da imagem | Aparência: DPI e fontes |
|---|---|
| ![Painel de posição da imagem](docs/screenshots/image-panel.png) | ![Painel Aparência com escala DPI e fontes](docs/screenshots/appearance.png) |

| Editor no celular |
|---|
| ![Editor no celular](docs/screenshots/mobile-editor.png) |

## Estrutura

```
bookstudio/            App web (FastAPI serve os estáticos; a escrita e a
                       exportação rodam 100% no cliente)
  app.py               Servidor: /api/health, /api/export, download, estáticos
  core/                epubgen, jobs, htmlutil, cover (legado do servidor)
  web/                 index.html, app.css, app.js, epub.js, bookcss.js,
                       assets/fonts (Fraunces + Inter)
  requirements.txt     Dependências do servidor (opcional no uso offline)

vellum-apk/            Projeto Android (build manual, sem Gradle)
  AndroidManifest.xml  Permissões, tema, versão
  src/studio/vellum/app/MainActivity.java
                       WebView: serve assets/www em https://vellum.local,
                       seletor de arquivos e saveFile() para Downloads
  assets/www/          Cópia da interface web (MANTER EM SINCRONIA com
                       bookstudio/web — basta copiar web/ para cá)
  assets/offline.html  Tela exibida se o asset principal falhar
  res/                 Ícones do launcher e temas
  build/vellum.keystore  CHAVE DE ASSINATURA — guarde com cuidado (ver abaixo)
```

## Como funciona offline

- Todo o texto fica em `localStorage` (chaves `vellum.library.v1` — biblioteca de livros —
  e legado `vellum.writer.v1`) no WebView.
- Importar EPUB lê título/autor/capa/capítulos/imagens do arquivo, tudo no aparelho.
- Desempenho: aparelhos fracos (<= 2 GB de RAM, <= 4 núcleos, modo reduzir movimento ou
  `?perf=low`) ganham `.perf-low`: sem blur de fundo, sem orbes animados, sem sombras grandes.
- `web/epub.js` gera o EPUB no aparelho (zip próprio, fontes Fraunces
  embutidas, capa em canvas quando não há capa enviada, imagens do texto
  viram assets do EPUB). Nenhuma chamada de rede é necessária.
- Exportar/backup salvam na pasta Downloads via ponte nativa
  (`VellumApp.saveFile`, base64) no Android; no navegador é download normal.
- Para levar um livro de um ambiente a outro: use **Backup do projeto**
  (JSON) e **Importar backup**.

## Rodar a versão web (desktop/navegador)

```bash
cd bookstudio
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port 8000
# abrir http://127.0.0.1:8000
```

O servidor é opcional para escrever/exportar (o cliente faz tudo); ele só
serve os arquivos e mantém as rotas legadas de exportação/download.

> `web/bookcss.js` é gerado de `core/epubgen.py` (`BOOK_CSS`). Se editar o
> CSS do livro no Python, regenere com:
> `python3 -c "import json;from core.epubgen import BOOK_CSS;open('web/bookcss.js','w').write('window.BOOK_CSS='+json.dumps(BOOK_CSS,ensure_ascii=False)+';')"`

## Recompilar o APK

Pré-requisitos: JDK 17+ e Android SDK com `platforms;android-34` e
`build-tools;34.0.0` (ajuste `SDK` para o caminho do seu SDK).

```bash
# 1) sincronizar a interface dentro do APK
rm -rf vellum-apk/assets/www && cp -r bookstudio/web vellum-apk/assets/www

# 2) compilar (a partir de vellum-apk/)
SDK=$HOME/Android/Sdk   # ou /opt/android-sdk
BT=$SDK/build-tools/34.0.0; AJ=$SDK/platforms/android-34/android.jar
mkdir -p build/classes build/dex
$BT/aapt2 compile --dir res -o build/res.zip
javac -encoding UTF-8 -cp $AJ -d build/classes $(find src -name '*.java')
$BT/d8 --lib $AJ --output build/dex $(find build/classes -name '*.class')
$BT/aapt2 link -o build/unsigned.apk -I $AJ --manifest AndroidManifest.xml -A assets --auto-add-overlay build/res.zip
python3 -c "import zipfile;z=zipfile.ZipFile('build/unsigned.apk','a',zipfile.ZIP_STORED);z.write('build/dex/classes.dex','classes.dex');z.close()"
$BT/zipalign -f -p 4 build/unsigned.apk build/aligned.apk
$BT/apksigner sign --ks build/vellum.keystore --ks-pass pass:$VELLUM_KS_PASS \
  --key-pass pass:$VELLUM_KS_PASS --out Vellum.apk build/aligned.apk
```

Para publicar uma atualização: suba `versionCode`/`versionName` no
`AndroidManifest.xml` e reassine com a **mesma** chave.

## Chave de assinatura (IMPORTANTE)

`vellum-apk/build/vellum.keystore` (alias `vellum`, senha na variável `VELLUM_KS_PASS`) é a
identidade de assinatura do app. Quem tiver essa chave pode publicar
atualizações como se fosse você. Guarde-a em local seguro e **não publique
em repositórios públicos**. Se perder a chave, só será possível instalar
novas versões desinstalando o app atual.

## Notas de desenvolvimento

- O antigo **conversor PDF/MOBI foi removido por completo** (interface,
  JS, endpoints e módulos `pdfconv`/`mobiconv`).
- Sem Gradle de propósito: build direto com `aapt2`/`javac`/`d8` para
  funcionar em ambientes mínimos. Portar para Gradle/Android Studio é
  trivial a partir desta estrutura.
- Dados de runtime (`bookstudio/data/jobs`) não vão neste pacote.
