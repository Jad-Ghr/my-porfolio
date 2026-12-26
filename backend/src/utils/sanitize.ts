function removeControlCharacters(value: string): string {
  return Array.from(value)
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 8 && code !== 11 && code !== 12 && !(code >= 14 && code <= 31) && code !== 127;
    })
    .join("");
}

export function sanitizeText(value: string): string {
  return removeControlCharacters(value).replace(/\s+/g, " ").trim();
}

export function sanitizeMultiline(value: string): string {
  return removeControlCharacters(value)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
}
