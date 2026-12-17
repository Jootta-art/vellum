/* Vellum Studio — application */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const KEYS = {
    writer: "vellum.writer.v1",
    library: "vellum.library.v1",
    theme: "vellum.theme",
    paper: "vellum.paper",
    scale: "vellum.readerScale",
    appearance: "vellum.appearance.v1",
  };
  const esc = (value = "") =>
    String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const uid = () => "c" + Math.random().toString(36).slice(2, 9);
  const countWords = (text = "") => {
    const cleaned = String(text).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ");
    const m = cleaned.match(/[\wÀ-ÖØ-öø-ÿ'’-]+/g);
    return m ? m.length : 0;
  };
  const wordsOfChapter = (ch) => countWords(ch.html || "");
  const formatNumber = (n) => new Intl.NumberFormat("pt-BR").format(n || 0);

  /* Desempenho: aparelhos fracos ganham .perf-low (CSS desliga blur/animação). */
  const PERF_LOW =
    /[?&]perf=low/.test(location.search) ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
    (navigator.hardwareConcurrency || 8) <= 4 ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (PERF_LOW) document.documentElement.classList.add("perf-low");

  const safeStore = {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch {}
    },
  };

  /* ---------------------------------------------------------------------- */
  /* Theme                                                                   */
  /* ---------------------------------------------------------------------- */
  const themeMeta = $('meta[name="theme-color"]');
  const THEME_ORDER = ["light", "dark", "oled"];
  const THEME_LABELS = { light: "Tema claro", dark: "Tema noturno", oled: "Tema noturno OLED" };
  function applyTheme(theme) {
    if (!THEME_ORDER.includes(theme)) theme = "dark";
    document.documentElement.dataset.theme = theme;
    safeStore.set(KEYS.theme, theme);
    if (themeMeta) themeMeta.content = theme === "light" ? "#f1ece2" : theme === "oled" ? "#000000" : "#0b0a10";
    const btn = $("#themeBtn");
    if (btn) {
      const label = `${THEME_LABELS[theme]} — toque para alternar`;
      btn.setAttribute("aria-label", label);
      btn.title = label;
      btn.classList.toggle("is-oled", theme === "oled");
      const use = btn.querySelector("use");
      if (use) use.setAttribute("href", theme === "light" ? "#i-sun" : "#i-moon");
    }
  }
  const savedTheme = safeStore.get(KEYS.theme);
  applyTheme(savedTheme || "dark");
  $("#themeBtn").addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme;
    applyTheme(THEME_ORDER[(THEME_ORDER.indexOf(cur) + 1) % THEME_ORDER.length]);
  });

  /* ---------------------------------------------------------------------- */
  /* Toasts                                                                  */
  /* ---------------------------------------------------------------------- */
  function toast(message, type = "success") {
    const wrap = $("#toastWrap");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.innerHTML = `<svg class="icon"><use href="#${type === "error" ? "i-alert" : "i-check"}"/></svg><span>${esc(message)}</span>`;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  /* ---------------------------------------------------------------------- */
  /* Reader                                                                  */
  /* ---------------------------------------------------------------------- */
  const reader = {
    open: false,
    book: null,
    index: 0,
    onSave: null,
    opener: null,
  };
  const readerModal = $("#readerModal");
  const readerContent = $("#readerContent");
  const readerScroll = $("#readerScroll");
  const readerToc = $("#readerToc");
  const readerTocList = $("#readerTocList");

  function paperTheme() {
    return safeStore.get(KEYS.paper) || "light";
  }
  function applyPaperTheme(theme, persist = true) {
    $$(".reader-paper").forEach((p) => (p.dataset.paper = theme));
    $$(".chip[data-paper]").forEach((c) => c.classList.toggle("is-active", c.dataset.paper === theme));
    if (persist) safeStore.set(KEYS.paper, theme);
  }
  function applyScale(scale) {
    const clamped = Math.min(1.35, Math.max(0.82, scale));
    document.documentElement.style.setProperty("--reader-scale", clamped.toFixed(2));
    safeStore.set(KEYS.scale, clamped);
    const rr = $("#appearanceReaderRange");
    const rn = $("#appearanceReaderNum");
    if (rr) rr.value = String(Math.round(clamped * 100));
    if (rn) rn.value = String(Math.round(clamped * 100));
    return clamped;
  }
  let readerScale = applyScale(Number(safeStore.get(KEYS.scale)) || 1);
  applyPaperTheme(paperTheme(), false);

  $$(".chip[data-paper]").forEach((chip) => {
    chip.addEventListener("click", () => applyPaperTheme(chip.dataset.paper));
  });
  $("#readerThemeCycle")?.addEventListener("click", () => {
    const order = ["light", "sepia", "dark"];
    const next = order[(order.indexOf(paperTheme()) + 1) % order.length];
    applyPaperTheme(next);
  });
  $("#fontUp").addEventListener("click", () => (readerScale = applyScale(readerScale + 0.08)));
  $("#fontDown").addEventListener("click", () => (readerScale = applyScale(readerScale - 0.08)));

  function chapterNode(title, html) {
    const node = document.createElement("div");
    node.innerHTML =
      '<section class="chapter">' +
      '<header class="chapter-head">' +
      '<hr class="chapter-ornament"/>' +
      '<h1 class="chapter-title"></h1>' +
      "</header>" +
      `<div class="chapter-body">${html || ""}</div>` +
      "</section>";
    $(".chapter-title", node).textContent = title || "Capítulo";
    const firstP = $(".chapter-body > p", node);
    if (firstP) firstP.classList.add("first");
    return node;
  }

  function openReader(book) {
    reader.book = book;
    reader.onSave = book.onSave || null;
    reader.index = Math.min(book.index || 0, Math.max(0, book.chapters.length - 1));
    reader.opener = document.activeElement;
    $("#readerTitle").textContent = book.title || "Livro";
    $("#readerAuthor").textContent = book.author || "Sem autor";
    $("#readerSave span").textContent = "Gerar EPUB";
    readerModal.classList.remove("hidden");
    document.body.classList.add("no-scroll");
    buildReaderToc();
    renderReaderChapter(reader.index);
    applyPaperTheme(paperTheme(), false);
    setTimeout(() => $("#readerClose").focus(), 60);
  }

  function closeReader() {
    readerModal.classList.add("hidden");
    if (!document.querySelector(".modal:not(.hidden)")) document.body.classList.remove("no-scroll");
    readerToc.classList.remove("open");
    $("#readerTocScrim").classList.remove("show");
    reader.open = false;
    if (reader.opener && reader.opener.focus) reader.opener.focus();
  }

  function buildReaderToc() {
    const book = reader.book;
    readerTocList.innerHTML = "";
    (book.chapters || []).forEach((ch, i) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = `<span class="toc-num">${String(i + 1).padStart(2, "0")}</span><span>${esc(ch.title || `Capítulo ${i + 1}`)}</span>`;
      btn.addEventListener("click", () => {
        renderReaderChapter(i);
        readerToc.classList.remove("open");
        $("#readerTocScrim").classList.remove("show");
      });
      li.appendChild(btn);
      readerTocList.appendChild(li);
    });
  }

  function renderReaderChapter(index) {
    const book = reader.book;
    if (!book || !book.chapters || !book.chapters.length) return;
    reader.index = Math.max(0, Math.min(index, book.chapters.length - 1));
    const ch = book.chapters[reader.index];
    readerContent.innerHTML = "";
    readerContent.appendChild(chapterNode(ch.title, ch.html));
    applyPaperTheme(paperTheme(), false);
    $("#readerChapterLabel").textContent = `${reader.index + 1} / ${book.chapters.length}`;
    $("#readerMiniBar").style.width = `${((reader.index + 1) / book.chapters.length) * 100}%`;
    $("#readerPrev").disabled = reader.index === 0;
    $("#readerNext").disabled = reader.index === book.chapters.length - 1;
    $$("#readerTocList button").forEach((b, i) => b.classList.toggle("is-active", i === reader.index));
    readerScroll.scrollTop = 0;
  }

  $("#readerPrev").addEventListener("click", () => renderReaderChapter(reader.index - 1));
  $("#readerNext").addEventListener("click", () => renderReaderChapter(reader.index + 1));
  $("#readerClose").addEventListener("click", closeReader);
  $("#readerClose2").addEventListener("click", closeReader);
  $$("[data-close-reader]").forEach((el) => el.addEventListener("click", closeReader));
  $("#readerTocBtn").addEventListener("click", () => {
    readerToc.classList.add("open");
    $("#readerTocScrim").classList.add("show");
  });
  $("#readerTocScrim").addEventListener("click", () => {
    readerToc.classList.remove("open");
    $("#readerTocScrim").classList.remove("show");
  });
  $("#readerSave").addEventListener("click", () => {
    if (reader.onSave) {
      closeReader();
      reader.onSave();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (readerModal.classList.contains("hidden")) return;
    const tag = (event.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || event.target.isContentEditable) return;
    if (event.key === "Escape") closeReader();
    if (event.key === "ArrowLeft") renderReaderChapter(reader.index - 1);
    if (event.key === "ArrowRight") renderReaderChapter(reader.index + 1);
  });

  /* ---------------------------------------------------------------------- */
  /* Writer                                                                  */
  /* ---------------------------------------------------------------------- */
  const defaultWriter = () => {
    const id = uid();
    return {
      id: uid(),
      meta: { title: "", author: "", language: "pt-BR", description: "" },
      chapters: [{ id, title: "Capítulo 1", html: "" }],
      activeId: id,
      cover: null,
      updatedAt: new Date().toISOString(),
    };
  };

  const writer = { state: null, previewIndex: 0, mode: "write", saveTimer: null };
  let imgPosTarget = null; /* <img> em edição de posição (painel abaixo) */
  const library = { books: [], activeId: null };

  function normalizeBook(stored) {
    if (!stored || typeof stored !== "object") return null;
    if (!stored.id) stored.id = uid();
    if (!Array.isArray(stored.chapters)) stored.chapters = [];
    stored.meta = Object.assign({ title: "", author: "", language: "pt-BR", description: "" }, stored.meta || {});
    stored.chapters.forEach((ch) => {
      if (!ch.id) ch.id = uid();
      if (typeof ch.title !== "string") ch.title = "";
      if (typeof ch.html !== "string") ch.html = "";
    });
    if (stored.chapters.length && !stored.chapters.some((c) => c.id === stored.activeId)) {
      stored.activeId = stored.chapters[0].id;
    }
    if (typeof stored.cover === "undefined") stored.cover = null;
    if (typeof stored.updatedAt !== "string") stored.updatedAt = new Date().toISOString();
    return stored;
  }

  function loadWriter() {
    const lib = safeStore.get(KEYS.library);
    if (lib && Array.isArray(lib.books) && lib.books.length) {
      library.books = lib.books.map(normalizeBook).filter((b) => b && b.chapters.length);
      library.activeId = lib.activeId;
    } else {
      // Migração: livro único da versão anterior vira o primeiro da biblioteca.
      const stored = safeStore.get(KEYS.writer);
      const first =
        stored && Array.isArray(stored.chapters) && stored.chapters.length
          ? normalizeBook(stored)
          : defaultWriter();
      library.books = first ? [first] : [defaultWriter()];
      library.activeId = library.books[0].id;
    }
    if (!library.books.length) {
      const fresh = defaultWriter();
      library.books = [fresh];
      library.activeId = fresh.id;
    }
    if (!library.books.some((b) => b.id === library.activeId)) {
      library.activeId = library.books[0].id;
    }
    writer.state = library.books.find((b) => b.id === library.activeId);
  }
  const activeChapter = () => writer.state.chapters.find((c) => c.id === writer.state.activeId) || writer.state.chapters[0];

  function persistNow() {
    if (writer.state) writer.state.updatedAt = new Date().toISOString();
    const ok = safeStore.set(KEYS.library, { books: library.books, activeId: library.activeId });
    if (!ok) toast("Armazenamento cheio. Exporte um backup do livro.", "error");
    setSaveStatus("saved");
  }
  function touchWriter() {
    setSaveStatus("saving");
    clearTimeout(writer.saveTimer);
    writer.saveTimer = setTimeout(persistNow, PERF_LOW ? 1200 : 600);
  }
  function setSaveStatus(mode) {
    const el = $("#saveStatus");
    el.classList.toggle("is-saving", mode === "saving");
    el.innerHTML = `<span class="status-dot"></span>${mode === "saving" ? "Salvando…" : "Salvo"}`;
  }

  function renderChapterList() {
    const list = $("#chapterList");
    list.innerHTML = writer.state.chapters
      .map(
        (ch, i) => `<li class="chapter-item ${ch.id === writer.state.activeId ? "is-active" : ""}" data-id="${ch.id}" draggable="true">
          <button class="ch-btn" type="button" data-select="${ch.id}">
            <span class="ch-num">${String(i + 1).padStart(2, "0")}</span>
            <span class="ch-body"><span class="ch-name">${esc(ch.title || "Sem título")}</span><span class="ch-words">${formatNumber(wordsOfChapter(ch))} palavras</span></span>
          </button>
          <span class="ch-tools">
            <button class="icon-btn" type="button" data-move="up" data-id="${ch.id}" aria-label="Mover para cima"><svg class="icon"><use href="#i-chevron-up"/></svg></button>
            <button class="icon-btn" type="button" data-move="down" data-id="${ch.id}" aria-label="Mover para baixo"><svg class="icon"><use href="#i-chevron-down"/></svg></button>
            <button class="icon-btn" type="button" data-del="${ch.id}" aria-label="Excluir capítulo"><svg class="icon"><use href="#i-trash"/></svg></button>
          </span>
        </li>`
      )
      .join("");
    $("#bookWordTotal").textContent = `${formatNumber(writer.state.chapters.reduce((sum, c) => sum + wordsOfChapter(c), 0))} palavras`;
  }

  function renderEditor() {
    stopDictationUI(true);
    const ch = activeChapter();
    const idx = writer.state.chapters.indexOf(ch);
    $("#chapterTitleInput").value = ch.title || "";
    const editor = $("#editor");
    editor.innerHTML = normalizeChapterHtml(ch.html || "");
    if (editor.innerHTML !== ch.html) ch.html = editor.innerHTML;
    $("#paperKicker").textContent = `CAPÍTULO ${String(idx + 1).padStart(2, "0")}`;
    $("#crumbChapter").textContent = ch.title || "Sem título";
    updateCounts();
    renderChapterList();
  }

  function updateCounts() {
    const ch = activeChapter();
    const text = $("#editor").textContent || "";
    const words = countWords(text);
    const chars = text.length;
    $("#paperWords").textContent = `${formatNumber(words)} palavras`;
    $("#paperReading").textContent = `${Math.max(1, Math.round(words / 220))} min de leitura`;
    $("#footWords").textContent = `${formatNumber(words)} palavras`;
    $("#footChars").textContent = `${formatNumber(chars)} caracteres`;
    $("#footReading").textContent = `${Math.max(1, Math.round(words / 220))} min`;
    const item = $(`.chapter-item[data-id="${ch.id}"] .ch-words`);
    if (item) item.textContent = `${formatNumber(words)} palavras`;
    $("#bookWordTotal").textContent = `${formatNumber(writer.state.chapters.reduce((sum, c) => sum + (c.id === ch.id ? words : wordsOfChapter(c)), 0))} palavras`;
  }

  function normalizeChapterHtml(html) {
    const holder = document.createElement("div");
    holder.innerHTML = html || "";
    const hasBlocks = holder.querySelector("p, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, pre, figure, table, hr, img");
    if (!hasBlocks) {
      const lines = (holder.textContent || "").split(/\n+/).map((line) => line.trim()).filter(Boolean);
      holder.textContent = "";
      lines.forEach((line) => {
        const p = document.createElement("p");
        p.textContent = line;
        holder.appendChild(p);
      });
      return holder.innerHTML;
    }
    holder.querySelectorAll(":scope > div").forEach((div) => {
      if (div.querySelector("p, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, pre, figure, table, hr, img")) return;
      const p = document.createElement("p");
      p.innerHTML = div.innerHTML;
      div.replaceWith(p);
    });
    holder.querySelectorAll("p").forEach((p) => {
      if (!p.textContent.trim() && !p.querySelector("img")) p.remove();
    });
    holder.querySelectorAll("img.img-pos-selected").forEach((img) => img.classList.remove("img-pos-selected"));
    holder.querySelectorAll("img[data-vw]").forEach((img) => {
      applyImgPos(img, { w: img.dataset.vw, x: img.dataset.vx, mt: img.dataset.vmt, mb: img.dataset.vmb });
    });
    return holder.innerHTML;
  }

  function saveCurrentEditor() {
    const ch = activeChapter();
    if (!ch) return;
    const hadSel = Boolean(imgPosTarget && document.contains(imgPosTarget));
    if (hadSel) imgPosTarget.classList.remove("img-pos-selected");
    ch.html = normalizeChapterHtml($("#editor").innerHTML);
    if (hadSel) imgPosTarget.classList.add("img-pos-selected");
    const title = $("#chapterTitleInput").value.trim();
    ch.title = title || "Sem título";
    $("#crumbChapter").textContent = ch.title;
  }

  try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch {}
  $("#editor").addEventListener("input", () => {
    // Captura leve a cada tecla (sem normalizar o HTML — caro em textos
    // longos); a normalização completa roda na prévia, na troca de
    // capítulo e na exportação, via saveCurrentEditor().
    if (imgPosTarget && !document.contains(imgPosTarget)) clearImgSelection();
    const hadSel = Boolean(imgPosTarget);
    if (hadSel) imgPosTarget.classList.remove("img-pos-selected");
    activeChapter().html = $("#editor").innerHTML;
    if (hadSel && document.contains(imgPosTarget)) imgPosTarget.classList.add("img-pos-selected");
    updateCounts();
    touchWriter();
  });
  $("#editor").addEventListener("paste", () => setTimeout(() => {
    saveCurrentEditor();
    updateCounts();
    touchWriter();
  }, 30));

  $("#chapterTitleInput").addEventListener("input", () => {
    const ch = activeChapter();
    ch.title = $("#chapterTitleInput").value.trim();
    $("#crumbChapter").textContent = ch.title || "Sem título";
    const item = $(`.chapter-item[data-id="${ch.id}"] .ch-name`);
    if (item) item.textContent = ch.title || "Sem título";
    if (writer.mode === "preview") renderWriterPreview();
    touchWriter();
  });

  $("#chapterList").addEventListener("click", (event) => {
    const select = event.target.closest("[data-select]");
    if (select && !event.target.closest(".ch-tools")) {
      selectChapter(select.dataset.select);
      return;
    }
    const del = event.target.closest("[data-del]");
    if (del) {
      event.stopPropagation();
      deleteChapter(del.dataset.del);
      return;
    }
    const move = event.target.closest("[data-move]");
    if (move) {
      event.stopPropagation();
      moveChapter(move.dataset.id, move.dataset.move);
    }
  });

  function selectChapter(id) {
    if (id === writer.state.activeId) return;
    saveCurrentEditor();
    writer.state.activeId = id;
    writer.previewIndex = writer.state.chapters.findIndex((c) => c.id === id);
    renderEditor();
    if (writer.mode === "preview") renderWriterPreview();
    touchWriter();
  }

  function addChapter() {
    saveCurrentEditor();
    const ch = { id: uid(), title: `Capítulo ${writer.state.chapters.length + 1}`, html: "" };
    writer.state.chapters.push(ch);
    writer.state.activeId = ch.id;
    renderEditor();
    touchWriter();
    $("#chapterTitleInput").focus();
    $("#chapterTitleInput").select();
    toast("Capítulo adicionado.");
  }
  $("#addChapterBtn").addEventListener("click", addChapter);

  function deleteChapter(id) {
    if (writer.state.chapters.length === 1) {
      toast("O livro precisa de pelo menos um capítulo.", "error");
      return;
    }
    const ch = writer.state.chapters.find((c) => c.id === id);
    if (!ch) return;
    if (!confirm(`Excluir "${ch.title || "Sem título"}"?`)) return;
    const idx = writer.state.chapters.findIndex((c) => c.id === id);
    writer.state.chapters.splice(idx, 1);
    if (writer.state.activeId === id) {
      writer.state.activeId = writer.state.chapters[Math.max(0, idx - 1)].id;
    }
    renderEditor();
    touchWriter();
    toast("Capítulo excluído.");
  }

  function moveChapter(id, direction) {
    saveCurrentEditor();
    const idx = writer.state.chapters.findIndex((c) => c.id === id);
    const target = direction === "up" ? idx - 1 : idx + 1;
    if (idx < 0 || target < 0 || target >= writer.state.chapters.length) return;
    [writer.state.chapters[idx], writer.state.chapters[target]] = [writer.state.chapters[target], writer.state.chapters[idx]];
    renderEditor();
    touchWriter();
  }

  /* drag to reorder */
  let dragId = null;
  $("#chapterList").addEventListener("dragstart", (event) => {
    const item = event.target.closest(".chapter-item");
    if (!item) return;
    dragId = item.dataset.id;
    item.classList.add("dragging");
    try { event.dataTransfer.setData("text/plain", dragId); } catch {}
  });
  $("#chapterList").addEventListener("dragend", (event) => {
    dragId = null;
    $$(".chapter-item", $("#chapterList")).forEach((el) => el.classList.remove("dragging", "drag-over"));
  });
  $("#chapterList").addEventListener("dragover", (event) => {
    const item = event.target.closest(".chapter-item");
    if (!item || item.dataset.id === dragId) return;
    event.preventDefault();
    $$(".chapter-item", $("#chapterList")).forEach((el) => el.classList.toggle("drag-over", el === item));
  });
  $("#chapterList").addEventListener("drop", (event) => {
    const item = event.target.closest(".chapter-item");
    if (!item || !dragId) return;
    event.preventDefault();
    const from = writer.state.chapters.findIndex((c) => c.id === dragId);
    const to = writer.state.chapters.findIndex((c) => c.id === item.dataset.id);
    if (from < 0 || to < 0 || from === to) return;
    saveCurrentEditor();
    const [moved] = writer.state.chapters.splice(from, 1);
    writer.state.chapters.splice(to, 0, moved);
    renderEditor();
    touchWriter();
    dragId = null;
  });

  /* toolbar */
  $$("#toolbar .tool").forEach((btn) => {
    btn.addEventListener("mousedown", (event) => event.preventDefault());
    btn.addEventListener("click", () => {
      const editor = $("#editor");
      editor.focus();
      const cmd = btn.dataset.cmd;
      const block = btn.dataset.block;
      const align = btn.dataset.align;
      const action = btn.dataset.action;
      if (cmd) {
        if (["bold", "italic", "underline", "strikeThrough"].includes(cmd)) {
          document.execCommand(cmd, false, null);
        } else if (cmd === "removeFormat") {
          document.execCommand("removeFormat", false, null);
        } else {
          document.execCommand(cmd, false, null);
        }
      } else if (block) {
        const current = (document.queryCommandValue("formatBlock") || "").toLowerCase().replace(/[<>]/g, "");
        document.execCommand("formatBlock", false, current === block ? "p" : block);
      } else if (align) {
        document.execCommand(align === "center" ? "justifyCenter" : "justifyLeft", false, null);
      } else if (action === "link") {
        const url = prompt("Endereço do link (https://…)");
        if (url) {
          const safe = /^https?:\/\//i.test(url) ? url : `https://${url}`;
          document.execCommand("createLink", false, safe);
        }
      } else if (action === "image") {
        $("#editorImageInput").click();
      } else if (action === "hr") {
        document.execCommand("insertHorizontalRule", false, null);
      }
      saveCurrentEditor();
      updateCounts();
      touchWriter();
      updateToolbarState();
    });
  });

  function updateToolbarState() {
    $$("#toolbar .tool[data-cmd]").forEach((btn) => {
      const cmd = btn.dataset.cmd;
      let active = false;
      try {
        if (["bold", "italic", "underline", "strikeThrough", "insertUnorderedList", "insertOrderedList"].includes(cmd)) {
          active = document.queryCommandState(cmd);
        }
      } catch {}
      btn.classList.toggle("is-active", active);
    });
  }
  document.addEventListener("selectionchange", () => {
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest("#editor")) {
      updateToolbarState();
    }
  });

  $("#editorImageInput").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, PERF_LOW ? 1100 : 1500, PERF_LOW ? 0.8 : 0.86);
      const editor = $("#editor");
      const beforeImgs = editor.querySelectorAll("img").length;
      editor.focus();
      if (!document.execCommand("insertImage", false, dataUrl)) {
        insertHtmlAtCursor(`<img src="${dataUrl}" alt="">`);
      }
      const inserted = editor.querySelectorAll("img")[beforeImgs];
      if (inserted) selectImage(inserted, { w: 100, x: 0, mt: 20, mb: 20 });
      saveCurrentEditor();
      updateCounts();
      touchWriter();
      toast("Imagem inserida.");
    } catch {
      toast("Não foi possível processar essa imagem.", "error");
    }
  });

  function insertHtmlAtCursor(html) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) {
      $("#editor").insertAdjacentHTML("beforeend", html);
      return;
    }
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const template = document.createElement("template");
    template.innerHTML = html;
    const frag = template.content;
    const last = frag.lastChild;
    range.insertNode(frag);
    if (last) {
      range.setStartAfter(last);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  /* ---------------- posição exata da imagem ----------------
     Valores guardados na própria <img>: data-vw (largura %),
     data-vx (margem esquerda %), data-vmt/data-vmb (espaços px),
     com o style espelhado para prévia/leitor. O epub.js converte
     esses dados (validados) no style do EPUB exportado. */
  const IMG_POS_DEFAULTS = { w: 100, x: 0, mt: 20, mb: 20 };
  const imgPosPanel = $("#imgPosPanel");
  const imgPosFields = {
    w: [$("#imgPosW"), $("#imgPosWRange")],
    x: [$("#imgPosX"), $("#imgPosXRange")],
    mt: [$("#imgPosMt"), $("#imgPosMtRange")],
    mb: [$("#imgPosMb"), $("#imgPosMbRange")],
  };

  function clampImgPos(pos) {
    const w = Math.min(100, Math.max(10, Math.round(Number(pos.w) || 100)));
    const x = Math.min(100 - w, Math.max(0, Math.round(Number(pos.x) || 0)));
    return {
      w,
      x,
      mt: Math.min(300, Math.max(0, Math.round(Number(pos.mt) || 0))),
      mb: Math.min(300, Math.max(0, Math.round(Number(pos.mb) || 0))),
    };
  }

  function readImgPos(img) {
    if (img.dataset.vw !== undefined || img.dataset.mt !== undefined) {
      return clampImgPos({
        w: img.dataset.vw, x: img.dataset.vx,
        mt: img.dataset.vmt, mb: img.dataset.vmb,
      });
    }
    /* imagem antiga (sem posição salva): deriva do que está na tela */
    const holder = img.parentElement && img.parentElement.clientWidth;
    const pageW = holder || $("#editor").clientWidth || 0;
    let w = 100, x = 0;
    if (pageW && img.offsetWidth) {
      w = Math.round((img.offsetWidth / pageW) * 100);
      const r = img.getBoundingClientRect();
      const hr = img.parentElement.getBoundingClientRect();
      x = Math.round(((r.left - hr.left) / (hr.width || pageW)) * 100);
    }
    const cs = getComputedStyle(img);
    const px = (v) => Math.round(parseFloat(v) || 0);
    return clampImgPos({ w, x, mt: px(cs.marginTop), mb: px(cs.marginBottom) });
  }

  function applyImgPos(img, pos) {
    const p = clampImgPos(pos);
    img.dataset.vw = String(p.w);
    img.dataset.vx = String(p.x);
    img.dataset.vmt = String(p.mt);
    img.dataset.vmb = String(p.mb);
    img.classList.add("vellum-img");
    img.style.width = `${p.w}%`;
    img.style.marginLeft = `${p.x}%`;
    img.style.marginRight = "0px";
    img.style.marginTop = `${p.mt}px`;
    img.style.marginBottom = `${p.mb}px`;
    img.style.maxWidth = "none";
    return p;
  }

  function syncImgPosPanel(pos) {
    const p = clampImgPos(pos);
    for (const [key, [num, range]] of Object.entries(imgPosFields)) {
      num.value = String(p[key]);
      range.value = String(p[key]);
      if (key === "x") range.max = String(100 - p.w);
      if (key === "w") imgPosFields.x[0].max = String(100 - p.w);
    }
    $("#imgPosRight").textContent = `${100 - p.w - p.x}%`;
    const mid = (100 - p.w) / 2;
    $$("[data-img-align]").forEach((btn) => {
      const a = btn.dataset.imgAlign;
      const on = a === "left" ? p.x === 0
        : a === "right" ? p.x === 100 - p.w
        : Math.abs(p.x - mid) < 0.51;
      btn.classList.toggle("is-active", on);
    });
  }

  function selectImage(img, pos) {
    if (imgPosTarget && imgPosTarget !== img) imgPosTarget.classList.remove("img-pos-selected");
    imgPosTarget = img;
    img.classList.add("img-pos-selected");
    const p = applyImgPos(img, pos || readImgPos(img));
    imgPosPanel.classList.remove("hidden");
    syncImgPosPanel(p);
  }

  function clearImgSelection() {
    if (imgPosTarget) imgPosTarget.classList.remove("img-pos-selected");
    imgPosTarget = null;
    if (imgPosPanel) imgPosPanel.classList.add("hidden");
  }

  function commitImgPos(event) {
    if (!imgPosTarget || !document.contains(imgPosTarget)) return;
    /* quem vale é o controle mexido (slider ou número); os demais
       valores vêm da imagem, evitando campo defasado vencer */
    const pos = readImgPos(imgPosTarget);
    const target = event && event.target;
    if (target && target.value !== "") {
      for (const [key, pair] of Object.entries(imgPosFields)) {
        if (pair.includes(target)) {
          const v = Number(target.value);
          if (Number.isFinite(v)) pos[key] = v;
        }
      }
    }
    commitImgPosFrom(pos);
  }

  $("#editor").addEventListener("click", (event) => {
    const img = event.target.closest ? event.target.closest("img") : null;
    if (img) selectImage(img);
    else clearImgSelection();
  });

  for (const pair of Object.values(imgPosFields)) {
    for (const input of pair) {
      input.addEventListener("input", commitImgPos);
      input.addEventListener("change", commitImgPos);
    }
  }
  $$("[data-img-align]").forEach((btn) => {
    btn.addEventListener("mousedown", (event) => event.preventDefault());
    btn.addEventListener("click", () => {
      if (!imgPosTarget) return;
      const p = readImgPos(imgPosTarget);
      if (btn.dataset.imgAlign === "left") p.x = 0;
      else if (btn.dataset.imgAlign === "right") p.x = 100 - p.w;
      else p.x = Math.round((100 - p.w) / 2);
      commitImgPosFrom(p);
    });
  });
  function commitImgPosFrom(pos) {
    const p = applyImgPos(imgPosTarget, pos);
    syncImgPosPanel(p);
    saveCurrentEditor();
    touchWriter();
  }
  $("#imgPosReset").addEventListener("click", () => {
    if (imgPosTarget) commitImgPosFrom({ ...IMG_POS_DEFAULTS });
  });
  $("#imgPosClose").addEventListener("click", clearImgSelection);

  /* ---------------- ditado por voz (offline, via ponte Android) ----------------
     O Java usa o SpeechRecognizer do sistema (no aparelho quando há
     suporte; senão o serviço padrão com preferência offline) e devolve
     resultados parciais/finais para cá. O texto entra ao vivo no cursor. */
  const micBtn = $("#micBtn");
  const dictation = { active: false, range: null, prefix: " ", errors: 0, timer: null, support: "online" };

  function dictSetupAnchor() {
    const editor = $("#editor");
    const sel = window.getSelection();
    let range = null;
    if (sel && sel.rangeCount && editor.contains(sel.anchorNode)) {
      range = sel.getRangeAt(0).cloneRange();
    } else {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    if (!range.collapsed) range.collapse(true);
    const pre = document.createRange();
    pre.selectNodeContents(editor);
    try {
      pre.setEnd(range.startContainer, range.startOffset);
    } catch {}
    const before = pre.toString();
    dictation.prefix = !before || /\s$/.test(before) ? "" : " ";
    dictation.range = range;
  }

  function dictRender(text, isFinal) {
    const editor = $("#editor");
    if (!dictation.range || !editor.contains(dictation.range.startContainer)) return false;
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    const sel = window.getSelection();
    editor.focus();
    const range = dictation.range.cloneRange();
    sel.removeAllRanges();
    sel.addRange(range);
    range.deleteContents();
    if (!clean) {
      dictation.range = range.cloneRange();
      return true;
    }
    const node = document.createTextNode(dictation.prefix + clean);
    range.insertNode(node);
    const after = document.createRange();
    after.setStartAfter(node);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    if (isFinal) {
      dictation.range = after.cloneRange();
      dictation.prefix = " ";
    } else {
      const seg = document.createRange();
      seg.setStartBefore(node);
      seg.setEndAfter(node);
      dictation.range = seg;
    }
    return true;
  }

  function dictBridgeStart() {
    if (!window.VellumVoice) return;
    const lang = (writer.state && writer.state.meta && writer.state.meta.language) || "pt-BR";
    try {
      window.VellumVoice.startDictation(lang);
    } catch {}
  }

  function dictScheduleRestart(delay) {
    clearTimeout(dictation.timer);
    dictation.timer = setTimeout(() => {
      if (dictation.active) dictBridgeStart();
    }, delay);
  }

  function stopDictationUI(silent) {
    const was = dictation.active;
    dictation.active = false;
    clearTimeout(dictation.timer);
    if (micBtn) {
      micBtn.classList.remove("is-recording");
      micBtn.setAttribute("aria-pressed", "false");
    }
    if (window.VellumVoice) {
      try {
        window.VellumVoice.stopDictation();
      } catch {}
    }
    if (was && !silent) {
      saveCurrentEditor();
      touchWriter();
    }
  }

  window.VellumDictation = {
    onReady() {
      if (micBtn) micBtn.classList.add("is-recording");
    },
    onPermissionPending() {
      toast("Autorize o microfone para ditar por voz.");
    },
    onPartial(text) {
      if (!dictation.active) return;
      dictation.errors = 0;
      dictRender(text, false);
    },
    onFinal(text) {
      if (!dictation.active) return;
      dictation.errors = 0;
      const clean = String(text || "").trim();
      if (clean && dictRender(clean, true)) {
        saveCurrentEditor();
        updateCounts();
        touchWriter();
      }
      dictScheduleRestart(300);
    },
    onError(code) {
      if (!dictation.active) return;
      const restartable = [6, 7, 8, 10, 11, 14].includes(Number(code));
      dictation.errors += 1;
      if (restartable && dictation.errors <= 5) {
        dictScheduleRestart(400);
        return;
      }
      stopDictationUI(true);
      const msgs = {
        9: "Permissão de microfone negada. Autorize nas configurações do app.",
        12: "Este aparelho não tem reconhecimento de voz para o idioma do livro.",
        13: "Voz offline não disponível para este idioma neste aparelho. Baixe o pacote de voz em Configurações do Android › Entrada de voz, ou use com internet.",
        5: "O reconhecedor de voz falhou neste aparelho.",
      };
      toast(msgs[Number(code)] || "Não reconheci a fala. Tente de novo mais perto do microfone.", "error");
    },
  };

  if (micBtn) {
    micBtn.addEventListener("click", () => {
      if (!window.VellumVoice) {
        toast("Ditado por voz disponível no app Android.", "error");
        return;
      }
      if (dictation.active) {
        stopDictationUI();
        toast("Ditado encerrado.");
        return;
      }
      let info = "";
      try {
        info = String(window.VellumVoice.supportInfo() || "");
      } catch {}
      dictation.support = info.split(":")[0] || "online";
      if (dictation.support === "none") {
        toast("Este aparelho não tem reconhecedor de voz instalado.", "error");
        return;
      }
      dictation.active = true;
      dictation.errors = 0;
      dictSetupAnchor();
      micBtn.classList.add("is-recording");
      micBtn.setAttribute("aria-pressed", "true");
      dictBridgeStart();
      toast(
        dictation.support === "ondevice"
          ? "Ouvindo — reconhecimento no aparelho (offline)…"
          : "Ouvindo… (neste aparelho pode usar internet)"
      );
    });
  }

  /* metadata panel */
  const metaFields = {
    title: $("#metaTitle"),
    author: $("#metaAuthor"),
    language: $("#metaLanguage"),
    description: $("#metaDescription"),
  };
  function renderMeta() {
    metaFields.title.value = writer.state.meta.title || "";
    metaFields.author.value = writer.state.meta.author || "";
    metaFields.language.value = writer.state.meta.language || "pt-BR";
    metaFields.description.value = writer.state.meta.description || "";
    renderCover();
  }
  Object.entries(metaFields).forEach(([key, input]) => {
    input.addEventListener("input", () => {
      writer.state.meta[key] = input.value;
      if (key === "title") {
        const lt = document.querySelector(".lib-book.is-active .lib-title");
        if (lt) lt.textContent = input.value.trim() || "Sem título";
      }
      touchWriter();
    });
    input.addEventListener("change", () => {
      writer.state.meta[key] = input.value;
      if (key === "title" && writer.mode === "preview") renderWriterPreview();
      touchWriter();
    });
  });

  function renderCover() {
    const preview = $("#coverPreview");
    preview.querySelectorAll("img").forEach((img) => img.remove());
    preview.classList.toggle("has-cover", Boolean(writer.state.cover));
    if (writer.state.cover) {
      const img = document.createElement("img");
      img.src = writer.state.cover;
      img.alt = "Capa do livro";
      preview.prepend(img);
    }
  }
  $("#coverDrop").addEventListener("click", () => $("#coverInput").click());
  $("#coverInput").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      writer.state.cover = await compressImage(file, PERF_LOW ? 1000 : 1200, PERF_LOW ? 0.8 : 0.86);
      renderCover();
      touchWriter();
      toast("Capa atualizada.");
    } catch {
      toast("Não foi possível usar essa imagem como capa.", "error");
    }
  });

  const compressImage = (file, maxWidth = 1400, quality = 0.85) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let { width, height } = img;
          if (!width || !height) return reject(new Error("bad image"));
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

  /* ---------------- aparência: DPI/escala, fonte do app e da leitura ----------------
     DPI = zoom da página (WebView/Chrome): aproxima/afasta toda a
     interface como a densidade do aparelho. Fonte = --app-font-scale
     sobre o texto do editor/títulos. Leitura reaproveita applyScale. */
  const APPEARANCE_LIMITS = { dpi: [80, 150], font: [85, 140], soundVol: [0, 100], textureOpacity: [0, 100] };
  const TEXTURE_CHOICES = ["none", "fibra", "linho", "kraft", "pergaminho"];
  const EDITOR_BG_CHOICES = ["claro", "sepia", "preto"];
  const EDITOR_BG_LABELS = { claro: "Claro", sepia: "Sépia", preto: "Preto" };
  const EDITOR_BG_DOTS = { claro: "#fffdf8", sepia: "#f4e8d2", preto: "#000000" };
  const SOUND_KINDS = ["classica", "silenciosa", "eletrica", "portatil"];
  const TW_PROFILES = {
    classica: { freqMul: 1, gainMul: 1, durMul: 1, thumpMul: 1 },
    silenciosa: { freqMul: 0.72, gainMul: 0.42, durMul: 0.8, thumpMul: 0.8 },
    eletrica: { freqMul: 1.35, gainMul: 1.05, durMul: 0.7, thumpMul: 1.25, buzz: true },
    portatil: { freqMul: 1.5, gainMul: 0.62, durMul: 0.6, thumpMul: 1.45 },
  };
  const appearanceState = (() => {
    const raw = safeStore.get(KEYS.appearance) || {};
    const clampPct = (v, [lo, hi], dflt) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt;
    };
    return {
      dpi: clampPct(raw.dpi, APPEARANCE_LIMITS.dpi, 100),
      font: clampPct(raw.font, APPEARANCE_LIMITS.font, 100),
      sound: raw.sound === true,
      soundVol: clampPct(raw.soundVol, APPEARANCE_LIMITS.soundVol, 70),
      soundKind: SOUND_KINDS.includes(raw.soundKind) ? raw.soundKind : "classica",
      texture: TEXTURE_CHOICES.includes(raw.texture) ? raw.texture : "none",
      textureOpacity: clampPct(raw.textureOpacity, APPEARANCE_LIMITS.textureOpacity, 60),
      editorBg: EDITOR_BG_CHOICES.includes(raw.editorBg) ? raw.editorBg : "claro",
    };
  })();

  /* ---- som de máquina de escrever (sintetizado, sem arquivos) ---- */
  let twCtx = null;
  let twGain = null;
  let twNoise = null;
  let twLastPlayedAt = 0;
  function twPlayOnce(kind) {
    const now = performance.now();
    if (now - twLastPlayedAt < 55) return;
    twLastPlayedAt = now;
    playTypewriter(kind);
  }
  function twEnsure() {
    if (!twCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      twCtx = new AC();
      twGain = twCtx.createGain();
      twGain.gain.value = (appearanceState.soundVol / 100) * 0.9;
      twGain.connect(twCtx.destination);
      const len = Math.floor(twCtx.sampleRate * 0.5);
      twNoise = twCtx.createBuffer(1, len, twCtx.sampleRate);
      const d = twNoise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (twCtx.state === "suspended") twCtx.resume();
    return twCtx;
  }
  function twBurst(freq, dur, gain, when, type = "bandpass", q = 1.1) {
    const t = twCtx.currentTime + when;
    const src = twCtx.createBufferSource();
    src.buffer = twNoise;
    src.loop = true;
    const f = twCtx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = twCtx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(twGain);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.05);
  }
  function twThump(freq, dur, gain, when) {
    const t = twCtx.currentTime + when;
    const o = twCtx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.55), t + dur);
    const g = twCtx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(twGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  function playTypewriter(kind) {
    if (!appearanceState.sound) return;
    try {
      if (!twEnsure()) return;
      const r = Math.random();
      const p = TW_PROFILES[appearanceState.soundKind] || TW_PROFILES.classica;
      const F = (v) => v * p.freqMul;
      const G = (v) => v * p.gainMul;
      const D = (v) => v * p.durMul;
      if (kind === "enter") {
        const t = twCtx.currentTime;
        const bell = twCtx.createOscillator();
        bell.type = "sine";
        bell.frequency.value = 1568;
        const bg = twCtx.createGain();
        bg.gain.setValueAtTime(0.10 * p.gainMul, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        bell.connect(bg).connect(twGain);
        bell.start(t);
        bell.stop(t + 0.42);
        twBurst(F(900 + r * 300), D(0.06), G(0.5), 0);
        twBurst(F(2200), D(0.20), G(0.16), 0.09, "bandpass", 4);
        twThump(210 * p.thumpMul, D(0.06), G(0.22), 0);
      } else if (kind === "backspace") {
        twBurst(F(850 + r * 250), D(0.06), G(0.55), 0);
        twThump(135 * p.thumpMul, D(0.05), G(0.20), 0);
      } else if (kind === "space") {
        twBurst(F(420 + r * 90), D(0.09), G(0.5), 0, "bandpass", 0.9);
        twThump(105 * p.thumpMul, D(0.07), G(0.30), 0);
      } else {
        twBurst(F(1500 + r * 1000), D(0.055), G(0.8), 0);
        twThump((180 + r * 50) * p.thumpMul, D(0.045), G(0.17), 0);
        if (p.buzz) {
          const t = twCtx.currentTime;
          const o = twCtx.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = 85 + r * 25;
          const og = twCtx.createGain();
          og.gain.setValueAtTime(0.05 * p.gainMul, t);
          og.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
          o.connect(og).connect(twGain);
          o.start(t);
          o.stop(t + 0.05);
        }
      }
    } catch {}
  }
  function typewriterKeyHandler(event) {
    if (!appearanceState.sound || event.ctrlKey || event.metaKey || event.altKey) return;
    const k = event.key;
    if (k === "Enter") twPlayOnce("enter");
    else if (k === "Backspace") twPlayOnce("backspace");
    else if (k === " ") twPlayOnce("space");
    else if (k && k.length === 1) twPlayOnce("key");
  }

  /* Teclado virtual (celular): o Android não entrega keydown — entrega
     beforeinput/input com inputType. Classificamos e tocamos o som;
     a deduplicação de twPlayOnce evita som dobrado com teclado físico
     (que dispara keydown + beforeinput/input pela mesma tecla). */
  function typewriterInputHandler(event) {
    if (!appearanceState.sound) return;
    const inputType = event.inputType || "";
    const data = typeof event.data === "string" ? event.data : "";
    let kind = null;
    if (inputType === "insertParagraph" || inputType === "insertLineBreak") kind = "enter";
    else if (inputType === "deleteContentBackward" || inputType === "deleteContentForward") kind = "backspace";
    else if (inputType === "insertFromPaste" || inputType === "insertFromDrop") kind = null;
    else if (inputType.startsWith("delete")) kind = "backspace";
    else if (
      inputType === "insertText" ||
      inputType === "insertCompositionText" ||
      inputType === "insertFromComposition" ||
      inputType.startsWith("insert")
    ) {
      kind = data === " " || data.endsWith(" ") ? "space" : "key";
    }
    if (kind) twPlayOnce(kind);
  }
  ["#editor", "#chapterTitleInput"].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener("keydown", typewriterKeyHandler);
    el.addEventListener("beforeinput", typewriterInputHandler);
    el.addEventListener("input", typewriterInputHandler);
  });

  function applyAppearance() {
    document.documentElement.style.setProperty("--app-font-scale", String(appearanceState.font / 100));
    /* zoom é o equivalente web do DPI: escala layout inteiro, sem estourar */
    document.body.style.zoom = String(appearanceState.dpi / 100);
    /* textura e fundo: somente o papel do editor */
    const paper = $("#paper");
    if (paper) {
      paper.dataset.texture = appearanceState.texture;
      paper.dataset.editorBg = appearanceState.editorBg;
      paper.style.setProperty("--texture-opacity", String(appearanceState.textureOpacity / 100));
    }
    const bgLabel = $("#editorBgLabel");
    if (bgLabel) bgLabel.textContent = `Fundo: ${EDITOR_BG_LABELS[appearanceState.editorBg]}`;
    const bgDot = $("#editorBgDot");
    if (bgDot) bgDot.style.background = EDITOR_BG_DOTS[appearanceState.editorBg];
    if (twGain) twGain.gain.value = (appearanceState.soundVol / 100) * 0.9;
    safeStore.set(KEYS.appearance, appearanceState);
    const sync = (numId, rangeId, value) => {
      const num = $(numId);
      const range = $(rangeId);
      if (num) num.value = String(value);
      if (range) range.value = String(value);
    };
    sync("#appearanceDpiNum", "#appearanceDpiRange", appearanceState.dpi);
    sync("#appearanceFontNum", "#appearanceFontRange", appearanceState.font);
    sync("#appearanceSoundVolNum", "#appearanceSoundVolRange", appearanceState.soundVol);
    sync("#appearanceTextureOpacityNum", "#appearanceTextureOpacityRange", appearanceState.textureOpacity);
    const snd = $("#appearanceSound");
    if (snd) snd.checked = appearanceState.sound;
    const tex = $("#appearanceTexture");
    if (tex) tex.value = appearanceState.texture;
    const ebg = $("#appearanceEditorBg");
    if (ebg) ebg.value = appearanceState.editorBg;
    const sk = $("#appearanceSoundKind");
    if (sk) sk.value = appearanceState.soundKind;
    const volRow = $("#appearanceSoundVolRow");
    if (volRow) volRow.classList.toggle("is-disabled", !appearanceState.sound);
    const texRow = $("#appearanceTextureOpacityRow");
    if (texRow) texRow.classList.toggle("is-disabled", appearanceState.texture === "none");
  }

  function bindAppearanceControl(key, numSel, rangeSel) {
    const [lo, hi] = APPEARANCE_LIMITS[key];
    const onInput = (event) => {
      const target = event.target;
      if (!target || target.value === "") return;
      const v = Number(target.value);
      if (!Number.isFinite(v)) return;
      appearanceState[key] = Math.min(hi, Math.max(lo, Math.round(v)));
      applyAppearance();
    };
    $$(`${numSel}, ${rangeSel}`).forEach((el) => {
      el.addEventListener("input", onInput);
      el.addEventListener("change", onInput);
    });
  }
  bindAppearanceControl("dpi", "#appearanceDpiNum", "#appearanceDpiRange");
  bindAppearanceControl("font", "#appearanceFontNum", "#appearanceFontRange");
  bindAppearanceControl("soundVol", "#appearanceSoundVolNum", "#appearanceSoundVolRange");
  bindAppearanceControl("textureOpacity", "#appearanceTextureOpacityNum", "#appearanceTextureOpacityRange");

  $("#appearanceSound").addEventListener("change", (event) => {
    appearanceState.sound = event.target.checked;
    applyAppearance();
    if (appearanceState.sound) playTypewriter("key");
  });
  $("#appearanceTexture").addEventListener("change", (event) => {
    appearanceState.texture = TEXTURE_CHOICES.includes(event.target.value) ? event.target.value : "none";
    applyAppearance();
  });
  $("#appearanceEditorBg").addEventListener("change", (event) => {
    appearanceState.editorBg = EDITOR_BG_CHOICES.includes(event.target.value) ? event.target.value : "claro";
    applyAppearance();
  });
  $("#appearanceSoundKind").addEventListener("change", (event) => {
    appearanceState.soundKind = SOUND_KINDS.includes(event.target.value) ? event.target.value : "classica";
    applyAppearance();
    if (appearanceState.sound) playTypewriter("key");
  });
  /* alterna rápido claro → sépia → preto total na barra de ferramentas */
  $("#editorBgToggle").addEventListener("click", () => {
    const i = EDITOR_BG_CHOICES.indexOf(appearanceState.editorBg);
    appearanceState.editorBg = EDITOR_BG_CHOICES[(i + 1) % EDITOR_BG_CHOICES.length];
    applyAppearance();
  });

  const appearanceReaderInputs = ["#appearanceReaderNum", "#appearanceReaderRange"];
  appearanceReaderInputs.forEach((sel) => {
    $$(sel).forEach((el) => {
      const onInput = (event) => {
        if (!event.target || event.target.value === "") return;
        const v = Number(event.target.value);
        if (Number.isFinite(v)) readerScale = applyScale(v / 100);
      };
      el.addEventListener("input", onInput);
      el.addEventListener("change", onInput);
    });
  });

  $("#appearanceReset").addEventListener("click", () => {
    appearanceState.dpi = 100;
    appearanceState.font = 100;
    appearanceState.sound = false;
    appearanceState.soundVol = 70;
    appearanceState.soundKind = "classica";
    appearanceState.texture = "none";
    appearanceState.textureOpacity = 60;
    appearanceState.editorBg = "claro";
    applyAppearance();
    readerScale = applyScale(1);
    toast("Aparência restaurada.");
  });

  $("#appearanceBtn").addEventListener("click", () => {
    const panel = $("#metaPanel");
    if (window.innerWidth <= 1279) openDrawer(panel);
    else panel.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => {
      const r = $("#appearanceDpiRange");
      if (r) r.focus({ preventScroll: true });
    }, 120);
  });

  applyAppearance();
  applyScale(readerScale);

  /* modes */
  function setMode(mode) {
    writer.mode = mode;
    $("#modeWrite").classList.toggle("is-active", mode === "write");
    $("#modePreview").classList.toggle("is-active", mode === "preview");
    $("#editorStage").classList.toggle("hidden", mode === "preview");
    $("#toolbar").classList.toggle("hidden", mode === "preview");
    if (mode === "preview") { clearImgSelection(); stopDictationUI(true); }
    $("#previewStage").classList.toggle("hidden", mode !== "preview");
    if (mode === "preview") {
      saveCurrentEditor();
      renderWriterPreview();
    }
  }
  $("#modeWrite").addEventListener("click", () => setMode("write"));
  $("#modePreview").addEventListener("click", () => setMode("preview"));

  function renderWriterPreview() {
    const chapters = writer.state.chapters;
    const idx = Math.max(0, Math.min(writer.previewIndex, chapters.length - 1));
    writer.previewIndex = idx;
    const ch = chapters[idx];
    const paper = $("#writerPreview");
    paper.innerHTML = "";
    paper.appendChild(chapterNode(ch.title || `Capítulo ${idx + 1}`, ch.html));
    applyPaperTheme(paperTheme(), false);
    $("#prevChapterBtn").disabled = idx === 0;
    $("#nextChapterBtn").disabled = idx === chapters.length - 1;
  }
  $("#prevChapterBtn").addEventListener("click", () => {
    writer.previewIndex = Math.max(0, writer.previewIndex - 1);
    renderWriterPreview();
  });
  $("#nextChapterBtn").addEventListener("click", () => {
    writer.previewIndex = Math.min(writer.state.chapters.length - 1, writer.previewIndex + 1);
    renderWriterPreview();
  });

  $("#previewBookBtn").addEventListener("click", () => {
    saveCurrentEditor();
    const { meta, chapters } = writer.state;
    openReader({
      title: meta.title || "Livro sem título",
      author: meta.author || "",
      chapters,
      index: writer.state.chapters.indexOf(activeChapter()),
      onSave: exportWriter,
    });
  });

  /* drawers */
  function closeDrawers() {
    $("#chaptersPanel").classList.remove("open");
    $("#metaPanel").classList.remove("open");
    $("#libraryPanel")?.classList.remove("open");
    $("#drawerScrim").classList.remove("show");
    document.body.classList.remove("no-scroll");
  }
  function openDrawer(panel) {
    closeDrawers();
    panel.classList.add("open");
    $("#drawerScrim").classList.add("show");
    document.body.classList.add("no-scroll");
  }
  $("#openChaptersBtn").addEventListener("click", () => openDrawer($("#chaptersPanel")));
  $("#openMetaBtn").addEventListener("click", () => openDrawer($("#metaPanel")));
  $("#drawerScrim").addEventListener("click", closeDrawers);
  $("#closeMetaBtn").addEventListener("click", closeDrawers);
  $("#closeChaptersBtn").addEventListener("click", closeDrawers);

  /* export / backup / import */
  async function exportWriter() {
    saveCurrentEditor();
    persistNow();
    const chapters = writer.state.chapters.filter((ch) => (ch.html || "").trim() || (ch.title || "").trim());
    const totalWords = chapters.reduce((sum, ch) => sum + wordsOfChapter(ch), 0);
    if (!chapters.length || totalWords === 0 && !chapters.some((ch) => ch.html.includes("<img"))) {
      toast("Escreva algo antes de exportar.", "error");
      return false;
    }
    const btn = $("#exportBtn");
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span>Gerando…</span><svg class="icon"><use href="#i-refresh"/></svg>';
    try {
      const meta = {
        title: writer.state.meta.title || "Livro sem título",
        author: writer.state.meta.author || "",
        language: (writer.state.meta.language || "pt-BR").replace("_", "-"),
        description: writer.state.meta.description || "",
      };
      const bookChapters = chapters.map((ch) => ({
        title: ch.title || "Capítulo",
        html: normalizeChapterHtml(ch.html || ""),
      }));
      const blob = await window.VellumEpub.build(meta, bookChapters, writer.state.cover || null);
      showExport(blob, meta, bookChapters.length, totalWords);
      toast("EPUB gerado com sucesso.");
      return true;
    } catch (error) {
      toast(error.message, "error");
      return false;
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  }
  $("#exportBtn").addEventListener("click", exportWriter);

  let exportBlob = null;
  let exportUrl = null;
  let exportFilename = "livro.epub";

  /* Salva um blob: ponte nativa no APK; download normal no navegador. */
  async function saveBlob(blob, filename, mime) {
    if (window.VellumApp && typeof window.VellumApp.saveFile === "function") {
      const buf = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      const CHUNK = 0x8000;
      for (let i = 0; i < buf.length; i += CHUNK) {
        binary += String.fromCharCode(...buf.subarray(i, i + CHUNK));
      }
      window.VellumApp.saveFile(btoa(binary), filename, mime || blob.type || "application/octet-stream");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function showExport(blob, meta, nChapters, words) {
    exportBlob = blob;
    exportFilename = `${window.VellumEpub.slugify(meta.title)}.epub`;
    if (exportUrl) URL.revokeObjectURL(exportUrl);
    exportUrl = URL.createObjectURL(blob);
    const link = $("#exportDownload");
    link.href = exportUrl;
    link.download = exportFilename;
    $("#exportSummary").textContent = `“${meta.title || "Seu livro"}” está pronto para leitores.`;
    $("#exportStats").innerHTML = `
      <span><strong>${formatNumber(nChapters || 0)}</strong>capítulos</span>
      <span><strong>${formatNumber(words || 0)}</strong>palavras</span>
      <span><strong>${formatNumber(Math.max(1, Math.round((words || 0) / 220)))}</strong>min de leitura</span>`;
    $("#exportModal").classList.remove("hidden");
    document.body.classList.add("no-scroll");
  }
  $("#exportDownload").addEventListener("click", (event) => {
    if (window.VellumApp && typeof window.VellumApp.saveFile === "function" && exportBlob) {
      event.preventDefault();
      saveBlob(exportBlob, exportFilename, "application/epub+zip");
    }
  });
  function closeExport() {
    $("#exportModal").classList.add("hidden");
    document.body.classList.remove("no-scroll");
  }
  $("#exportContinue").addEventListener("click", closeExport);
  $$("[data-close-export]").forEach((el) => el.addEventListener("click", closeExport));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("#exportModal").classList.contains("hidden")) closeExport();
  });

  $("#backupBtn").addEventListener("click", () => {
    saveCurrentEditor();
    const data = JSON.stringify({ format: "vellum-backup", version: 1, savedAt: new Date().toISOString(), ...writer.state }, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const filename = `${window.VellumEpub.slugify(writer.state.meta.title || "vellum")}-backup.json`;
    saveBlob(blob, filename, "application/json");
    toast("Backup do projeto baixado.");
  });
  $("#importBtn").addEventListener("click", () => $("#importInput").click());
  $("#importInput").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const readerFile = new FileReader();
    readerFile.onload = () => {
      try {
        const data = JSON.parse(readerFile.result);
        if (!data || !Array.isArray(data.chapters) || !data.chapters.length) throw new Error("invalid");
        const chapters = data.chapters.map((ch) => ({ id: ch.id || uid(), title: String(ch.title || "Sem título"), html: String(ch.html || "") }));
        const book = normalizeBook({
          meta: Object.assign({ title: "", author: "", language: "pt-BR", description: "" }, data.meta || {}),
          chapters,
          activeId: chapters[0].id,
          cover: typeof data.cover === "string" ? data.cover : null,
        });
        saveCurrentEditor();
        library.books.push(book);
        library.activeId = book.id;
        writer.state = book;
        writer.previewIndex = 0;
        renderAllWriter();
        persistNow();
        toast("Backup importado para a biblioteca.");
      } catch {
        toast("Arquivo de backup inválido.", "error");
      }
    };
    readerFile.readAsText(file);
  });

  $("#newBookBtn").addEventListener("click", createBook);

  /* importar EPUB (lido no aparelho, sem servidor) */
  function mapLanguage(lang) {
    const l = String(lang || "").toLowerCase();
    if (l === "pt") return "pt";
    if (l.startsWith("pt")) return "pt-BR";
    if (l.startsWith("en")) return "en";
    if (l.startsWith("es")) return "es";
    if (l.startsWith("fr")) return "fr";
    if (l.startsWith("de")) return "de";
    if (l.startsWith("it")) return "it";
    return "pt-BR";
  }
  $("#importEpubBtn").addEventListener("click", () => $("#importEpubInput").click());
  $("#importEpubInput").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const btn = $("#importEpubBtn");
    const label = btn.querySelector("span");
    const prevLabel = label ? label.textContent : "";
    btn.disabled = true;
    if (label) label.textContent = "Importando…";
    try {
      const data = await window.VellumEpub.import(file);
      const book = normalizeBook({
        meta: {
          title: data.meta.title || file.name.replace(/\.epub$/i, ""),
          author: data.meta.author || "",
          language: mapLanguage(data.meta.language),
          description: data.meta.description || "",
        },
        chapters: data.chapters.map((ch) => ({ id: uid(), title: ch.title, html: ch.html })),
        cover: data.cover || null,
      });
      saveCurrentEditor();
      library.books.push(book);
      library.activeId = book.id;
      writer.state = book;
      writer.previewIndex = 0;
      renderAllWriter();
      persistNow();
      closeDrawers();
      toast(`EPUB importado: ${book.chapters.length} capítulos.`);
    } catch (error) {
      toast(error.message || "Não foi possível importar este EPUB.", "error");
    } finally {
      btn.disabled = false;
      if (label) label.textContent = prevLabel;
    }
  });

  /* ---------------------------------------------------------------------- */
  /* Biblioteca de livros                                                     */
  /* ---------------------------------------------------------------------- */
  function bookWords(book) {
    return (book.chapters || []).reduce((sum, c) => sum + wordsOfChapter(c), 0);
  }

  function renderLibrary() {
    const list = $("#libraryList");
    if (!list) return;
    const sorted = [...library.books].sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );
    $("#libraryCount").textContent =
      library.books.length === 1 ? "1 livro" : `${library.books.length} livros`;
    list.innerHTML = sorted
      .map((book) => {
        const title = ((book.meta && book.meta.title) || "").trim() || "Sem título";
        const author = ((book.meta && book.meta.author) || "").trim();
        const thumb = book.cover
          ? `<img class="lib-thumb" src="${book.cover}" alt=""/>`
          : `<span class="lib-thumb lib-thumb-initial">${esc(title.charAt(0).toUpperCase())}</span>`;
        return `<li class="lib-book ${book.id === library.activeId ? "is-active" : ""}">
          <button class="lib-open" type="button" data-open-book="${book.id}" title="${esc(title)}">
            ${thumb}
            <span class="lib-meta">
              <span class="lib-title">${esc(title)}</span>
              <span class="lib-sub">${author ? `${esc(author)} · ` : ""}${(book.chapters || []).length} cap. · ${formatNumber(bookWords(book))} palavras</span>
            </span>
          </button>
          <button class="icon-btn lib-del" type="button" data-del-book="${book.id}" aria-label="Excluir livro"><svg class="icon"><use href="#i-trash"/></svg></button>
        </li>`;
      })
      .join("");
  }

  function switchBook(id) {
    if (!library.books.some((b) => b.id === id)) return;
    if (id === library.activeId) {
      closeDrawers();
      return;
    }
    saveCurrentEditor();
    library.activeId = id;
    writer.state = library.books.find((b) => b.id === id);
    writer.previewIndex = 0;
    persistNow();
    renderAllWriter();
    closeDrawers();
  }

  function createBook() {
    saveCurrentEditor();
    const book = defaultWriter();
    library.books.push(book);
    library.activeId = book.id;
    writer.state = book;
    writer.previewIndex = 0;
    persistNow();
    renderAllWriter();
    closeDrawers();
    toast("Novo livro criado.");
    $("#metaTitle")?.focus();
  }

  function deleteBook(id) {
    const book = library.books.find((b) => b.id === id);
    if (!book) return;
    const title = ((book.meta && book.meta.title) || "").trim() || "Sem título";
    if (!confirm(`Excluir "${title}"? Esta ação não pode ser desfeita.`)) return;
    library.books = library.books.filter((b) => b.id !== id);
    if (!library.books.length) {
      const fresh = defaultWriter();
      library.books = [fresh];
      library.activeId = fresh.id;
    } else if (library.activeId === id) {
      library.activeId = library.books[0].id;
    }
    writer.state = library.books.find((b) => b.id === library.activeId);
    writer.previewIndex = 0;
    persistNow();
    renderAllWriter();
    toast("Livro excluído.");
  }

  $("#libraryList").addEventListener("click", (event) => {
    const del = event.target.closest("[data-del-book]");
    if (del) {
      deleteBook(del.dataset.delBook);
      return;
    }
    const open = event.target.closest("[data-open-book]");
    if (open) switchBook(open.dataset.openBook);
  });
  $("#libraryNewBtn").addEventListener("click", createBook);
  $("#openLibraryBtn").addEventListener("click", () => openDrawer($("#libraryPanel")));
  $("#closeLibraryBtn").addEventListener("click", closeDrawers);

  function renderAllWriter() {
    renderLibrary();
    renderMeta();
    renderEditor();
    if (writer.mode === "preview") renderWriterPreview();
  }

  /* ---------------------------------------------------------------------- */
  /* Boot                                                                    */
  /* ---------------------------------------------------------------------- */
  loadWriter();
  renderAllWriter();

  window.addEventListener("beforeunload", () => {
    try {
      persistNow();
    } catch {}
  });

  /* expose a tiny debug surface, handy for tests */
  window.Vellum = { openReader, writer: () => writer.state };
})();
