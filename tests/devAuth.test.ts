import { describe, it, expect } from "bun:test";
import { isDevAuthEnabled } from "../src/config.ts";

describe("isDevAuthEnabled", () => {
  it("should enable the bypass when DEV_AUTH=true outside production", () => {
    expect(isDevAuthEnabled({ DEV_AUTH: "true", NODE_ENV: "development" })).toBe(true);
  });

  it("should enable the bypass when NODE_ENV is unset", () => {
    expect(isDevAuthEnabled({ DEV_AUTH: "true" })).toBe(true);
  });

  it("should refuse the bypass in production even with DEV_AUTH=true", () => {
    expect(isDevAuthEnabled({ DEV_AUTH: "true", NODE_ENV: "production" })).toBe(false);
  });

  it("should stay disabled by default", () => {
    expect(isDevAuthEnabled({})).toBe(false);
    expect(isDevAuthEnabled({ NODE_ENV: "development" })).toBe(false);
  });

  it("should not accept truthy-ish values other than the exact string true", () => {
    expect(isDevAuthEnabled({ DEV_AUTH: "1" })).toBe(false);
    expect(isDevAuthEnabled({ DEV_AUTH: "TRUE" })).toBe(false);
    expect(isDevAuthEnabled({ DEV_AUTH: "yes" })).toBe(false);
    expect(isDevAuthEnabled({ DEV_AUTH: "" })).toBe(false);
  });
});
