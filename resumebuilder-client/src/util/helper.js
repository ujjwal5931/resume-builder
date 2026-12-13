import html2canvas from "html2canvas-pro";
import { jsPDF } from "jspdf";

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

// Client-side PDF: draw the resume onto a canvas, then slice it into A4 pages
export const generatePdfBlob = async (element) => {
  const canvas = await html2canvas(element, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
  const imgData = canvas.toDataURL("image/jpeg", 0.95);

  const pdf = new jsPDF("p", "mm", "a4");
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgHeight = (canvas.height * pageWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = 0;
  pdf.addImage(imgData, "JPEG", 0, position, pageWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, "JPEG", 0, position, pageWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  addPdfLinks(pdf, element, pageWidth, pageHeight);
  return pdf.output("blob");
};

// The PDF is a picture of the resume, so links are not clickable by default.
// Here we put an invisible clickable box over every <a> in the resume.
const addPdfLinks = (pdf, element, pageWidth, pageHeight) => {
  const box = element.getBoundingClientRect();
  const mmPerPx = pageWidth / box.width;
  const anchors = element.querySelectorAll("a[href]");
  let i = 0;
  while (i < anchors.length) {
    const a = anchors[i];
    const r = a.getBoundingClientRect();
    const x = (r.left - box.left) * mmPerPx;
    const y = (r.top - box.top) * mmPerPx;
    const w = r.width * mmPerPx;
    const h = r.height * mmPerPx;
    const pageIndex = Math.floor(y / pageHeight);
    if (w > 0 && h > 0 && pageIndex < pdf.getNumberOfPages()) {
      pdf.setPage(pageIndex + 1);
      pdf.link(x, y - pageIndex * pageHeight, w, h, { url: a.getAttribute("href") });
    }
    i++;
  }
};
