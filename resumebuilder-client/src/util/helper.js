import html2canvas from "html2canvas-pro";
import { jsPDF } from "jspdf";
import { addLinks, addTextLayer, collectTextLines, drawPage, planPages } from "./resumePdf";

export const validateEmail = (email) => {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
};

export const getInitials = (name) => {
  if (!name) return "";
  const words = name.trim().split(" ");
  let initials = "";
  let i = 0;
  while (i < words.length && i < 2) {
    if (words[i]) initials += words[i][0];
    i++;
  }
  return initials.toUpperCase();
};

// Pull a readable error message out of an axios error
export const getErrorMessage = (error, fallback = "Something went wrong") => {
  // No answer at all: the request timed out or the server isn't running
  if (error && !error.response && (error.code === "ECONNABORTED" || error.code === "ERR_NETWORK" || error.request)) {
    return error.code === "ECONNABORTED"
      ? "The server took too long to answer. Reload the page and try again."
      : "Can't reach the server. Check that the app is running, then reload the page.";
  }
  const data = error?.response?.data;
  if (data?.errors) {
    const first = Object.values(data.errors)[0];
    if (first) return first;
  }
  return data?.message || fallback;
};

// Turn an HTML element into a PNG data URL (used for the dashboard thumbnail)
export const captureElementAsImage = async (element) => {
  const canvas = await html2canvas(element, { scale: 1, useCORS: true, backgroundColor: "#ffffff" });
  return canvas.toDataURL("image/png");
};

export const dataURLtoFile = (dataUrl, fileName) => {
  const parts = dataUrl.split(",");
  const mime = parts[0].match(/:(.*?);/)[1];
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  let i = 0;
  while (i < binary.length) {
    bytes[i] = binary.charCodeAt(i);
    i++;
  }
  return new File([bytes], fileName, { type: mime });
};

const PAGE_MARGIN_MM = 10; // space around a page break when the resume needs more than one page

// Client-side PDF: draw the resume onto a canvas, cut it into A4 pages between two lines,
// then add the real text (invisible) and the links on top.
export const generatePdfBlob = async (element) => {
  const pdf = new jsPDF("p", "mm", "a4");
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const mmPerPx = pageWidth / element.getBoundingClientRect().width;

  await document.fonts?.ready; // measure the text with the same fonts as the picture
  const lines = collectTextLines(element);
  const pages = planPages(element, lines, pageHeight / mmPerPx, PAGE_MARGIN_MM / mmPerPx);

  const canvas = await html2canvas(element, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
  pages.forEach((page, i) => {
    if (i > 0) pdf.addPage();
    const image = drawPage(canvas, page, pageHeight / mmPerPx, 2).toDataURL("image/jpeg", 0.95);
    pdf.addImage(image, "JPEG", 0, 0, pageWidth, pageHeight);
  });

  addTextLayer(pdf, lines, pages, mmPerPx);
  addLinks(pdf, element, pages, mmPerPx);
  return pdf.output("blob");
};
