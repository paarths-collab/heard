export const letterGroups = ["ABCDEFG", "HIJKLMN", "OPQRST", "UVWXYZ"];
export const digitGroups = ["012", "345", "678", "9"];

export function visibleKeys(characters: string) {
  return Array.from(characters).join(" ");
}
