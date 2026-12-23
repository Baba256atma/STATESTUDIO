/**
 * NEM-NF-01 synthetic business fixtures.
 * Deterministic. Independent of production customer records.
 */

export const NEXO_FAMILY_FIXTURE_IMPORTED_AT = "2026-11-16T00:00:00.000Z";

export const MANUFACTURING_CSV = `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost,Overtime_Hours
2026-11-01,Product A,400,360,13,2000,4
2026-11-01,Product B,400,300,7,1800,6
2026-11-01,Product C,200,160,1,900,2
`;

export const MANUFACTURING_REPLACEMENT_CSV = `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost,Overtime_Hours
2026-11-01,Product A,400,380,8,1900,3
2026-11-01,Product B,400,340,4,1700,4
2026-11-01,Product C,200,180,1,800,1
`;

export const PRODUCTION_HISTORY_CSV = `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost,Overtime_Hours
2026-11-01,Product A,120,110,2,400,1
2026-11-02,Product A,120,108,3,410,1
2026-11-03,Product A,120,115,1,390,1
2026-11-04,Product A,120,100,4,430,2
2026-11-05,Product A,120,118,2,405,1
2026-11-06,Product A,120,90,5,450,2
2026-11-07,Product A,120,112,2,415,1
2026-11-08,Product A,120,121,1,395,1
2026-11-09,Product A,120,116,2,408,1
2026-11-10,Product A,120,119,1,402,1
`;

export const CAPACITY_CSV = `Date,Production_Capacity,Used_Capacity
2026-11-01,1200,900
`;

export const FINANCE_CSV = `Date,Current_Revenue,Previous_Revenue,Budget,Actual_Expenditure,Operating_Cost,Accounts_Payable
2026-11-01,120000,100000,50000,57500,5000,3000
`;

export const INVENTORY_CSV = `Date,Product,Inventory_On_Hand,Requested_Quantity,Reorder_Threshold
2026-11-01,Product A,40,50,45
2026-11-02,Product B,80,30,25
`;

export const PROJECT_CSV = `Date,Planned_Progress,Actual_Progress,Project_Budget,Project_Actual_Cost,Due_Date,Completion_Date
2026-11-01,0.40,0.35,100000,42000,2026-12-15,
2026-11-15,0.70,0.55,100000,61000,2026-12-15,
`;

export const SERVICE_CSV = `Date,Requests_Received,Requests_Completed,Response_Time,Service_Quality
2026-11-01,40,32,6,4.2
2026-11-02,38,36,4,4.5
`;

export const UNICODE_MANUFACTURING_FILENAME = "生产-production.csv";
export const UNICODE_FINANCE_FILENAME = "données-finance.csv";

export const NEXO_FAMILY_BUSINESS_FIXTURES = Object.freeze({
  manufacturing: Object.freeze({ fileName: "production.csv", csvText: MANUFACTURING_CSV }),
  manufacturingUnicode: Object.freeze({ fileName: UNICODE_MANUFACTURING_FILENAME, csvText: MANUFACTURING_CSV }),
  finance: Object.freeze({ fileName: "finance.csv", csvText: FINANCE_CSV }),
  financeUnicode: Object.freeze({ fileName: UNICODE_FINANCE_FILENAME, csvText: FINANCE_CSV }),
  inventory: Object.freeze({ fileName: "inventory.csv", csvText: INVENTORY_CSV }),
  project: Object.freeze({ fileName: "project.csv", csvText: PROJECT_CSV }),
  service: Object.freeze({ fileName: "service.csv", csvText: SERVICE_CSV }),
});
