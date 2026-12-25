import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import { addTextLayer, splitIntoPages } from "../util/resumePdf";

// 20 px high lines with a 10 px gap
const linesOf = (count) => Array.from({ length: count }, (_, i) => ({ top: i * 30, bottom: i * 30 + 20 }));

const cuts = (boxes, y) => boxes.some((b) => b.top < y && b.bottom > y);

describe("PDF pages", () => {
  it("keeps a resume that fits on one page, even with empty space under it", () => {
    expect(splitIntoPages(linesOf(5), 1400, 1000, 40)).toEqual([{ start: 0, end: 1000, offset: 0, clean: true }]);
  });

  it("never cuts through a line, and shows every line exactly once", () => {
    const boxes = linesOf(100);
    const pages = splitIntoPages(boxes, 3000, 1000, 40);
    expect(pages.length).toBeGreaterThan(2);
    pages.forEach((page, i) => {
      expect(page.end - page.start + page.offset).toBeLessThanOrEqual(1000);
      if (i > 0) expect(page.start).toBe(pages[i - 1].end);
      expect(cuts(boxes, page.start)).toBe(false);
    });
    expect(pages.at(-1).end).toBeGreaterThanOrEqual(boxes.at(-1).bottom);
  });

  it("moves a heading to the next page together with its text", () => {
    const boxes = [...linesOf(30), { top: 930, bottom: 950, keep: 30 }, { top: 960, bottom: 980 }, { top: 990, bottom: 1300 }];
    expect(splitIntoPages(boxes, 1300, 1000, 30)[0].end).toBe(930);
  });

  it("still finishes when one block is taller than a page", () => {
    const pages = splitIntoPages([{ top: 0, bottom: 2500 }], 2500, 1000, 40);
    expect(pages.map((p) => p.start)).toEqual([0, 1000, 2000]);
    expect(pages[0].clean).toBe(false);
  });
});

describe("PDF text", () => {
  const line = (text, top) => ({ text, top, bottom: top + 16, left: 10, right: 210, fontSize: 12, space: false });

  it("writes the text of every page, in any script", () => {
    const pdf = new jsPDF("p", "mm", "a4");
    pdf.addPage();
    const pages = [{ start: 0, end: 1000, offset: 0 }, { start: 1000, end: 1500, offset: 40 }];
    addTextLayer(pdf, [line("Java ₹5", 20), line("प्रकाश", 1100)], pages, 210 / 800);
    const raw = pdf.output();
    expect(raw).toContain("<004A006100760061002020B90035>");
    expect(raw).toContain("<092A094D09300915093E0936>");
    expect(raw).toContain("3 Tr"); // invisible
    expect(raw).toContain("/ToUnicode");
  });
});
