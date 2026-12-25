// Helpers that make the PDF readable by software (ATS, search, copy and paste) and split it into pages.
// The visible page is a picture; the text layer lies invisibly on top of it, line by line.

const PT_PER_MM = 72 / 25.4;

// A tiny TrueType font with one empty glyph (made for this project). Every character uses it, so any
// script works without shipping real fonts; the reader gets the characters from the ToUnicode table.
const BLANK_FONT =
  "AAEAAAAKAIAAAwAgT1MvMkQ4QJAAAAEoAAAAYGNtYXAADABzAAABkAAAADRnbHlmAAAAAAAAAcwAAAABaGVhZC29mQQAAACsAAAANmhoZWEDIgEuAAAA5AAAACRobXR4AfQAAAAAAYgAAAAGbG9jYQAAAAAAAAHEAAAABm1heHAAAwACAAABCAAAACBuYW1lArEOkgAAAdAAAABCcG9zdAADAAAAAAIUAAAAIAABAAAAAQAAsfrJ0F8PPPUAAwPoAAAAAOdTrBIAAAAA51OsEgAAAAAAAAAAAAAAAwACAAAAAAAAAAEAAAMg/zgAAAH0AAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAEAAAACAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAwH0AZAABQAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAPz8/PwAAACAAIAMg/zgAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAB9AAAAAAAAAAAAAIAAAADAAAAFAADAAEAAAAUAAQAIAAAAAQABAABAAAAIP//AAAAIP///+EAAQAAAAAAAAAAAAAAAAAAAAAAAAADACoAAwABBAkAAQAKAAAAAwABBAkAAgAOAAoAAwABBAkABgAKAAAAQgBsAGEAbgBrAFIAZQBnAHUAbABhAHIAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const hex4 = (code) => code.toString(16).toUpperCase().padStart(4, "0");

const toHex = (text) => {
  let out = "";
  for (let i = 0; i < text.length; i++) out += hex4(text.charCodeAt(i));
  return out;
};

// ---------------------------------------------------------------
// Reading the resume from the page
// ---------------------------------------------------------------

/** Every line of text with its position in px, relative to the element, in reading order. */
export const collectTextLines = (element) => {
  const origin = element.getBoundingClientRect();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const lines = [];

  // A text node can wrap over several lines, so measure it word by word
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const fontSize = parseFloat(getComputedStyle(node.parentElement).fontSize) || 12;
    let line = null;

    const addPiece = (from, to, space) => {
      range.setStart(node, from);
      range.setEnd(node, to);
      const r = range.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const text = node.data.slice(from, to);
      const top = r.top - origin.top;
      if (line && Math.abs(line.top - top) < 2) {
        line.text += (line.space ? " " : "") + text;
        line.right = r.right - origin.left;
        line.space = space;
        return;
      }
      line = { text, top, bottom: r.bottom - origin.top, left: r.left - origin.left, right: r.right - origin.left, fontSize, space };
      lines.push(line);
    };

    for (const match of node.data.matchAll(/\S+/g)) {
      const from = match.index;
      const to = from + match[0].length;
      const space = to < node.data.length;
      range.setStart(node, from);
      range.setEnd(node, to);
      if (range.getClientRects().length <= 1) {
        addPiece(from, to, space);
        continue;
      }
      // One long word broken over two lines (an email address, for example)
      let at = from;
      for (const char of match[0]) {
        addPiece(at, at + char.length, space && at + char.length === to);
        at += char.length;
      }
    }
  }
  return lines;
};

/** Things a page break must not cut through: lines of text, pictures, icons, bars and small boxes. */
const collectSolidBoxes = (element, lines) => {
  const origin = element.getBoundingClientRect();
  const boxes = lines.map(({ top, bottom }) => ({ top, bottom }));
  element.querySelectorAll("*").forEach((el) => {
    const r = el.getBoundingClientRect();
    const box = { top: r.top - origin.top, bottom: r.bottom - origin.top };
    // A heading or a job title stays together with the line under it
    if (/^(H[1-6]|STRONG)$/.test(el.tagName)) boxes.push({ ...box, keep: 30 });
    else if (el.childElementCount === 0 && r.height > 0 && r.height < 200) boxes.push(box);
  });
  return boxes;
};

// ---------------------------------------------------------------
// Pages
// ---------------------------------------------------------------

/**
 * Splits the resume into pages (all numbers in px). A box is { top, bottom, keep }, where "keep" is
 * the space under it that should stay on the same page.
 * Returns [{ start, end, offset, clean }]: the part of the resume on the page, how far down it is placed,
 * and whether the break after it runs through empty space.
 */
export const splitIntoPages = (boxes, totalHeight, pageHeight, margin) => {
  const contentBottom = boxes.reduce((max, b) => Math.max(max, b.bottom), 0);
  const pages = [];
  let start = 0;
  let offset = 0;

  while (contentBottom - start > pageHeight - offset) {
    const limit = start + pageHeight - offset - margin;
    let cut = limit;
    const crossingAt = (y) => boxes.filter((b) => b.top < y && b.bottom + (b.keep || 0) > y);
    let crossing = crossingAt(cut);
    while (crossing.length > 0) {
      cut = Math.min(...crossing.map((b) => b.top));
      crossing = crossingAt(cut);
    }
    // No empty row in the lower half of the page: cut at the edge, as there is nothing better
    const clean = cut > start + (pageHeight - offset) / 2;
    if (!clean) cut = start + pageHeight - offset;
    pages.push({ start, end: cut, offset, clean });
    start = cut;
    offset = clean ? margin : 0;
  }
  pages.push({ start, end: Math.min(totalHeight, start + pageHeight - offset), offset, clean: true });
  return pages;
};

export const planPages = (element, lines, pageHeight, margin) =>
  splitIntoPages(collectSolidBoxes(element, lines), element.getBoundingClientRect().height, pageHeight, margin);

/** Draws one page. Empty space above and below continues the background, so coloured sidebars don't stop. */
export const drawPage = (source, page, pageHeight, scale) => {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = Math.round(pageHeight * scale);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false; // the stretched rows below must not blend with their neighbours
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const from = Math.round(page.start * scale);
  const to = Math.min(source.height, Math.round(page.end * scale));
  const top = Math.round(page.offset * scale);
  const bottom = top + to - from;
  ctx.drawImage(source, 0, from, source.width, to - from, 0, top, source.width, to - from);
  if (top > 0) ctx.drawImage(source, 0, from, source.width, 1, 0, 0, source.width, top);
  if (page.clean && bottom < canvas.height) {
    ctx.drawImage(source, 0, to - 1, source.width, 1, 0, bottom, source.width, canvas.height - bottom);
  }
  return canvas;
};

// ---------------------------------------------------------------
// The invisible text
// ---------------------------------------------------------------

/** Replaces a built-in font we never use with the blank font, and returns its name inside the PDF. */
const installBlankFont = (pdf) => {
  const font = pdf.internal.getFont("zapfdingbats", "normal");
  pdf.internal.events.subscribe("putFont", ({ font: current, out, newObject, putStream }) => {
    if (current !== font) return;

    const fontFile = newObject();
    putStream({ data: atob(BLANK_FONT), addLength1: true, objectId: fontFile });
    out("endobj");

    const descriptor = newObject();
    out("<< /Type /FontDescriptor /FontName /Blank /Flags 4 /FontBBox [0 -200 500 800] /ItalicAngle 0");
    out(`/Ascent 800 /Descent -200 /CapHeight 800 /StemV 80 /FontFile2 ${fontFile} 0 R >>`);
    out("endobj");

    // Every character is drawn with glyph 1, the empty one
    const glyphMap = newObject();
    putStream({ data: "\x00\x01".repeat(65536), filters: ["FlateEncode"], objectId: glyphMap });
    out("endobj");

    const child = newObject();
    out("<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Blank /DW 500");
    out("/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >>");
    out(`/FontDescriptor ${descriptor} 0 R /CIDToGIDMap ${glyphMap} 0 R >>`);
    out("endobj");

    // The code of a character is its Unicode number
    let ranges = "";
    for (let block = 0; block < 256; block += 64) {
      ranges += "64 beginbfrange\n";
      for (let i = block; i < block + 64; i++) {
        const first = hex4(i * 256);
        ranges += `<${first}> <${hex4(i * 256 + 255)}> <${first}>\n`;
      }
      ranges += "endbfrange\n";
    }
    const toUnicode = newObject();
    putStream({
      data:
        "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n" +
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n" +
        "/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n" +
        "1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n" + ranges +
        "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend",
      filters: ["FlateEncode"],
      objectId: toUnicode,
    });
    out("endobj");

    font.objectNumber = newObject();
    out("<< /Type /Font /Subtype /Type0 /BaseFont /Blank /Encoding /Identity-H");
    out(`/DescendantFonts [${child} 0 R] /ToUnicode ${toUnicode} 0 R >>`);
    out("endobj");
    font.isAlreadyPutted = true;
  });
  return font.id;
};

/** Puts every line of text, invisibly, exactly over its picture. */
export const addTextLayer = (pdf, lines, pages, mmPerPx) => {
  const fontId = installBlankFont(pdf);
  const pageHeightPt = pdf.internal.pageSize.getHeight() * PT_PER_MM;
  const ptPerPx = mmPerPx * PT_PER_MM;

  pages.forEach((page, index) => {
    pdf.setPage(index + 1);
    lines.forEach((line) => {
      if (line.top < page.start || line.top >= page.end) return;
      const size = line.fontSize * ptPerPx;
      const middle = (line.top + line.bottom) / 2 - page.start + page.offset;
      const baseline = pageHeightPt - (middle + line.fontSize * 0.3) * ptPerPx;
      // Every character is half as wide as the font size; stretch the line to the width it has on screen
      const stretch = ((line.right - line.left) * ptPerPx * 100) / (line.text.length * size * 0.5);
      const text = line.text + (line.space ? " " : "");
      pdf.internal.write(
        `q BT 3 Tr /${fontId} ${size.toFixed(2)} Tf ${stretch.toFixed(2)} Tz ` +
          `1 0 0 1 ${(line.left * ptPerPx).toFixed(2)} ${baseline.toFixed(2)} Tm <${toHex(text)}> Tj ET Q`
      );
    });
  });
};

/** Puts an invisible clickable box over every link. */
export const addLinks = (pdf, element, pages, mmPerPx) => {
  const origin = element.getBoundingClientRect();
  element.querySelectorAll("a[href]").forEach((a) => {
    const r = a.getBoundingClientRect();
    const top = r.top - origin.top;
    const index = pages.findIndex((page) => top >= page.start && top < page.end);
    if (r.width === 0 || r.height === 0 || index === -1) return;
    const page = pages[index];
    pdf.setPage(index + 1);
    pdf.link(
      (r.left - origin.left) * mmPerPx,
      (top - page.start + page.offset) * mmPerPx,
      r.width * mmPerPx,
      r.height * mmPerPx,
      { url: a.getAttribute("href") }
    );
  });
};
