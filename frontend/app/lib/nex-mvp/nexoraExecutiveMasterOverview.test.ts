import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  executiveOverviewGreeting,
  executiveOverviewHeading,
  executiveRelationshipHeading,
  formatExecutiveKpiValue,
} from "./nexoraExecutiveMasterOverview.ts";

describe("NEM-UI-02A Executive Overview projection", () => {
  it("adapts the heading to the active Deck without hardcoding Finance", () => {
    assert.equal(executiveOverviewHeading("Finance"), "Finance Overview");
    assert.equal(executiveOverviewHeading("Production"), "Production Overview");
    assert.equal(executiveOverviewHeading("Executive"), "Executive Overview");
    assert.equal(executiveOverviewHeading(null), "Executive Overview");
  });

  it("greets with a manager name and never uses an email address", () => {
    assert.equal(executiveOverviewGreeting({ managerName: "Bahador", hour: 9 }), "Good morning, Bahador.");
    assert.equal(executiveOverviewGreeting({ managerName: "manager@example.com", hour: 9 }), "Good morning.");
    assert.equal(executiveOverviewGreeting({ managerName: null, hour: 19 }), "Good evening.");
  });

  it("uses a neutral relationship heading when the Deck is unclassified", () => {
    assert.equal(executiveRelationshipHeading("Finance"), "Financial relationships");
    assert.equal(executiveRelationshipHeading("Warehouse"), "Business relationships");
  });

  it("keeps a valid zero visible and distinct from missing evidence", () => {
    assert.equal(formatExecutiveKpiValue(0, "%"), "0%");
    assert.equal(formatExecutiveKpiValue(0, null), "0");
  });
});
