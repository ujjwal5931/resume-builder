/** Saves a file under the resume's or letter's name, without characters that file systems refuse. */
export const saveBlob = (blob, title, extension) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(title || "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "resume"}.${extension}`;
  a.click();
  URL.revokeObjectURL(url);
};
