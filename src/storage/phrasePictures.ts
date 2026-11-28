export type Picture = { symbol: string } | { photo: string };
export type PictureEntry =
  | { kind: "phrase"; id: string; wording: string; picture: Picture }
  | { kind: "display"; picturesOnly: boolean };
