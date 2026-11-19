import { expect, it } from "vitest";
import { generateToken, pairingUrl, parsePairingFragment } from "./invites";

it("encodes 32 random bytes as an unpadded URL-safe token", () => {
  const token = generateToken();
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(atob(token.replace(/-/g, "+").replace(/_/g, "/"))).toHaveLength(32);
  expect(generateToken()).not.toBe(token);
});

it("keeps the profile and token in the fragment and round-trips the profile ID", () => {
  const link = { profileId: "profile.a b#c", token: generateToken() };
  const url = new URL(pairingUrl("https://example.test/settings", link));
  expect(url.pathname + url.search).toBe("/pair");
  expect(parsePairingFragment(url.hash)).toEqual(link);
});

it("rejects missing or malformed links and path separators", () => {
  const token = generateToken();
  for (const fragment of [
    "",
    "#owner",
    "#owner.short",
    "#." + token,
    "#%." + token,
    "#a%2Fb." + token,
    "#..." + token,
    "#owner." + token + "=",
  ])
    expect(parsePairingFragment(fragment)).toBeNull();
});
