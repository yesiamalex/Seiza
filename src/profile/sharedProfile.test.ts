import { describe, expect, it } from "vitest";
import { cookieDomain } from "./sharedProfile";

describe("the shared profile's cookie domain", () => {
  it("is the domain every world sits under", () => {
    expect(cookieDomain("moon.seiza.cc")).toBe("seiza.cc");
    expect(cookieDomain("seisugbo.seiza.cc")).toBe("seiza.cc");
    expect(cookieDomain("seiza.cc")).toBe("seiza.cc");
  });
  it("on workers.dev, the account's, never workers.dev itself", () => {
    expect(cookieDomain("seizora.someone.workers.dev")).toBe("someone.workers.dev");
    expect(cookieDomain("someone.workers.dev")).toBe("someone.workers.dev");
  });
  it("is this host alone where there's nothing to share", () => {
    expect(cookieDomain("localhost")).toBeNull();
    expect(cookieDomain("127.0.0.1")).toBeNull();
    expect(cookieDomain("::1")).toBeNull();
  });
});
