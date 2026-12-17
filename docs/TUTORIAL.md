# Tutorial do Vellum — função por função

O Vellum é um estúdio de escrita offline para Android 11+: você escreve o
livro no próprio aparelho, vê a prévia como num livro impresso e exporta em
**EPUB** (o formato dos leitores digitais). Não precisa de conta nem de
internet — tudo salva automaticamente neste aparelho.

> **Avisos rápidos**
> - Android mínimo: **11** (API 30).
> - A escrita salva sozinha a cada segundo — mas livros ficam no armazenamento
>   do app. Se limpar os dados do app/navegador, eles somem: faça backup
>   (seção 11) regularmente.
> - No celular, vários painéis abrem por cima da tela (Biblioteca, Estrutura,
>   Livro). No tablet/desktop, eles ficam sempre visíveis nas laterais.

---

## 1. Visão geral da tela

![Editor no desktop](../docs/screenshots/desktop-editor.png)

| Área | Para que serve |
|---|---|
| **Barra do topo** | Marca Vellum, selo “no aparelho” (tudo é local), botão **T** (Aparência) e botão de **tema** (sol/lua) |
| **Biblioteca** (painel esquerdo) | Seus livros: abrir, criar, excluir e importar |
| **Capítulos** (coluna esquerda) | Estrutura do livro atual |
| **Folha central** | O texto do capítulo — é aqui que você escreve |
| **O livro** (coluna direita) | Capa, título, autor, backup e aparência |
| **Rodapé do editor** | Contagem de palavras/caracteres e tempo de leitura |

No celular, o que muda: Biblioteca, Estrutura e Livro viram gavetas que
abrem por cima (botões **Biblioteca**, **Estrutura** e **Livro** acima do editor).

## 2. Biblioteca — seus livros

![Editor no celular](../docs/screenshots/mobile-editor.png)

- **Abrir um livro:** toque no cartão dele na lista.
- **Novo livro:** botão **+** no topo do painel Biblioteca (também no rodapé
  da lista de capítulos: “Novo livro”). Cria um livro vazio com 1 capítulo.
- **Excluir:** lixeira no cartão do livro → confirmação. **Não tem volta** —
  exclua só depois de ter o backup (seção 11).
- **Importar EPUB:** botão no rodapé da Biblioteca (detalhes na seção 12).
- Cada cartão mostra capítulos e palavras; no rodapé, o total de palavras da
  biblioteca.

## 3. Capítulos — a estrutura do livro

No painel **Capítulos**:

- **Adicionar:** botão **+** → cria “Capítulo N”, abre o título para editar e
  coloca o cursor lá.
- **Trocar de capítulo:** toque no capítulo na lista.
- **Renomear:** edite o título grande na folha do editor (seção 4). O nome
  na lista acompanha.
- **Reordenar:** setas **↑ ↓** de cada capítulo. No computador/mouse também
  dá para **arrastar** o capítulo para a nova posição.
- **Excluir:** lixeira do capítulo → confirmação. O livro sempre mantém pelo
  menos 1 capítulo.
- A lista mostra as palavras de cada capítulo.

## 4. Escrever — a folha do editor

- Toque na folha e escreva. O topo mostra **“CAPÍTULO N”** e o título do
  capítulo (editável, até 180 caracteres).
- O cursor pisca no parágrafo atual; a primeira letra do capítulo vira
  **capitual** na prévia/leitor.
- **Rodapé da folha:** palavras do capítulo e tempo de leitura estimado
  (200 palavras/min). O rodapé do editor mostra palavras totais, caracteres
  e o aviso **“salvamento automático”**.
- **Salvamento:** automático (~1 segundo após digitar), no próprio aparelho.
  Pode fechar o app sem medo.

### Barra de ferramentas (formatação)

Selecione o texto antes de aplicar. No celular a barra rola para os lados.

| Botão | O que faz |
|---|---|
| ↩ ↪ | Desfazer / refazer |
| **H2** | Título do bloco (seção dentro do capítulo) |
| **H3** | Subtítulo |
| Aspas | Citação (blockquote) |
| **B** | Negrito |
| *I* | Itálico |
| Sublinhado | Sublinhar |
| Tachado | Riscar o texto |
| Lista | Lista com marcadores |
| Lista numerada | Lista 1, 2, 3… |
| Alinhar | Centralizar ou voltar à esquerda o parágrafo |
| Corrente (link) | Pede o endereço (`https://…`) e transforma a seleção — ou o
  cursor, se nada estiver selecionado — num link |
| Imagem | Insere uma imagem (seção 5) |
| Separador | Linha horizontal decorativa (troca de cena) |
| **T** (último) | **Limpa toda a formatação** da seleção |
| **Fundo: …** (canto direito) | Alterna o fundo da folha: **Claro → Sépia → Preto total** (letras brancas) — só no editor |
| Microfone | **Dita o texto por voz** no cursor (ver abaixo) |

### Ditar por voz (offline quando o aparelho permite)

Toque no **microfone** da barra de ferramentas, autorize o acesso ao
microfone na primeira vez e fale: o texto aparece ao vivo no cursor, frase
a frase, já respeitando o idioma do livro. Toque de novo para encerrar.

- Usa o reconhecedor de voz **do próprio aparelho**, com preferência pelo
  modo **no aparelho (offline)** — quando o aparelho/Android suporta
  (Android 12+ e pacote de voz do idioma baixado em *Configurações ›
  Entrada de voz*). Se só houver o modo comum, ele pode usar internet.
- Se aparecer “voz offline não disponível”, baixe o pacote do idioma ou
  use com internet; a escrita normal não muda.
- Silêncios e falhas curtas são retomados sozinhos; trocar de capítulo ou
  ir para a prévia encerra o ditado.

Botões de bloco (H2/H3/Citação) funcionam como liga/desliga: aplicar de novo
volta o parágrafo ao normal. No teclado físico do computador, Ctrl+B/I/U
fazem o de sempre.

## 5. Imagens e posição exata

### Inserir

1. Posicione o cursor onde a imagem vai entrar.
2. Botão **Imagem** na barra de ferramentas → escolha da galeria/câmera.
3. A imagem é **redimensionada automaticamente** (máx. ~1500px) para o
   livro não ficar pesado, entra em largura total e o painel de posição
   abre na hora.

### Editar a posição (painel)

Toque/clique na imagem a qualquer momento que o painel **Posição da imagem**
aparece:

![Painel de posição da imagem](../docs/screenshots/image-panel.png)

| Campo | Significado |
|---|---|
| **Alinhar** | Esquerda / centro / direita — ajusta o campo “Da esquerda” |
| **Largura (%)** | 10–100% da largura da página |
| **Da esquerda (%)** | Distância da margem esquerda; largura + esquerda nunca
  passam de 100% (o campo se ajusta sozinho) |
| **Espaço acima / abaixo (px)** | Respiro antes/depois da imagem |
| **Espaço à direita** | Calculado: o que sobra até 100% |
| **Restaurar** | Volta ao padrão (100%, esquerda, 20px) |
| **X** | Fecha o painel (a posição continua salva) |

As mudanças valem **na hora** no editor, na prévia, no leitor e no EPUB
exportado. Como as medidas são em % da página, a imagem mantém a posição em
qualquer tela.

- **Mover de lugar:** apague e reinsira, ou recorte/cole (Ctrl+X/Ctrl+V) no
  ponto desejado.
- **Excluir a imagem:** selecione-a e aperte/delete no teclado (no celular,
  o botão apagar do teclado virtual com a imagem selecionada).
- Imagens antigas (de antes deste recurso) ganham os valores a partir do
  tamanho que está na tela ao serem selecionadas.

## 6. Painel do livro — capa e dados

Botão **Livro** (no celular) ou coluna da direita:

- **Capa:** toque em “Adicionar capa” para escolher uma imagem (ela é
  redimensionada automaticamente). Toque de novo para trocar. A capa vai
  para o EPUB.
- **Título, autor:** metadados do EPUB.
- **Idioma:** português, português (BR), inglês, espanhol, francês, alemão
  e italiano.
- **Sinopse:** descrição do livro nos metadados do EPUB (até 2.000 caracteres).
- **Backup do projeto / Importar backup:** seção 11.

## 7. Aparência — DPI e tamanho de fonte

Botão **T** no topo (ou a seção *Aparência* no painel do livro):

![Painel Aparência](../docs/screenshots/appearance.png)

| Ajuste | Faixa | Efeito |
|---|---|---|
| **Escala da interface (DPI)** | 80–150% | Aproxima/afasta **tudo** (como a densidade do aparelho) |
| **Fonte do app** | 85–140% | Texto do editor e títulos do capítulo |
| **Fonte da leitura** | 82–135% | Texto da prévia/leitor — sincronizado com os botões **A−/A+** |
| **Fundo do editor** | Claro / Sépia / Preto total | Cor da folha só na escrita (preto = fundo `#000`, letras brancas). Também alternável pelo botão **Fundo** na barra de ferramentas |
| **Som de máquina de escrever** | Liga/desliga | Som sintetizado das teclas ao digitar no editor/título (tecla, espaço, apagar e Enter com sininho) — funciona também no **teclado virtual do celular**, detectado pela digitação (colar texto não toca) |
| **Tipo de máquina** | 4 opções | **Clássica (1920)**, **Silenciosa**, **Elétrica (anos 70)** e **Portátil leve** |
| **Volume do som** | 0–100% | Altura do som das teclas |
| **Textura do papel + opacidade** | 5 opções, 0–100% | Fibra, linho, kraft ou envelhecido **só no editor** — prévia e EPUB ficam limpos |
| **Restaurar padrões** | — | Volta tudo para 100% / desligado / claro |

Cada ajuste tem slider + número e fica **salvo neste aparelho**.

## 8. Prévia — como o capítulo fica impresso

Aba **Prévia** (acima do editor) ou botão **Prévia**:

- Mostra o capítulo com tipografia de livro: capitular, justificação,
  ornamentos e as imagens já na posição escolhida.
- Temas do papel: **Claro, Sépia, Escuro** (botões no topo da prévia).
- Setas **‹ ›** trocam de capítulo sem sair da prévia.
- É a melhor forma de revisar antes de exportar.

## 9. Leitor — leitura em tela cheia

O botão **Prévia** da barra de ações (celular) abre o leitor em tela cheia:

![Leitor com imagem posicionada](../docs/screenshots/reader.png)

- **Índice:** lista de capítulos — toque para ir direto.
- **A− / A+:** aumenta/diminui a fonte da leitura.
- **Temas:** Claro, Sépia ou Escuro (o papel muda, o chrome acompanha).
- **Rodapé:** capítulo atual “x de y”, barra de progresso, **Anterior /
  Próximo** e **Gerar EPUB** (exporta sem sair do leitor).
- **Fechar:** X, tecla `Esc` ou botão voltar do Android.
- No computador, **←/→** trocam de capítulo (fora dos campos de texto).

## 10. Exportar EPUB

Botão **Exportar EPUB** (canto superior direito):

1. O EPUB é gerado **na hora, neste aparelho** (capítulos, capa, metadados,
   imagens já proporcionais à página).
2. A tela de sucesso mostra capítulos, palavras e minutos de leitura.
3. **Baixar EPUB:** no Android, salva direto na pasta **Downloads**; no
   navegador, baixa pelo navegador. O nome do arquivo vem do título do livro.
4. **Continuar escrevendo** fecha a tela.

O EPUB abre em qualquer leitor (Apple Books, Google Play Books, Kindle via
envio, leitores de computador etc.).

## 11. Backup do projeto (.vellum na prática)

No painel do livro:

- **Backup do projeto:** baixa um arquivo JSON com **tudo** — capítulos,
  textos, imagens, capa e dados. É o formato de *edição*, não de leitura.
- **Importar backup:** escolhe o arquivo e o livro entra na biblioteca como
  um livro novo (não sobrescreve o atual), já aberto para continuar.

Use o backup para trocar de aparelho, guardar cópia antes de grandes
rearrumações e para compartilhar o projeto editável. Para *ler* ou vender o
livro, exporte o EPUB (seção 10).

## 12. Importar um EPUB existente

Na Biblioteca, botão **Importar EPUB**:

1. Escolha o arquivo `.epub` (a leitura é feita no aparelho, sem servidor).
2. Título, autor, idioma, sinopse e capa são aproveitados; cada capítulo
   vira um capítulo editável.
3. As imagens são redimensionadas para caber bem no armazenamento.
4. Se o arquivo for inválido ou estiver corrompido, aparece um aviso e nada
   é alterado.

Ótimo para revisar um EPUB já publicado ou continuar um livro antigo.

## 13. Tema do app

O botão **sol/lua** no topo alterna entre **três temas** da interface a cada
toque: **Claro → Noturno (escuro atual) → Noturno OLED (preto puro `#000`) →
Claro…**. O OLED deixa o app inteiro em preto verdadeiro — melhor para
telas OLED (economiza bateria) — mantendo a folha do editor como papel (o
fundo dela é a opção da seção 4). A preferência fica salva. É independente
do tema do papel na prévia/leitor (seção 8/9).

## 14. Resumo rápido

| Quero… | Caminho |
|---|---|
| Novo livro | Biblioteca **+** |
| Novo capítulo | Capítulos **+** |
| Inserir imagem | Barra de ferramentas → Imagem |
| Mudar a posição da imagem | Tocar na imagem → painel de posição |
| Trocar a capa | Livro → tocar na capa |
| Letra maior/menor | Botão **T** → Aparência (ou A−/A+ no leitor) |
| Ver como fica impresso | Aba **Prévia** |
| Ler em tela cheia | Botão **Prévia** (ações) → leitor |
| Gerar o arquivo do livro | **Exportar EPUB** → Baixar EPUB |
| Cópia editável do projeto | Livro → **Backup do projeto** |
| Restaurar uma cópia | Livro → **Importar backup** |
| Continuar um EPUB antigo | Biblioteca → **Importar EPUB** |

## 15. Problemas comuns

- **“O painel da imagem não abre”** — toque **na imagem** (ela ganha um
  contorno dourado). Tocar no texto esconde o painel.
- **“Apaguei sem querer”** — desfazer (↩ ou Ctrl+Z) logo em seguida; para
  livros inteiros/capítulos excluídos, restaure o último backup.
- **“Exportei mas não achei”** — no Android o EPUB vai para
  **Downloads**; procure por “Vellum” na pasta.
- **“Tudo ficou gigante/pequeno”** — botão **T** → *Escala da interface* →
  100% (ou *Restaurar padrões*).
- **“Perdi meus livros”** — se os dados do app foram limpos, o Vellum
  recomeça vazio. Restaure o backup (seção 11) — e faça um novo backup!
- **Sem espaço ao importar imagem gigante** — as imagens são reduzidas
  sozinhas; se persistir, apague imagens não usadas nos capítulos.
