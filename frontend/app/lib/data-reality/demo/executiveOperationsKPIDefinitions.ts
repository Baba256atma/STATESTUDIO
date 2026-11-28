/**
 * P0:3 — Executive Operations canonical KPI definition registry.
 *
 * Definitions + computation metadata only — never hard-coded KPI results.
 * Monthly operating cost is published only for one complete mapped month.
 * An undated operating-cost fact is not that KPI.
 *
 * Dataset A and Dataset B share this exact registry.
 */

import type { NexoraKPIDefinition } from "../dataRealityContracts.ts";

export const MONTHLY_OPERATING_COST_KPI_ID = "kpi.cost.monthly-operating-cost" as const;

export const ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID = "kpi.finance.on-time-invoice-payment-rate" as const;

export const OUTSTANDING_PAYABLES_KPI_ID = "kpi.finance.outstanding-payables" as const;

export const OVERDUE_PAYABLES_KPI_ID = "kpi.finance.overdue-payables" as const;

export const EXECUTIVE_OPERATIONS_KPI_DEFINITIONS: readonly NexoraKPIDefinition[] =
  Object.freeze([
    Object.freeze({
      id: "kpi.revenue.growth",
      objectKey: "revenue",
      name: "Revenue Growth",
      requiredMetrics: Object.freeze(["currentRevenue", "previousRevenue"]),
      unit: "%",
      computationKind: "growth-rate" as const,
    }),
    Object.freeze({
      id: "kpi.production.capacity-utilization",
      objectKey: "production",
      name: "Capacity Utilization",
      requiredMetrics: Object.freeze(["usedCapacity", "totalCapacity"]),
      unit: "%",
      computationKind: "ratio-percent" as const,
    }),
    Object.freeze({
      id: "kpi.production.variance",
      objectKey: "production",
      name: "Production Variance",
      requiredMetrics: Object.freeze(["actualProduction", "plannedProduction"]),
      unit: "unspecified",
      computationKind: "difference" as const,
    }),
    Object.freeze({
      id: "kpi.production.plan-attainment",
      objectKey: "production",
      name: "Production Plan Attainment",
      requiredMetrics: Object.freeze(["actualProduction", "plannedProduction"]),
      unit: "%",
      computationKind: "ratio-percent" as const,
    }),
    Object.freeze({
      id: "kpi.warehouse.capacity-utilization",
      objectKey: "warehouse",
      name: "Warehouse Capacity Utilization",
      requiredMetrics: Object.freeze(["usedCapacity", "totalCapacity"]),
      unit: "%",
      computationKind: "ratio-percent" as const,
    }),
    Object.freeze({
      id: "kpi.shipping.on-time-rate",
      objectKey: "shipping",
      name: "On-Time Delivery Rate",
      requiredMetrics: Object.freeze([
        "onTimeDeliveries",
        "totalDeliveries",
      ]),
      unit: "%",
      computationKind: "ratio-percent" as const,
    }),
    Object.freeze({
      id: "kpi.customer.satisfaction-index",
      objectKey: "customer",
      name: "Customer Satisfaction Index",
      requiredMetrics: Object.freeze([
        "satisfactionScore",
        "maximumSatisfactionScore",
      ]),
      unit: "%",
      computationKind: "score-percent" as const,
    }),
    Object.freeze({
      id: MONTHLY_OPERATING_COST_KPI_ID,
      objectKey: "cost",
      name: "Monthly Operating Cost",
      requiredMetrics: Object.freeze(["operatingCost"]),
      unit: "USD",
      computationKind: "period-total" as const,
    }),
    Object.freeze({
      id: ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
      objectKey: "accounts-payable",
      name: "On-Time Invoice Payment Rate",
      requiredMetrics: Object.freeze(["onTimeFullySettledInvoices", "fullySettledInvoices"]),
      unit: "%",
      computationKind: "ratio-percent" as const,
    }),
    Object.freeze({
      id: OUTSTANDING_PAYABLES_KPI_ID,
      objectKey: "accounts-payable",
      name: "Outstanding Payables",
      requiredMetrics: Object.freeze(["outstandingPayableBalance"]),
      unit: "currency",
      computationKind: "period-total" as const,
    }),
    Object.freeze({
      id: OVERDUE_PAYABLES_KPI_ID,
      objectKey: "accounts-payable",
      name: "Overdue Payables",
      requiredMetrics: Object.freeze(["overduePayableBalance"]),
      unit: "currency",
      computationKind: "period-total" as const,
    }),
  ]);

export function getExecutiveOperationsKpiDefinitions(): readonly NexoraKPIDefinition[] {
  return EXECUTIVE_OPERATIONS_KPI_DEFINITIONS;
}

export function countExecutiveOperationsKpiDefinitions(): number {
  return EXECUTIVE_OPERATIONS_KPI_DEFINITIONS.length;
}
