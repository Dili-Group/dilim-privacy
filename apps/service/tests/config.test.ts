import { describe, expect, it } from "vitest";
import { appSecretEnvName, loadConfig } from "../src/config.js";

const BASE = {
  DATABASE_URL: "postgres://localhost/x",
  PRIVACY_SUBJECT_SECRET: "s".repeat(32),
  PRIVACY_DATA_KEY: Buffer.alloc(32).toString("base64"),
  PRIVACY_ADMIN_TOKEN: "a".repeat(32),
  PRIVACY_APP_SECRET_CRM: "c".repeat(32),
  PRIVACY_APP_SECRET_MINI_APPS: "m".repeat(32),
};

describe("loadConfig", () => {
  it("defaults the draft DSAR deadlines to 10/10/20 days and the worker to 30 s", () => {
    const config = loadConfig(BASE);
    expect(config.dsarDueDays).toEqual({ lookup: 10, export: 10, erase: 20 });
    expect(config.dsarPollMs).toBe(30_000);
    expect(config.apps).toEqual([]);
    expect([...config.appSecrets.keys()]).toEqual(["crm", "mini-apps"]);
  });

  it("accepts base_url or base_urls (several endpoints under one app id)", () => {
    const config = loadConfig({
      ...BASE,
      PRIVACY_APPS: JSON.stringify([
        { id: "crm", base_url: "https://crm.example.vn" },
        { id: "mini-apps", base_urls: ["https://a.example.vn", "https://b.example.vn/api"] },
      ]),
    });
    expect(config.apps).toEqual([
      { id: "crm", baseUrls: ["https://crm.example.vn"] },
      { id: "mini-apps", baseUrls: ["https://a.example.vn", "https://b.example.vn/api"] },
    ]);
  });

  it.each([
    ["an unknown app id", [{ id: "billing", base_url: "https://x.vn" }], /PRIVACY_APPS 0\.id/],
    ["plain http to a remote host", [{ id: "crm", base_url: "http://crm.example.vn" }], /PRIVACY_APPS 0\.base_url: must be https/],
    ["a malformed URL", [{ id: "crm", base_url: "not a url" }], /PRIVACY_APPS 0\.base_url/],
    ["both base_url and base_urls", [{ id: "crm", base_url: "https://a.vn", base_urls: ["https://b.vn"] }], /not both/],
    ["a duplicate app", [{ id: "crm", base_url: "https://a.vn" }, { id: "crm", base_url: "https://b.vn" }], /lists 'crm' twice/],
    ["an app without a secret", [{ id: "disc", base_url: "https://disc.vn" }], /PRIVACY_APP_SECRET_DISC is missing/],
  ])("rejects PRIVACY_APPS with %s", (_, apps, message) => {
    expect(() => loadConfig({ ...BASE, PRIVACY_APPS: JSON.stringify(apps) })).toThrow(message);
  });

  it("names a bad variable without echoing its value", () => {
    expect(() => loadConfig({ ...BASE, PRIVACY_DATA_KEY: "short-secret-value" })).toThrow(/PRIVACY_DATA_KEY/);
    expect(() => loadConfig({ ...BASE, PRIVACY_DATA_KEY: "short-secret-value" })).not.toThrow(/short-secret-value/);
  });

  it("maps app ids to upper-snake secret names", () => {
    expect(appSecretEnvName("office-os")).toBe("PRIVACY_APP_SECRET_OFFICE_OS");
  });
});
