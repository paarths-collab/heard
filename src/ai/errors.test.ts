import { expect, it } from "vitest";
import { toAIError } from "./FirebaseAIService";

it("calls an HTTP refusal a cloud setup problem, not a network outage", () => {
  const refused = Object.assign(new Error("[403 ]"), { code: "fetch-error", customErrorData: { status: 403 } });
  expect(toAIError(refused).kind).toBe("cloud-unavailable");
  const unauthorised = Object.assign(new Error("[401 ]"), { code: "fetch-error", customErrorData: { status: 401 } });
  expect(toAIError(unauthorised).kind).toBe("cloud-unavailable");
  const offline = Object.assign(new Error("fetch failed"), { code: "fetch-error" });
  expect(toAIError(offline).kind).toBe("network");
});
