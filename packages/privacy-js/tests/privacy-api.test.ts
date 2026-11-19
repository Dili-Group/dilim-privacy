import { describe, expect, it } from "vitest";
import * as api from "../src/index.js";

describe("privacy API vocabulary (spec §3–§5)", () => {
  it("has exactly the purposes of spec §5.1", () => {
    expect(api.PURPOSES).toEqual([
      "customer_care",
      "marketing",
      "ai_processing",
      "cross_border_transfer",
      "health_data",
      "employment",
      "meeting_recording",
    ]);
    expect(api.isPurpose("marketing")).toBe(true);
    expect(api.isPurpose("ads")).toBe(false);
    expect(api.isPurpose(undefined)).toBe(false);
  });

  it("has exactly the app ids, erasure actions and error codes of the spec", () => {
    expect(api.PRIVACY_APP_IDS).toEqual(["crm", "office-os", "mini-apps", "disc", "agent-os", "linh-ai-os", "sso"]);
    expect(api.isPrivacyAppId("sso")).toBe(true);
    expect(api.isPrivacyAppId("SSO")).toBe(false);
    expect(api.ERASURE_ACTIONS).toEqual(["deleted", "anonymized", "retained"]);
    expect(api.PRIVACY_ERROR_CODES).toEqual(["PRIVACY_BAD_REQUEST", "PRIVACY_AUTH", "PRIVACY_INTERNAL"]);
  });

  it("names the signing headers as the spec does", () => {
    expect([api.PRIVACY_APP_HEADER, api.PRIVACY_TIMESTAMP_HEADER, api.PRIVACY_SIGNATURE_HEADER]).toEqual([
      "X-DiLiM-Privacy-App",
      "X-DiLiM-Privacy-Timestamp",
      "X-DiLiM-Privacy-Signature",
    ]);
    expect(api.PRIVACY_SIGNATURE_TOLERANCE_SEC).toBe(300);
  });

  it("types a retained erase result with its legal basis", () => {
    const res: api.DsarEraseResponse = {
      app: "crm",
      request_id: "r-1",
      dry_run: false,
      results: [
        { category: "orders", count: 3, action: "anonymized" },
        { category: "invoices", count: 2, action: "retained", legal_basis: "accounting records retention" },
      ],
    };
    expect(res.results).toHaveLength(2);
  });
});
