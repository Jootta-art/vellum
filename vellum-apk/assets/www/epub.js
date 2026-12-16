/* Vellum — gerador de EPUB 100% no cliente (offline, sem servidor).
   Espelha core/epubgen.py: mesma estrutura de arquivos, CSS e tipografia. */
(() => {
  "use strict";

  const encoder = new TextEncoder();
  const bytes = (s) => encoder.encode(s);

  /* ---------------- utilidades ---------------- */

  function escXml(s = "") {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function slugify(value, fallback = "livro") {
    const v = (value || "")
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/[\s_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/-{2,}/g, "-")
      .slice(0, 70);
    return v || fallback;
  }

  function decodeDataUrl(dataUrl) {
    const m = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(dataUrl || "");
    if (!m) return null;
    const mime = m[1] || "application/octet-stream";
    if (m[2]) {
      const bin = atob(m[3].replace(/\s/g, ""));
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return { mime, data: out };
    }
    return { mime, data: bytes(decodeURIComponent(m[3])) };
  }

  function extForMime(mime = "") {
    const m = mime.toLowerCase();
    if (m.includes("png")) return "png";
    if (m.includes("gif")) return "gif";
    if (m.includes("webp")) return "webp";
    if (m.includes("svg")) return "svg";
    return "jpg";
  }

  function mimeForExt(ext) {
    return {
      png: "image/png",
      gif: "image/gif",
      webp: "image/webp",
      svg: "image/svg+xml",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
    }[ext] || "image/jpeg";
  }

  /* ---------------- CRC32 + ZIP (somente armazenado) ---------------- */

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(data) {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
      crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zipStored(entries) {
    const chunks = [];
    const central = [];
    let offset = 0;
    const now = new Date();
    const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
    const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

    for (const entry of entries) {
      const nameBytes = bytes(entry.name);
      const data = entry.data;
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true);
      lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true);
      lh.setUint32(22, data.length, true);
      lh.setUint16(26, nameBytes.length, true);
      lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), nameBytes, data);

      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true);
      ch.setUint16(14, dosDate, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true);
      ch.setUint16(28, nameBytes.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nameBytes);

      offset += 30 + nameBytes.length + data.length;
    }

    const centralStart = offset;
    let centralSize = 0;
    for (const c of central) {
      chunks.push(c);
      centralSize += c.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, centralStart, true);
    chunks.push(new Uint8Array(end.buffer));
    return new Blob(chunks, { type: "application/epub+zip" });
  }

  /* ---------------- sanitização de capítulos ---------------- */

  const ALLOWED = new Set([
    "p", "div", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6",
    "strong", "b", "em", "i", "u", "s", "strike", "del", "ins",
    "sub", "sup", "blockquote", "ul", "ol", "li", "a", "img",
    "figure", "figcaption", "table", "thead", "tbody", "tfoot",
    "tr", "td", "th", "span", "small", "big", "center", "section",
    "article", "code", "pre", "q", "cite", "dl", "dt", "dd",
  ]);
  const DROP = new Set([
    "script", "style", "iframe", "object", "embed", "link", "meta",
    "title", "head", "nav", "svg", "form", "input", "button", "video",
    "audio", "source", "map", "area", "noscript",
  ]);
  const BLOCK = new Set([
    "p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote",
    "ul", "ol", "li", "figure", "figcaption", "table", "thead",
    "tbody", "tfoot", "tr", "td", "th", "pre", "section", "article",
    "dl", "dt", "dd", "hr",
  ]);
  const KEEP_ATTRS = {
    a: ["href", "title"],
    img: ["src", "alt", "title", "class", "data-vw", "data-vx", "data-vmt", "data-vmb"],
    figure: ["class"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan"],
    ol: ["start"],
  };

  /* Posição exata da imagem (definida no editor): valida os valores e
     devolve o style seguro para o EPUB. Sem dados, tenta recuperar de
     um style já existente (EPUB importado). */
  function imgPosStyle(el, rawStyle) {
    const num = (v, d) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : d;
    };
    let w = num(el.getAttribute("data-vw"), NaN);
    let x = num(el.getAttribute("data-vx"), 0);
    let mt = num(el.getAttribute("data-vmt"), NaN);
    let mb = num(el.getAttribute("data-vmb"), NaN);
    const hasData = [w, mt, mb].some((n) => Number.isFinite(n));
    if (!hasData && rawStyle) {
      const grab = (prop, unit) => {
        const m = new RegExp(prop + "\\s*:\\s*([0-9.]+)\\s*(" + unit + ")").exec(rawStyle);
        return m ? Number(m[1]) : NaN;
      };
      w = grab("width", "%");
      x = grab("margin-left", "%");
      mt = grab("margin-top", "px");
      mb = grab("margin-bottom", "px");
      if (!Number.isFinite(mt)) { const e = grab("margin-top", "em"); if (Number.isFinite(e)) mt = e * 16; }
      if (!Number.isFinite(mb)) { const e = grab("margin-bottom", "em"); if (Number.isFinite(e)) mb = e * 16; }
      if (![w, mt, mb].some((n) => Number.isFinite(n))) return null;
    }
    w = Math.min(100, Math.max(10, Math.round(Number.isFinite(w) ? w : 100)));
    x = Math.min(100 - w, Math.max(0, Math.round(Number.isFinite(x) ? x : 0)));
    mt = Math.min(300, Math.max(0, Math.round(Number.isFinite(mt) ? mt : 20)));
    mb = Math.min(300, Math.max(0, Math.round(Number.isFinite(mb) ? mb : 20)));
    el.setAttribute("data-vw", String(w));
    el.setAttribute("data-vx", String(x));
    el.setAttribute("data-vmt", String(mt));
    el.setAttribute("data-vmb", String(mb));
    return (
      `width:${w}%;margin-left:${x}%;margin-right:0;` +
      `margin-top:${mt}px;margin-bottom:${mb}px;max-width:none;`
    );
  }

  function sanitizeChapterHtml(html, takeImage) {
    let source = html || "";
    if (!/<[a-z][\s\S]*>/i.test(source)) {
      source = source
        .split(/\n{2,}|\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => `<p>${escXml(l)}</p>`)
        .join("");
    }
    const doc = new DOMParser().parseFromString(`<body>${source}</body>`, "text/html");
    const body = doc.body;
    for (const el of [...body.querySelectorAll("*")]) {
      const tag = el.tagName.toLowerCase();
      if (DROP.has(tag)) {
        el.remove();
      } else if (!ALLOWED.has(tag)) {
        el.replaceWith(...el.childNodes);
      }
    }
    for (const div of [...body.querySelectorAll("div")]) {
      const hasBlockChild = [...div.children].some((c) => BLOCK.has(c.tagName.toLowerCase()));
      if (!hasBlockChild) div.tagName === "DIV" && (div.outerHTML = div.outerHTML.replace(/^<div/, "<p").replace(/<\/div>$/, "</p>"));
    }
    for (const el of body.querySelectorAll("*")) {
      const tag = el.tagName.toLowerCase();
      const keep = KEEP_ATTRS[tag] || [];
      const rawStyle = tag === "img" ? el.getAttribute("style") || "" : "";
      for (const attr of [...el.attributes]) {
        if (!keep.includes(attr.name.toLowerCase())) el.removeAttribute(attr.name);
      }
      if (tag === "figure") {
        const cls = (el.getAttribute("class") || "").split(/\s+/).filter((c) => c === "illus");
        if (cls.length) el.setAttribute("class", cls.join(" "));
        else el.removeAttribute("class");
      }
      if (tag === "a") {
        const href = el.getAttribute("href") || "";
        if (/^\s*javascript:/i.test(href)) el.removeAttribute("href");
      }
      if (tag === "img") {
        const posStyle = imgPosStyle(el, rawStyle);
        if (posStyle) {
          el.setAttribute("style", posStyle);
          el.setAttribute("class", "vellum-img");
        } else {
          const cls = (el.getAttribute("class") || "").split(/\s+/).filter((c) => c === "vellum-img");
          if (cls.length) el.setAttribute("class", "vellum-img");
          else el.removeAttribute("class");
        }
        const src = el.getAttribute("src") || "";
        if (src.startsWith("data:")) {
          const decoded = decodeDataUrl(src);
          if (decoded) {
            const stored = takeImage(decoded.data, decoded.mime);
            el.setAttribute("src", `assets/${stored}`);
          } else {
            el.removeAttribute("src");
          }
        }
      }
    }
    for (const p of [...body.querySelectorAll("p")]) {
      if (!p.textContent.trim() && !p.querySelector("img")) p.remove();
    }
    let out = body.innerHTML;
    out = out.replace(/<(br|hr|img)((?:[^>"']|"[^"]*"|'[^']*')*?)\s*\/?>/gi, "<$1$2/>");
    return out;
  }

  /* ---------------- fragmentos XHTML (espelho de epubgen.py) ---------------- */

  function renderChapterFragment(title, body) {
    const titleHtml = escXml(title || "Capítulo");
    const marked = (body || "").replace(/<p(\s[^>]*)?>/, '<p class="first"$1>');
    return (
      '<section class="chapter">' +
      '<header class="chapter-head">' +
      '<hr class="chapter-ornament"/>' +
      `<h1 class="chapter-title">${titleHtml}</h1>` +
      "</header>" +
      marked +
      "</section>"
    );
  }

  function chapterDocument(title, body, lang) {
    const fragment = renderChapterFragment(title, body).replace(/src="assets\//g, 'src="../assets/');
    return (
      '<?xml version="1.0" encoding="utf-8"?>\n' +
      "<!DOCTYPE html>\n" +
      `<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escXml(lang)}" lang="${escXml(lang)}">\n` +
      "<head>\n" +
      '<meta charset="utf-8"/>\n' +
      `<title>${escXml(title)}</title>\n` +
      '<link rel="stylesheet" type="text/css" href="../styles/book.css"/>\n' +
      "</head>\n<body>\n" +
      `${fragment}\n` +
      "</body>\n</html>"
    );
  }

  function titlePage(meta, lang) {
    const title = escXml(meta.title || "Livro");
    const author = escXml(meta.author || "");
    return (
      '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n' +
      `<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escXml(lang)}">\n` +
      `<head><meta charset="utf-8"/><title>${title}</title>` +
      '<link rel="stylesheet" type="text/css" href="styles/book.css"/></head>\n' +
      '<body><section class="titlepage">' +
      `<h1>${title}</h1>` +
      '<div class="tp-rule"></div>' +
      (author ? `<p class="tp-author">${author}</p>` : "") +
      '<p class="tp-pub">Vellum Studio</p>' +
      "</section></body></html>"
    );
  }

  function coverPage(imageHref) {
    return (
      '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n' +
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"/>' +
      "<title>Capa</title>" +
      '<link rel="stylesheet" type="text/css" href="styles/book.css"/></head>' +
      "<body>" +
      `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 1200 1800" preserveAspectRatio="xMidYMid meet">` +
      `<image width="1200" height="1800" href="${escXml(imageHref)}"/>` +
      "</svg></body></html>"
    );
  }

  function navDocument(meta, chapters, lang) {
    const items = chapters
      .map((c, i) => `    <li><a href="text/ch${String(i + 1).padStart(3, "0")}.xhtml">${escXml(c.title)}</a></li>`)
      .join("\n");
    return (
      '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n' +
      `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escXml(lang)}" lang="${escXml(lang)}">\n` +
      '<head><meta charset="utf-8"/><title>Índice</title>' +
      '<link rel="stylesheet" type="text/css" href="styles/book.css"/></head>\n' +
      '<body><nav epub:type="toc"><h1>Índice</h1><ol>\n' +
      `${items}\n` +
      "</ol></nav></body></html>"
    );
  }

  function ncxDocument(meta, chapters, uid) {
    const points = chapters
      .map(
        (c, i) =>
          `  <navPoint id="np${i + 1}" playOrder="${i + 1}">` +
          `<navLabel><text>${escXml(c.title)}</text></navLabel>` +
          `<content src="text/ch${String(i + 1).padStart(3, "0")}.xhtml"/>` +
          "</navPoint>"
      )
      .join("\n");
    return (
      '<?xml version="1.0" encoding="utf-8"?>\n' +
      '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">\n' +
      "<head>" +
      `<meta name="dtb:uid" content="${escXml(uid)}"/>` +
      '<meta name="dtb:depth" content="1"/>' +
      '<meta name="dtb:totalPageCount" content="0"/>' +
      '<meta name="dtb:maxPageNumber" content="0"/>' +
      "</head>\n" +
      `<docTitle><text>${escXml(meta.title || "Livro sem título")}</text></docTitle>\n` +
      `<navMap>\n${points}\n</navMap>\n</ncx>`
    );
  }

  /* ---------------- capa gerada em canvas ---------------- */

  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const word of words) {
      const trial = current ? `${current} ${word}` : word;
      if (ctx.measureText(trial).width <= maxWidth || !current) {
        current = trial;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  async function generateCover(meta) {
    const W = 1200;
    const H = 1800;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#f6eedf";
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, H * 0.32, 120, W / 2, H * 0.32, 1100);
    glow.addColorStop(0, "rgba(255,250,238,0.85)");
    glow.addColorStop(1, "rgba(222,204,173,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "#966c36";
    ctx.lineWidth = 3;
    ctx.strokeRect(64, 64, W - 128, H - 128);
    ctx.strokeStyle = "#c7b08a";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(84, 84, W - 168, H - 168);

    ctx.textAlign = "center";
    ctx.fillStyle = "#251e16";
    let size = 96;
    const title = meta.title || "Livro sem título";
    let lines = [];
    do {
      ctx.font = `600 ${size}px Georgia, "Times New Roman", serif`;
      lines = wrapLines(ctx, title, 880);
      if (lines.length > 5) size -= 8;
    } while (lines.length > 5 && size > 40);
    let y = 620;
    ctx.textBaseline = "middle";
    for (const line of lines) {
      ctx.fillText(line, W / 2, y);
      y += size * 1.25;
    }

    const ruleY = y + 36;
    ctx.strokeStyle = "#966c36";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 90, ruleY);
    ctx.lineTo(W / 2 + 90, ruleY);
    ctx.stroke();

    const author = (meta.author || "").trim();
    if (author) {
      ctx.fillStyle = "#7e6f58";
      ctx.font = "500 34px Georgia, serif";
      try {
        ctx.letterSpacing = "10px";
      } catch (e) {
        /* letterSpacing não suportado: desenha normal */
      }
      ctx.fillText(author.toUpperCase(), W / 2, H - 300);
      try {
        ctx.letterSpacing = "0px";
      } catch (e) { /* noop */ }
    }

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return new Uint8Array(await blob.arrayBuffer());
  }

  /* ---------------- construção do EPUB ---------------- */

  async function fetchFont(path) {
    try {
      const res = await fetch(path);
      if (!res.ok) return null;
      return new Uint8Array(await res.arrayBuffer());
    } catch (e) {
      return null;
    }
  }

  async function buildEpubBlob(meta, chapters, coverDataUrl) {
    const lang = (meta.language || "pt-BR").replace("_", "-");
    const uid = `urn:uuid:${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`}`;
    const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const today = modified.slice(0, 10);

    const imageEntries = [];
    let imgCounter = 0;
    const takeImage = (data, mime) => {
      const ext = extForMime(mime);
      imgCounter += 1;
      const name = `imagem-${imgCounter}.${ext}`;
      imageEntries.push({ name: `assets/${name}`, data, mime: mimeForExt(ext) });
      return name;
    };

    const prepared = chapters.map((ch, i) => ({
      title: (ch.title || `Capítulo ${i + 1}`).trim(),
      body: sanitizeChapterHtml(ch.html || "", takeImage),
    }));

    let coverEntry = null;
    if (coverDataUrl) {
      const decoded = decodeDataUrl(coverDataUrl);
      if (decoded) {
        const ext = extForMime(decoded.mime);
        coverEntry = { file: `cover.${ext}`, data: decoded.data, mime: mimeForExt(ext) };
      }
    }
    if (!coverEntry) {
      const data = await generateCover(meta);
      coverEntry = { file: "cover.jpg", data, mime: "image/jpeg" };
    }

    const fontNormal = await fetchFont("assets/fonts/fraunces-latin-wght-normal.woff2");
    const fontItalic = await fetchFont("assets/fonts/fraunces-latin-wght-italic.woff2");
    let css = window.BOOK_CSS || "";
    const fontEntries = [];
    if (fontNormal) fontEntries.push({ id: "font-fraunces", file: "fonts/fraunces.woff2", data: fontNormal });
    if (fontItalic) fontEntries.push({ id: "font-fraunces-italic", file: "fonts/fraunces-italic.woff2", data: fontItalic });
    if (!fontEntries.length) {
      css = css.replace(/@font-face\s*{[^}]*}/g, "");
    }

    const manifestItems = [
      `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
      `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
      `<item id="style" href="styles/book.css" media-type="text/css"/>`,
      `<item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>`,
      `<item id="cover-image" href="${escXml(coverEntry.file)}" media-type="${coverEntry.mime}" properties="cover-image"/>`,
      `<item id="titlepage" href="titlepage.xhtml" media-type="application/xhtml+xml"/>`,
      ...prepared.map((c, i) => `<item id="ch${i + 1}" href="text/ch${String(i + 1).padStart(3, "0")}.xhtml" media-type="application/xhtml+xml"/>`),
      ...fontEntries.map((f) => `<item id="${f.id}" href="${f.file}" media-type="font/woff2"/>`),
      ...imageEntries.map((im, i) => `<item id="img-${i + 1}" href="${im.name}" media-type="${im.mime}"/>`),
    ].join("\n    ");

    const spineItems = [
      `<itemref idref="cover-page"/>`,
      `<itemref idref="titlepage"/>`,
      ...prepared.map((c, i) => `<itemref idref="ch${i + 1}"/>`),
      `<itemref idref="nav" linear="no"/>`,
    ].join("\n    ");

    const opf =
      '<?xml version="1.0" encoding="utf-8"?>\n' +
      '<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">\n' +
      '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n' +
      `    <dc:identifier id="bookid">${escXml(uid)}</dc:identifier>\n` +
      `    <dc:title>${escXml(meta.title || "Livro sem título")}</dc:title>\n` +
      `    <dc:language>${escXml(lang)}</dc:language>\n` +
      (meta.author ? `    <dc:creator>${escXml(meta.author)}</dc:creator>\n` : "") +
      (meta.description ? `    <dc:description>${escXml(meta.description)}</dc:description>\n` : "") +
      `    <dc:date>${today}</dc:date>\n` +
      `    <meta property="dcterms:modified">${modified}</meta>\n` +
      '    <meta name="cover" content="cover-image"/>\n' +
      "  </metadata>\n" +
      "  <manifest>\n    " +
      manifestItems +
      "\n  </manifest>\n" +
      '  <spine toc="ncx">\n    ' +
      spineItems +
      "\n  </spine>\n" +
      "</package>\n";

    const container =
      '<?xml version="1.0" encoding="utf-8"?>\n' +
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
      "<rootfiles>" +
      '<rootfile full-path="EPUB/content.opf" media-type="application/oebps-package+xml"/>' +
      "</rootfiles></container>";

    const entries = [
      { name: "mimetype", data: bytes("application/epub+zip") },
      { name: "META-INF/container.xml", data: bytes(container) },
      { name: "EPUB/content.opf", data: bytes(opf) },
      { name: "EPUB/nav.xhtml", data: bytes(navDocument(meta, prepared, lang)) },
      { name: "EPUB/toc.ncx", data: bytes(ncxDocument(meta, prepared, uid)) },
      { name: "EPUB/cover.xhtml", data: bytes(coverPage(coverEntry.file)) },
      { name: `EPUB/${coverEntry.file}`, data: coverEntry.data },
      { name: "EPUB/titlepage.xhtml", data: bytes(titlePage(meta, lang)) },
      ...prepared.map((c, i) => ({
        name: `EPUB/text/ch${String(i + 1).padStart(3, "0")}.xhtml`,
        data: bytes(chapterDocument(c.title, c.body, lang)),
      })),
      { name: "EPUB/styles/book.css", data: bytes(css) },
      ...fontEntries.map((f) => ({ name: `EPUB/${f.file}`, data: f.data })),
      ...imageEntries.map((im) => ({ name: `EPUB/${im.name}`, data: im.data })),
    ];

    return zipStored(entries);
  }

  /* ---------------- leitura de EPUB (importação) ---------------- */

  async function unzipEntries(buffer) {
    const view = new DataView(buffer);
    let eocd = -1;
    for (let i = buffer.byteLength - 22; i >= 0; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error("Arquivo inválido: EPUB (zip) não encontrado.");
    const total = view.getUint16(eocd + 10, true);
    let offset = view.getUint32(eocd + 16, true);
    const decoder = new TextDecoder();
    const entries = new Map();
    for (let n = 0; n < total; n++) {
      if (view.getUint32(offset, true) !== 0x02014b50) break;
      const method = view.getUint16(offset + 10, true);
      const compSize = view.getUint32(offset + 20, true);
      const nameLen = view.getUint16(offset + 28, true);
      const extraLen = view.getUint16(offset + 30, true);
      const commentLen = view.getUint16(offset + 32, true);
      const localOffset = view.getUint32(offset + 42, true);
      const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLen));
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const raw = new Uint8Array(buffer, localOffset + 30 + lNameLen + lExtraLen, compSize);
      let data;
      if (method === 0) {
        data = raw;
      } else if (method === 8) {
        if (typeof DecompressionStream === "undefined") {
          throw new Error("Este aparelho não consegue descompactar o EPUB.");
        }
        const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        data = new Uint8Array(await new Response(stream).arrayBuffer());
      } else {
        throw new Error("Método de compactação não suportado neste EPUB.");
      }
      entries.set(name, data);
      offset += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  function zipDir(path) {
    const i = path.lastIndexOf("/");
    return i >= 0 ? path.slice(0, i) : "";
  }

  function zipJoin(dir, href) {
    let target = (href || "").split("#")[0];
    try {
      target = decodeURIComponent(target);
    } catch (e) {
      /* mantém como está */
    }
    const parts = (dir ? `${dir}/${target}` : target).split("/");
    const out = [];
    for (const part of parts) {
      if (part === "" || part === ".") continue;
      if (part === "..") out.pop();
      else out.push(part);
    }
    return out.join("/");
  }

  function bytesToB64(data) {
    let bin = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < data.length; i += CHUNK) {
      bin += String.fromCharCode(...data.subarray(i, i + CHUNK));
    }
    return btoa(bin);
  }

  function mimeFromName(name) {
    const ext = (name.split(".").pop() || "").toLowerCase();
    return mimeForExt(ext === "jpeg" ? "jpg" : ext);
  }

  async function maybeShrinkImage(data, mime) {
    if (data.length <= 450000 || mime.includes("svg")) return { bytes: data, mime };
    try {
      const blob = new Blob([data], { type: mime });
      const bmp = await createImageBitmap(blob);
      const scale = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      const out = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.82));
      if (!out) return { bytes: data, mime };
      return { bytes: new Uint8Array(await out.arrayBuffer()), mime: "image/jpeg" };
    } catch (e) {
      return { bytes: data, mime };
    }
  }

  async function cleanImportedHtml(htmlText, chapterPath, entries) {
    const doc = new DOMParser().parseFromString(htmlText, "text/html");
    const body = doc.body || doc.documentElement;
    let title = (doc.title || "").trim();
    const firstHeading = body.querySelector("h1, h2, h3");
    if (!title && firstHeading) title = firstHeading.textContent.trim();
    if (firstHeading && firstHeading.textContent.trim() === title) firstHeading.remove();

    for (const el of [...body.querySelectorAll("*")]) {
      const tag = el.tagName.toLowerCase();
      if (DROP.has(tag)) el.remove();
      else if (!ALLOWED.has(tag)) el.replaceWith(...el.childNodes);
    }
    for (const el of body.querySelectorAll("*")) {
      const tag = el.tagName.toLowerCase();
      const keep = KEEP_ATTRS[tag] || [];
      const rawStyle = tag === "img" ? el.getAttribute("style") || "" : "";
      for (const attr of [...el.attributes]) {
        if (!keep.includes(attr.name.toLowerCase())) el.removeAttribute(attr.name);
      }
      if (tag === "img") {
        const posStyle = imgPosStyle(el, rawStyle);
        if (posStyle) {
          el.setAttribute("style", posStyle);
          el.setAttribute("class", "vellum-img");
        }
      }
      if (tag === "a" && /^\s*javascript:/i.test(el.getAttribute("href") || "")) {
        el.removeAttribute("href");
      }
    }
    for (const img of body.querySelectorAll("img")) {
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("data:") || src.startsWith("blob:") || /^https?:\/\//i.test(src)) continue;
      const resolved = zipJoin(zipDir(chapterPath), src);
      const data = entries.get(resolved);
      if (!data) {
        img.removeAttribute("src");
        continue;
      }
      const shrunk = await maybeShrinkImage(data, mimeFromName(resolved));
      img.setAttribute("src", `data:${shrunk.mime};base64,${bytesToB64(shrunk.bytes)}`);
    }
    for (const p of [...body.querySelectorAll("p")]) {
      if (!p.textContent.trim() && !p.querySelector("img")) p.remove();
    }
    return { title, html: body.innerHTML };
  }

  function dcText(opfDoc, name) {
    for (const el of opfDoc.getElementsByTagName("*")) {
      if (el.localName === name) return (el.textContent || "").trim();
    }
    return "";
  }

  async function importEpub(file) {
    const entries = await unzipEntries(await file.arrayBuffer());
    const containerBytes = entries.get("META-INF/container.xml");
    if (!containerBytes) throw new Error("EPUB inválido: container.xml ausente.");
    const containerDoc = new DOMParser().parseFromString(
      new TextDecoder().decode(containerBytes),
      "application/xml"
    );
    let opfPath = null;
    for (const el of containerDoc.getElementsByTagName("rootfile")) {
      opfPath = el.getAttribute("full-path");
      break;
    }
    if (!opfPath || !entries.has(opfPath)) {
      throw new Error("EPUB inválido: arquivo principal (OPF) não encontrado.");
    }
    const opfDoc = new DOMParser().parseFromString(
      new TextDecoder().decode(entries.get(opfPath)),
      "application/xml"
    );
    const opfDir = zipDir(opfPath);
    const manifest = new Map();
    for (const el of opfDoc.getElementsByTagName("item")) {
      manifest.set(el.getAttribute("id"), {
        href: zipJoin(opfDir, el.getAttribute("href") || ""),
        mediaType: el.getAttribute("media-type") || "",
        properties: el.getAttribute("properties") || "",
      });
    }
    const spineIds = [];
    for (const el of opfDoc.getElementsByTagName("itemref")) {
      if ((el.getAttribute("linear") || "").toLowerCase() === "no") continue;
      const id = el.getAttribute("idref");
      if (id) spineIds.push(id);
    }

    let cover = null;
    let coverItem = null;
    for (const item of manifest.values()) {
      if (item.properties.split(/\s+/).includes("cover-image")) coverItem = item;
    }
    if (!coverItem) {
      for (const el of opfDoc.getElementsByTagName("meta")) {
        if ((el.getAttribute("name") || "").toLowerCase() === "cover") {
          coverItem = manifest.get(el.getAttribute("content"));
        }
      }
    }
    if (coverItem && entries.has(coverItem.href)) {
      const raw = entries.get(coverItem.href);
      const shrunk = await maybeShrinkImage(raw, mimeFromName(coverItem.href));
      cover = `data:${shrunk.mime};base64,${bytesToB64(shrunk.bytes)}`;
    }

    const decoder = new TextDecoder();
    const chapters = [];
    for (const id of spineIds) {
      const item = manifest.get(id);
      if (!item) continue;
      if (item.properties.split(/\s+/).includes("nav")) continue;
      if (!/xhtml|html/i.test(item.mediaType) && !/\.x?html?$/i.test(item.href)) continue;
      const base = item.href.split("/").pop().toLowerCase();
      if (base === "cover.xhtml" || base === "titlepage.xhtml" || base === "nav.xhtml") continue;
      const raw = entries.get(item.href);
      if (!raw) continue;
      const cleaned = await cleanImportedHtml(decoder.decode(raw), item.href, entries);
      if (!cleaned.html.trim()) continue;
      chapters.push({
        title: cleaned.title || `Capítulo ${chapters.length + 1}`,
        html: cleaned.html,
      });
    }
    if (!chapters.length) throw new Error("Nenhum capítulo legível neste EPUB.");

    return {
      meta: {
        title: dcText(opfDoc, "title"),
        author: dcText(opfDoc, "creator"),
        language: dcText(opfDoc, "language"),
        description: dcText(opfDoc, "description"),
      },
      chapters,
      cover,
    };
  }

  window.VellumEpub = { build: buildEpubBlob, slugify, import: importEpub };
})();
