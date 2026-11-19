// Keep each native utterance short, including dictation without punctuation.
const maxLength = 180;
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

export function speechChunks(text: string): string[] {
  const chunks: string[] = [];
  for (const { segment } of sentences.segment(text)) {
    let rest = segment.trim();
    while (rest.length > maxLength) {
      const prefix = rest.slice(0, maxLength + 1);
      const boundary = prefix.search(/\s+\S*$/u);
      // Avoid splitting a surrogate pair in a long unbroken word.
      const hardLimit = /[\uD800-\uDBFF]/u.test(rest[maxLength - 1]!)
        ? maxLength - 1
        : maxLength;
      const end = boundary > 0 ? boundary : hardLimit;
      chunks.push(rest.slice(0, end));
      rest = rest.slice(end).trimStart();
    }
    if (rest) chunks.push(rest);
  }
  return chunks;
}
