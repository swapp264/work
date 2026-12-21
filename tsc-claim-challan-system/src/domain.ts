import { 
  AppUser, 
  canEditServiceSection, 
  canEditInputSection, 
  canEditStoreSection, 
  canApproveServiceIncharge,
  canApproveImportExportIncharge,
  canSubmitApprovedClaim,
  getUserTeam 
} from './auth';

export const CLAIM_AGAINST_OPTIONS = [
  'Installation Call',
  'Service Call',
  'Invoice No.',
  'Challan No.',
  'Other'
] as const;

export type ClaimAgainstOption = typeof CLAIM_AGAINST_OPTIONS[number];

export function normalizeClaimAgainstOption(value?: string): ClaimAgainstOption {
  const v = (value || '').trim().toLowerCase();
  if (!v) return 'Service Call';
  if (v === 'installation call') return 'Installation Call';
  if (v === 'service call') return 'Service Call';
  if (v === 'invoice no.' || v === 'invoice no') return 'Invoice No.';
  if (v === 'challan no.' || v === 'challan no') return 'Challan No.';
  return 'Other';
}

export type ApprovalDecision = 'Pending' | 'Approved' | 'Rejected';

export interface ApprovalLevelRecord {
  status: ApprovalDecision;
  actionBy?: string;
  actionByRole?: string;
  actionByEmployeeId?: string;
  actionAt?: string;
  remarks?: string;
}

export interface ApprovalHistoryEntry {
  id: string;
  level: 1 | 2 | 3;
  levelName: 'Service In-charge' | 'Import & Export In-charge' | 'PDF Review & Final Submit';
  action: 'Approved' | 'Rejected' | 'Submitted';
  previousStatus: ApprovalDecision | 'Not Submitted';
  newStatus: ApprovalDecision | 'Submitted';
  performedBy: string;
  performedByRole: string;
  performedByEmployeeId?: string;
  timestamp: string;
  remarks?: string;
}

export type PrincipalInwardLocation = 'Head Office' | 'Branch';

export interface PdfReviewRecord {
  reviewed: boolean;
  reviewedBy?: string;
  reviewedByRole?: string;
  reviewedAt?: string;
  snapshotHash?: string;
  pdfDocumentNo?: string;
}

export interface FinalSubmissionRecord {
  status: 'Not Submitted' | 'Submitted';
  submittedBy?: string;
  submittedByRole?: string;
  submittedByEmployeeId?: string;
  submittedAt?: string;
  pdfDocumentNo?: string;
  pdfSnapshotHash?: string;
  remarks?: string;
}

export interface ClaimLabelImage {
  id: string;
  fileName: string;
  fileUrl: string;
  fileSize?: string;
  uploadedBy: string;
  uploadedAt: string;
}

export type YN = 'Y' | 'N';
export type Outcome = 'Pending' | 'Settled' | 'Rejected' | 'Partial';
export type Response = 'Pending' | 'Approved' | 'Reject';
export type SettlementMethod = '' | 'Replacement' | 'Credit Note' | 'Others';
export type Category = 
  | 'Damaged in transit'
  | 'Broken – Mfg defect'
  | 'Missing from package'
  | 'Wrong part shipped'
  | 'DOA – Dead on Arrival'
  | 'Defective – Functional'
  | 'Performance issue'
  | 'Intermittent fault'
  | 'Wear & tear'
  | 'Customer-induced damage'
  | 'Installation error (team)'
  | 'Return for credit'
  | 'Other';

export type ClaimEventType =
  | 'CLAIM_CREATED'
  | 'CLAIM_APPROVED'
  | 'CLAIM_REJECTED'
  | 'OEM_CLAIM_RAISED'
  | 'OEM_RESPONSE_RECEIVED'
  | 'GRN_RECEIVED'
  | 'CHALLAN_CREATED'
  | 'DELIVERY_NOTE_CREATED'
  | 'MATERIAL_DISPATCHED'
  | 'FINANCE_CLEARED'
  | 'CAPA_RAISED'
  | 'CLOSING_NOTE_CREATED'
  | 'CLAIM_SUBMITTED';

export interface ClaimEvent {
  id: string;
  claimId: string;
  eventType: ClaimEventType;
  eventDate: string;
  status: string;
  referenceNo?: string;
  remarks?: string;
  performedBy: string;
  performedByRole?: string;
  createdAt: string;
  documentId?: string;
}

export type ClaimDocumentType =
  | 'CLAIM_NOTE'
  | 'APPROVAL_NOTE'
  | 'OEM_DOCUMENT'
  | 'GRN'
  | 'DELIVERY_NOTE'
  | 'CHALLAN'
  | 'CREDIT_NOTE'
  | 'FINANCE_NOTE'
  | 'CAPA_EVIDENCE'
  | 'CLOSING_NOTE'
  | 'PART_IMAGE'
  | 'MACHINE_LABEL_IMAGE'
  | 'MACHINE_INVOICE'
  | 'PART_INVOICE';

export interface ClaimPartImage {
  id: string;
  claimId: string;
  partId: string;
  srNo: number;
  partNo?: string;
  fileName: string;
  fileUrl: string;
  fileData?: string;
  fileSize?: string;
  uploadedBy: string;
  uploadedAt: string;
  remarks?: string;
}

export interface ClaimPart {
  id: string;
  srNo: number;
  partNo: string;
  description: string;
  qty: number;
  remarks?: string;
  technicalDetails?: string;
  images?: ClaimPartImage[];
  oemDecision?: 'Accepted' | 'Rejected' | 'Pending';
}

export interface ClaimDocument {
  id: string;
  claimId: string;
  partId?: string;
  srNo?: number;
  partNo?: string;
  eventId?: string;
  documentType: ClaimDocumentType;
  documentNo?: string;
  documentDate?: string;
  fileName: string;
  fileUrl?: string;
  fileData?: string;
  uploadedBy: string;
  uploadedAt: string;
  fileSize?: string;
  remarks?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  previousValue?: string;
  newValue?: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  type: string;
  uploadedBy: string;
  uploadedDate: string;
  status: 'Verified' | 'Pending' | 'Rejected' | 'Required';
  fileSize?: string;
}

export interface Claim {
  id: string;
  initiator?: string;
  claimAgainst: string;
  claimAgainstOtherDetails?: string;
  callNo: string;
  callDate: string;
  claimDate: string;
  claimNo: string;
  branch?: string;
  financialYear?: string;
  brand: string;
  customerName: string;
  customerAddress?: string;
  model: string;
  serialNo: string;
  partNo: string;
  description: string;
  problemDescription?: string;
  qty: number;
  machineLabelImage?: ClaimLabelImage;
  parts?: ClaimPart[];
  importInvoiceNo: string;
  importInvoiceDate: string;
  turelTaxInvoiceNo: string;
  turelTaxInvoiceDate: string;
  installationDate: string;
  machineInvoiceRemarks?: string;
  partImportInvoiceNo?: string;
  partImportInvoiceDate?: string;
  partTurelTaxInvoiceNo?: string;
  partTurelTaxInvoiceDate?: string;
  partInvoiceRemarks?: string;
  category: Category;
  categoryOtherRemark?: string;
  remark: string;
  vendorResponse: Response;
  damagedPartInward: YN;
  damagedPartGRNNo: string;
  damagedPartGRNDate: string;
  newPartAtHO: YN;
  hoGRNNo: string;
  hoGRNDate: string;
  claimChallanNo: string;
  challanDate: string;
  newPartAtBranch: YN;
  branchGRNNo: string;
  branchGRNDate: string;
  principalNewPartInwardIn?: PrincipalInwardLocation;
  principalNewPartInwardBranch?: string;
  oemDeliveryTo?: string;
  turelNewPartOutward: YN;
  customerReceiptDate: string;
  oemClaimNo: string;
  oemClaimDate: string;
  oemSettlementExpected: SettlementMethod;
  oemSettlementMethod?: SettlementMethod;
  oemSettlementOtherDetails?: string;
  oemClaimOutcome: Outcome;
  oemOutcomeRemark?: string;
  oemOutcomeRemarks?: Partial<Record<Outcome, string>>;
  oemAcceptedParts?: string;
  oemRejectedParts?: string;
  oemReplacementReceived: YN;
  creditNoteVerified: YN;
  inventoryAdjusted: YN;
  financeReceivableCleared: YN;
  localPurchaseExpenseSettled: YN;
  vendorResponseRemark?: string;
  vendorResponseRemarks?: Partial<Record<Response, string>>;
  interimOption: '' | 'A' | 'B' | 'C';
  branchTransferRequestNo: string;
  branchTransferBranch?: string;
  localPO: string;
  localPOVendor?: string;
  localPurchaseGRN: string;
  localPurchaseGRNDate?: string;
  temporaryLocalPurchaseCost: number | null;
  oemCreditValue: number | null;
  rootCauseBrief: string;
  capaNo: string;
  capaStatus: 'Open' | 'In Progress' | 'Closed' | 'N/A';
  capaRemark?: string;
  capaRemarks?: Partial<Record<'Open' | 'In Progress' | 'Closed', string>>;
  isoClauseRef: string;
  createdAt: string;
  updatedAt: string;
  source: 'DEMO' | 'MANUAL_PILOT' | 'ERP';
  auditLogs?: AuditLog[];
  documents?: DocumentItem[];
  // Extended milestone tracking fields
  approvalStatus?: 'Pending' | 'Approved' | 'Rejected';
  approvedBy?: string;
  approvedDate?: string;
  approvalRemarks?: string;
  // Sequential 2-Level Approval Workflow (Section 3)
  serviceInchargeApproval?: ApprovalLevelRecord;
  importExportApproval?: ApprovalLevelRecord;
  pdfReview?: PdfReviewRecord;
  finalSubmission?: FinalSubmissionRecord;
  approvalHistory?: ApprovalHistoryEntry[];
  deliveryNoteNo?: string;
  deliveryNoteDate?: string;
  closingNoteNo?: string;
  closingNoteDate?: string;
  closureRemarks?: string;
  // Excel Color-Coded Section 4: Automatically Generated Fields
  serviceCallStatusAuto?: 'Open' | 'Closed';
  orgClaimStatusAuto?: 'Open' | 'Closed';
  finalStatusAuto?: string;
  callToChallanDays?: number;
  claimToChallanAgeing?: number;
}

export interface CAPA {
  id: string;
  capaNo: string;
  sourceClaimNo: string;
  dateRaised: string;
  nonconformityDescription: string;
  rootCause5Why: string;
  correctiveAction: string;
  actionOwner: string;
  targetDate: string;
  completionDate: string;
  effectivenessCheckDate: string;
  effectivenessVerified: YN | 'Pending';
  status: 'Open' | 'In Progress' | 'Closed' | 'N/A';
  isoClause: string;
}

export interface Config {
  claimCreationWorkingDays: number;
  oemClaimEntryWorkingDays: number;
  interimSourcingWorkingDays: number;
  oemGRNWorkingDays: number;
  fullClosureCalendarDays: number;
  capaCompletionDays: number;
  approvalRateTarget: number;
  recoveryRateTarget: number;
  breachRateTarget: number;
  mode: 'working' | 'calendar';
}

export const CATEGORIES: Category[] = [
  'Damaged in transit',
  'Broken – Mfg defect',
  'Missing from package',
  'Wrong part shipped',
  'DOA – Dead on Arrival',
  'Defective – Functional',
  'Performance issue',
  'Intermittent fault',
  'Wear & tear',
  'Customer-induced damage',
  'Installation error (team)',
  'Return for credit',
  'Other'
];

export const DEFAULT_CONFIG: Config = {
  claimCreationWorkingDays: 2,
  oemClaimEntryWorkingDays: 1,
  interimSourcingWorkingDays: 3,
  oemGRNWorkingDays: 1,
  fullClosureCalendarDays: 30,
  capaCompletionDays: 30,
  approvalRateTarget: 90,
  recoveryRateTarget: 85,
  breachRateTarget: 10,
  mode: 'working'
};

const catSLA: Partial<Record<Category, number>> = {
  'Damaged in transit': 2,
  'Broken – Mfg defect': 2,
  'Missing from package': 2,
  'Wrong part shipped': 2,
  'DOA – Dead on Arrival': 1,
  'Defective – Functional': 2,
  'Performance issue': 2,
  'Intermittent fault': 2,
  'Installation error (team)': 1
};

export const EVIDENCE_CHECKLIST: Record<Category, string[]> = {
  'Damaged in transit': ['Photo evidence', 'Carrier report'],
  'Broken – Mfg defect': ['Photo / video'],
  'Missing from package': ['Packing list', 'Unboxing photo'],
  'Wrong part shipped': ['Part label photo'],
  'DOA – Dead on Arrival': ['Video of non-operation'],
  'Defective – Functional': ['Diagnostic log'],
  'Performance issue': ['Diagnostic report'],
  'Intermittent fault': ['Diagnostic log ≥3 events'],
  'Wear & tear': ['Service record'],
  'Customer-induced damage': ['Inspection report'],
  'Installation error (team)': ['Technician report'],
  'Return for credit': ['Return authorisation'],
  'Other': ['Supporting inspection / category documentation']
};

export function formatClaimCategoryDisplay(claim: Partial<Claim>): string {
  if (!claim.category) return '';
  if (claim.category === 'Other' && claim.categoryOtherRemark?.trim()) {
    return `Other — ${claim.categoryOtherRemark.trim()}`;
  }
  return claim.category;
}

export function days(a: string, b: string, mode: Config['mode']): number | null {
  if (!a || !b) return null;
  const s = new Date(a + 'T00:00:00Z').getTime(), e = new Date(b + 'T00:00:00Z').getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return null;
  if (mode === 'calendar') return Math.round((e - s) / 86400000);
  let n = 0;
  for (let t = s + 86400000; t <= e; t += 86400000) {
    const d = new Date(t).getUTCDay();
    if (d !== 0 && d !== 6) n++;
  }
  return n;
}

export function gates(c: Claim) {
  return {
    oemClaimNo: !!c.oemClaimNo,
    replacementOrCreditVerified: c.oemReplacementReceived === 'Y' || c.creditNoteVerified === 'Y',
    inventoryAdjusted: c.inventoryAdjusted === 'Y',
    financeCleared: c.financeReceivableCleared === 'Y' && (c.interimOption !== 'C' || c.localPurchaseExpenseSettled === 'Y')
  };
}

export function blockers(c: Claim) {
  const g = gates(c), b: string[] = [];
  if (!g.oemClaimNo) b.push('Gate 1: OEM Claim Number is missing.');
  if (!g.replacementOrCreditVerified) b.push('Gate 2: OEM replacement via Claim GRN or Finance-verified credit note is missing.');
  if (!g.inventoryAdjusted) b.push('Gate 3: Internal inventory adjustment is not confirmed.');
  if (!g.financeCleared) b.push('Gate 4: Finance settlement has not been confirmed.');
  return b;
}

// =============================================================
// TEAM-WISE INPUT PERMISSIONS & AUTOMATIC DERIVATION ENGINE
// Excel Workflow: Service Team -> Input Team -> Store Team -> Yellow Auto
// =============================================================

// Section 1 — Service Team Only (Green / Pale Olive in Excel)
export const SERVICE_TEAM_FIELD_KEYS: (keyof Claim)[] = [
  'initiator',
  'claimAgainst',
  'claimAgainstOtherDetails',
  'callNo',
  'callDate',
  'claimDate',
  'claimNo',
  'branch',
  'financialYear',
  'brand',
  'customerName',
  'customerAddress',
  'model',
  'serialNo',
  'partNo',
  'description',
  'problemDescription',
  'qty',
  'machineLabelImage',
  'parts',
  'category',
  'categoryOtherRemark',
  'remark',
  'approvalStatus',
  'approvedBy',
  'approvedDate',
  'approvalRemarks'
];

// Section 2 — Input Team Only (Light Blue / Periwinkle in Excel)
export const INPUT_TEAM_FIELD_KEYS: (keyof Claim)[] = [
  'importInvoiceNo',
  'importInvoiceDate',
  'turelTaxInvoiceNo',
  'turelTaxInvoiceDate',
  'installationDate',
  'machineInvoiceRemarks',
  'partImportInvoiceNo',
  'partImportInvoiceDate',
  'partTurelTaxInvoiceNo',
  'partTurelTaxInvoiceDate',
  'partInvoiceRemarks',
  'vendorResponse',
  'vendorResponseRemark',
  'vendorResponseRemarks'
];

// Section 3 — Store Team Only (Light Orange / Peach in Excel)
export const STORE_TEAM_FIELD_KEYS: (keyof Claim)[] = [
  'damagedPartInward',
  'damagedPartGRNNo',
  'damagedPartGRNDate',
  'newPartAtHO',
  'hoGRNNo',
  'hoGRNDate',
  'claimChallanNo',
  'challanDate',
  'newPartAtBranch',
  'branchGRNNo',
  'branchGRNDate',
  'principalNewPartInwardIn',
  'principalNewPartInwardBranch',
  'oemDeliveryTo',
  'turelNewPartOutward',
  'customerReceiptDate',
  'deliveryNoteNo',
  'deliveryNoteDate',
  'branchTransferRequestNo',
  'branchTransferBranch',
  'localPO',
  'localPOVendor',
  'localPurchaseGRN',
  'localPurchaseGRNDate',
  'temporaryLocalPurchaseCost'
];

// Section 4 — Yellow Section: Automatically Generated Fields
export const AUTO_GENERATED_FIELD_KEYS: (keyof Claim)[] = [
  'serviceCallStatusAuto',
  'orgClaimStatusAuto',
  'finalStatusAuto',
  'callToChallanDays',
  'claimToChallanAgeing'
];

export interface AutoGeneratedFields {
  serviceCallStatusAuto: 'Open' | 'Closed';
  orgClaimStatusAuto: 'Open' | 'Closed';
  finalStatusAuto: string;
  callToChallanDays: number;
  claimToChallanAgeing: number;
}

export function computeAutoFields(
  c: Partial<Claim>,
  mode: 'working' | 'calendar' = 'calendar'
): AutoGeneratedFields {
  // 1. Service/Installation Call Status (Auto): Closed once part delivered/received or outwarded
  const hasReceived = !!(c.customerReceiptDate && c.customerReceiptDate.trim());
  const isOutwarded = c.turelNewPartOutward === 'Y';
  const serviceCallStatusAuto: 'Open' | 'Closed' = (hasReceived || isOutwarded) ? 'Closed' : 'Open';

  // 2. Organization Claim Status (Auto): Closed when all closure gates pass & formal closing note issued
  const isOrgClosed = !!(
    c.closingNoteNo || 
    (c.source === 'DEMO' && c.oemClaimOutcome === 'Settled' && c.financeReceivableCleared === 'Y')
  );
  const orgClaimStatusAuto: 'Open' | 'Closed' = isOrgClosed ? 'Closed' : 'Open';

  // 3. Final Status (Auto) — Evaluated strictly in 10-rule priority order
  const approval = c.vendorResponse;
  const damagedInwardYes = c.damagedPartInward === 'Y';
  const hoInwardYes = c.newPartAtHO === 'Y';
  const branchInwardYes = c.newPartAtBranch === 'Y';
  const dispatchedYes = c.turelNewPartOutward === 'Y';

  let finalStatusAuto = 'Claim Under Process';
  if (approval === 'Reject') {
    // Priority 1: Claim Approval Status = Reject
    finalStatusAuto = 'Claim Rejected & Closed';
  } else if (approval === 'Pending' && serviceCallStatusAuto === 'Closed') {
    // Priority 2: Claim Approval Status = Pending AND Service Status = Closed
    finalStatusAuto = 'Claim Pending but Service Closed';
  } else if (approval === 'Pending') {
    // Priority 3: Claim Approval Status = Pending
    finalStatusAuto = 'Claim Pending Approval';
  } else if (approval === 'Approved' && !damagedInwardYes) {
    // Priority 4: Claim Approval Status = Approved AND Damaged Part Inward = No
    finalStatusAuto = 'Approved - Awaiting Damaged Part Inward';
  } else if (approval === 'Approved' && damagedInwardYes && !hoInwardYes) {
    // Priority 5: Damaged Part Inward = Yes AND New Part Received at HO = No
    finalStatusAuto = 'Approved - Awaiting New Part at HO';
  } else if (approval === 'Approved' && damagedInwardYes && hoInwardYes && !branchInwardYes) {
    // Priority 6: New Part Received at HO = Yes AND New Part Received at Branch = No
    finalStatusAuto = 'Approved - Awaiting New Part at Branch';
  } else if (approval === 'Approved' && damagedInwardYes && hoInwardYes && branchInwardYes && !dispatchedYes) {
    // Priority 7: New Part Received at Branch = Yes AND Part Dispatched to Customer = No
    finalStatusAuto = 'Approved - Awaiting Part Dispatch to Customer';
  } else if (serviceCallStatusAuto === 'Closed' && orgClaimStatusAuto === 'Open') {
    // Priority 8: Service Status = Closed AND Claim Status = Open
    finalStatusAuto = 'Service Closed but Claim Approval Pending';
  } else if (serviceCallStatusAuto === 'Closed' && orgClaimStatusAuto === 'Closed') {
    // Priority 9: Service Status = Closed AND Claim Status = Closed
    finalStatusAuto = 'Claim Completed & Closed';
  } else {
    // Priority 10: Fallback
    finalStatusAuto = 'Claim Under Process';
  }

  // 4. call to challan (elapsed calendar days between call date and challan date as per Excel formula)
  let callToChallanDays = 0;
  if (c.callDate && c.challanDate) {
    const elapsed = days(c.callDate, c.challanDate, 'calendar');
    callToChallanDays = elapsed !== null && elapsed >= 0 ? elapsed : 0;
  }

  // 5. claim to challan Ageing (elapsed calendar days between claim date and challan date as per Excel formula)
  let claimToChallanAgeing = 0;
  if (c.claimDate && c.challanDate) {
    const elapsed = days(c.claimDate, c.challanDate, 'calendar');
    claimToChallanAgeing = elapsed !== null && elapsed >= 0 ? elapsed : 0;
  }

  return {
    serviceCallStatusAuto,
    orgClaimStatusAuto,
    finalStatusAuto,
    callToChallanDays,
    claimToChallanAgeing
  };
}

export interface TeamValidationResult {
  allowed: boolean;
  violations: string[];
  sanitized: Claim;
}

export function validateTeamFieldChanges(
  incoming: Claim,
  original: Claim | null,
  user: AppUser | null,
  mode: 'working' | 'calendar' = 'calendar'
): TeamValidationResult {
  const sanitized = { ...incoming };
  const auto = computeAutoFields(incoming, mode);

  // Always enforce auto fields are derived strictly and cannot be manually overridden
  sanitized.serviceCallStatusAuto = auto.serviceCallStatusAuto;
  sanitized.orgClaimStatusAuto = auto.orgClaimStatusAuto;
  sanitized.finalStatusAuto = auto.finalStatusAuto;
  sanitized.callToChallanDays = auto.callToChallanDays;
  sanitized.claimToChallanAgeing = auto.claimToChallanAgeing;

  // New claim creation: Service Team or Management/Admin only
  if (!original) {
    if (!user) {
      return { allowed: false, violations: ['Authentication required to register claims.'], sanitized };
    }
    const canCreate = canEditServiceSection(user);
    if (!canCreate) {
      return {
        allowed: false,
        violations: [`User '${user.name}' (${user.role}, Team: ${user.team || 'Unassigned'}) is not authorized to create initial Service Team claim records.`],
        sanitized
      };
    }
    const initL1 = getEffectiveApprovalState(incoming).level1;
    if (incoming.serviceInchargeApproval?.status && incoming.serviceInchargeApproval.status !== 'Pending' && !canApproveServiceIncharge(user)) {
      return {
        allowed: false,
        violations: [`Unauthorized Level 1 approval modification by '${user.name}' (${user.role}). Service In-charge authorization required.`],
        sanitized: { ...sanitized, serviceInchargeApproval: { status: 'Pending' } }
      };
    }
    if (incoming.importExportApproval?.status && incoming.importExportApproval.status !== 'Pending' && initL1.status !== 'Approved') {
      return {
        allowed: false,
        violations: [`Sequential Approval Violation: Level 1 (Service In-charge) approval is mandatory before Import & Export In-charge can process or approve.`],
        sanitized: { ...sanitized, importExportApproval: { status: 'Pending' } }
      };
    }
    if (incoming.finalSubmission?.status === 'Submitted') {
      return {
        allowed: false,
        violations: [`Final Submission Violation: Claims must be approved (Level 1 & Level 2) and PDF-reviewed before submission.`],
        sanitized: { ...sanitized, finalSubmission: { status: 'Not Submitted' } }
      };
    }
    if (sanitized.principalNewPartInwardIn === 'Head Office') {
      sanitized.principalNewPartInwardBranch = '';
    }
    if (sanitized.category !== 'Other') {
      sanitized.categoryOtherRemark = '';
    }
    return { allowed: true, violations: [], sanitized };
  }

  // Claim edits
  if (!user) {
    return { allowed: false, violations: ['Authentication required to modify claims.'], sanitized };
  }

  const isChanged = (key: keyof Claim) => {
    const origVal = original[key];
    const newVal = incoming[key];
    if (origVal === newVal) return false;
    if ((origVal === null || origVal === undefined || origVal === '') && 
        (newVal === null || newVal === undefined || newVal === '')) {
      return false;
    }
    if (typeof origVal === 'object' || typeof newVal === 'object') {
      return JSON.stringify(origVal) !== JSON.stringify(newVal);
    }
    return origVal !== newVal;
  };

  const violations: string[] = [];

  // Enforce Two-Level Sequential Approval & PDF Review/Submit rules for ALL users (including Admin/ERP)
  const APPROVAL_KEYS: (keyof Claim)[] = ['serviceInchargeApproval', 'importExportApproval', 'pdfReview', 'finalSubmission', 'approvalHistory'];
  const origEffective = getEffectiveApprovalState(original);

  const isMeaningfulApprovalChange = (
    origRecord: ApprovalLevelRecord | undefined,
    incRecord: ApprovalLevelRecord | undefined
  ) => {
    const oStatus = origRecord?.status ?? 'Pending';
    const iStatus = incRecord?.status ?? 'Pending';
    return (
      oStatus !== iStatus ||
      (origRecord?.actionBy ?? '') !== (incRecord?.actionBy ?? '') ||
      (origRecord?.remarks ?? '') !== (incRecord?.remarks ?? '')
    );
  };

  if (isMeaningfulApprovalChange(original.serviceInchargeApproval, incoming.serviceInchargeApproval)) {
    if (!canApproveServiceIncharge(user)) {
      violations.push(`Unauthorized Level 1 approval modification by '${user.name}' (${user.role}). Service In-charge authorization required.`);
      sanitized.serviceInchargeApproval = original.serviceInchargeApproval;
    }
  }

  const effectiveL1AfterCheck = sanitized.serviceInchargeApproval || origEffective.level1;
  const rawIncomingL2Status = incoming.importExportApproval?.status;
  if (isMeaningfulApprovalChange(original.importExportApproval, incoming.importExportApproval)) {
    if (!canApproveImportExportIncharge(user)) {
      violations.push(`Unauthorized Level 2 approval modification by '${user.name}' (${user.role}). Import & Export In-charge authorization required.`);
      sanitized.importExportApproval = original.importExportApproval;
    } else if (rawIncomingL2Status && rawIncomingL2Status !== 'Pending' && effectiveL1AfterCheck.status !== 'Approved') {
      violations.push(`Sequential Approval Violation: Level 1 (Service In-charge) approval is mandatory before Import & Export In-charge can process or approve.`);
      sanitized.importExportApproval = original.importExportApproval;
    }
  }

  // Never allow rejected or unapproved Level 1 claim to hold non-Pending Level 2 state
  if (effectiveL1AfterCheck.status !== 'Approved' && (sanitized.importExportApproval?.status && sanitized.importExportApproval.status !== 'Pending')) {
    sanitized.importExportApproval = original.importExportApproval?.status === 'Pending'
      ? original.importExportApproval
      : { status: 'Pending' };
  }

  // Normalize conditional inward branch when Head Office is selected
  if (sanitized.principalNewPartInwardIn === 'Head Office') {
    sanitized.principalNewPartInwardBranch = '';
  }
  if (sanitized.category !== 'Other') {
    sanitized.categoryOtherRemark = '';
  }

  // Enforce PDF Review + Final Submission Stage 3 & Stage 4 integrity
  const origSubStatus = original.finalSubmission?.status ?? 'Not Submitted';
  const incSubStatus = incoming.finalSubmission?.status ?? 'Not Submitted';
  const isSubmissionModified =
    origSubStatus !== incSubStatus ||
    (original.finalSubmission?.submittedBy ?? '') !== (incoming.finalSubmission?.submittedBy ?? '') ||
    (original.finalSubmission?.pdfSnapshotHash ?? '') !== (incoming.finalSubmission?.pdfSnapshotHash ?? '');

  if (isSubmissionModified) {
    if (!canSubmitApprovedClaim(user)) {
      violations.push(`Unauthorized final submission modification by '${user.name}' (${user.role}).`);
      sanitized.finalSubmission = original.finalSubmission;
    } else if (origSubStatus === 'Submitted') {
      violations.push('Duplicate Submission Blocked: This claim has already been submitted.');
      sanitized.finalSubmission = original.finalSubmission;
    } else if (incSubStatus === 'Submitted') {
      const effectiveL2AfterCheck = sanitized.importExportApproval || origEffective.level2;
      const expectedHash = computeClaimPdfSnapshotHash(sanitized);
      if (effectiveL1AfterCheck.status !== 'Approved' || effectiveL2AfterCheck.status !== 'Approved') {
        violations.push('Sequential Workflow Violation: Level 1 and Level 2 approvals must be completed before Review and Submit.');
        sanitized.finalSubmission = original.finalSubmission;
      } else if (!sanitized.pdfReview?.reviewed || sanitized.pdfReview.snapshotHash !== expectedHash) {
        violations.push('PDF Review Required: Claims Sheet PDF must be generated and reviewed for the latest saved claim details before submitting.');
        sanitized.finalSubmission = original.finalSubmission;
      }
    }
  }

  // System Administrator role has unrestricted access across data sections (subject to sequential approval gate above)
  if (user.role === 'Admin/ERP') {
    return {
      allowed: violations.length === 0,
      violations,
      sanitized
    };
  }

  const team = getUserTeam(user);
  const canService = canEditServiceSection(user);
  const canInput = canEditInputSection(user);
  const canStore = canEditStoreSection(user);
  const canApproveAnyLevel = canApproveServiceIncharge(user) || canApproveImportExportIncharge(user);

  // If user has no edit permissions for ANY section (e.g. Viewer, Inactive), reject any modifications
  if (!canService && !canInput && !canStore && !canApproveAnyLevel) {
    const modifiedKeys = (Object.keys(incoming) as (keyof Claim)[]).filter(k => 
      !AUTO_GENERATED_FIELD_KEYS.includes(k) && !APPROVAL_KEYS.includes(k) && isChanged(k)
    );
    if (modifiedKeys.length > 0) {
      return {
        allowed: false,
        violations: [`User '${user.name}' (${user.role}) is not authorized to edit claim data. Attempted modifications to: ${modifiedKeys.join(', ')}`],
        sanitized: { ...original, ...auto }
      };
    }
  }

  // Section 1: Service Team Only
  if (!canService) {
    for (const key of SERVICE_TEAM_FIELD_KEYS) {
      if (isChanged(key)) {
        violations.push(`Unauthorized modification to Service Team field '${String(key)}' by ${team}. Reverting to saved value.`);
        (sanitized as any)[key] = original[key];
      }
    }
  }

  // Section 2: Input Team Only
  if (!canInput) {
    for (const key of INPUT_TEAM_FIELD_KEYS) {
      if (isChanged(key)) {
        violations.push(`Unauthorized modification to Input Team field '${String(key)}' by ${team}. Reverting to saved value.`);
        (sanitized as any)[key] = original[key];
      }
    }
  }

  // Section 3: Store Team Only
  if (!canStore) {
    for (const key of STORE_TEAM_FIELD_KEYS) {
      if (isChanged(key)) {
        violations.push(`Unauthorized modification to Store Team field '${String(key)}' by ${team}. Reverting to saved value.`);
        (sanitized as any)[key] = original[key];
      }
    }
  }

  return {
    allowed: violations.length === 0,
    violations,
    sanitized
  };
}

export function derived(c: Claim, cfg: Config) {
  const g = gates(c), b = blockers(c);
  const eligible = !b.length;
  // Final closure requires all 4 gates to pass AND the formal closing note to be generated
  const closed = eligible && (!!c.closingNoteNo || (c.source === 'DEMO' && c.oemClaimOutcome === 'Settled' && c.financeReceivableCleared === 'Y'));
  
  let status = 'Created';
  if (closed) status = 'Closed';
  else if (eligible) status = 'Closure Eligible (Pending Closing Note)';
  else if (c.capaNo && c.capaStatus !== 'Closed' && c.capaStatus !== 'N/A') status = 'CAPA Raised';
  else if (c.oemClaimOutcome === 'Rejected') status = 'OEM Claim Rejected';
  else if (!c.oemClaimNo) status = 'Created';
  else if (c.oemReplacementReceived === 'Y' || c.creditNoteVerified === 'Y') {
    status = c.newPartAtHO === 'Y' && c.newPartAtBranch !== 'Y' 
      ? 'New Part at Head Office' 
      : c.newPartAtBranch === 'Y' && c.turelNewPartOutward !== 'Y' 
      ? 'New Part at Branch' 
      : 'OEM Settlement Received';
  } else if (c.turelNewPartOutward === 'Y') {
    status = c.customerReceiptDate ? 'OEM Settlement Pending' : 'Material Dispatched';
  } else if (c.interimOption) {
    status = 'In Process – Interim Sourcing';
  } else {
    status = 'OEM Claim Raised';
  }

  const target = catSLA[c.category] ?? null;
  const actual = c.challanDate ? days(c.claimDate, c.challanDate, cfg.mode) : null;
  const auto = computeAutoFields(c, cfg.mode);

  return {
    status,
    final: closed ? 'Closed' : 'Open',
    g,
    b,
    eligible,
    callStatus: c.customerReceiptDate ? 'Closed' : 'Open',
    claimToChallan: actual,
    callToChallan: c.challanDate ? days(c.callDate, c.challanDate, cfg.mode) : null,
    target,
    sla: actual === null || target === null ? null : actual > target,
    missingEvidence: EVIDENCE_CHECKLIST[c.category] || [],
    auto,
    serviceCallStatusAuto: auto.serviceCallStatusAuto,
    orgClaimStatusAuto: auto.orgClaimStatusAuto,
    finalStatusAuto: auto.finalStatusAuto,
    callToChallanDays: auto.callToChallanDays,
    claimToChallanAgeing: auto.claimToChallanAgeing
  };
}

export function validate(c: Partial<Claim>, all: Claim[] = [], self?: string) {
  const e: Record<string, string> = {};

  // Auto-sync scalar description/qty when parts breakdown exists; keep Customer/Product partNo independent (Change 2)
  if (c.parts && c.parts.length > 0) {
    if (!c.description && c.parts[0]?.description) c.description = c.parts[0].description;
    if ((!c.qty || c.qty < 1) && c.parts[0]?.qty) {
      c.qty = c.parts.reduce((sum, p) => sum + (Number(p.qty) || 0), 0);
    }
  }

  // Non-mandatory integrity validations (duplicate claimNo & chronological dates when provided)
  if (c.claimNo && all.some(x => x.id !== self && x.claimNo.toLowerCase() === c.claimNo!.toLowerCase())) {
    e.claimNo = 'Duplicate Claim No.';
  }
  if (c.callDate && c.claimDate && c.claimDate < c.callDate) {
    e.claimDate = 'Claim Date cannot precede Call Date';
  }
  if (c.claimDate && c.challanDate && c.challanDate < c.claimDate) {
    e.challanDate = 'Challan Date cannot precede Claim Date';
  }
  if (c.challanDate && c.customerReceiptDate && c.customerReceiptDate < c.challanDate) {
    e.customerReceiptDate = 'Customer Receipt Date cannot precede Challan Date';
  }
  return e;
}

// -------------------------------------------------------------
// CLAIM NUMBER GENERATION, REGISTRY & NUMERICAL ORDERING ENGINE
// Format: CLM-TSC-BranchName-BrandName-FinancialYear-SequentialNumber
// -------------------------------------------------------------

export const BRANCH_PREFIXES: Record<string, string> = {
  'Mumbai HO': 'MUM',
  'MUM': 'MUM',
  'Delhi / NCR': 'DEL',
  'DEL': 'DEL',
  'Bengaluru': 'BLR',
  'BLR': 'BLR',
  'Tirupur': 'TPR',
  'TPR': 'TPR',
  'Surat': 'SUR',
  'SUR': 'SUR',
  'Ahmedabad': 'AHM',
  'AHM': 'AHM',
  'Kolkata': 'KOL',
  'KOL': 'KOL',
  'Chennai': 'CHN',
  'CHN': 'CHN',
  'Ludhiana': 'LDH',
  'LDH': 'LDH',
  'Jaipur': 'JPR',
  'JPR': 'JPR'
};

export function getBranchCode(branch?: string): string {
  if (!branch) return 'MUM';
  const trimmed = branch.trim();
  if (BRANCH_PREFIXES[trimmed]) return BRANCH_PREFIXES[trimmed];
  const upper = trimmed.toUpperCase();
  for (const [k, v] of Object.entries(BRANCH_PREFIXES)) {
    if (upper.includes(k.toUpperCase()) || upper.includes(v)) return v;
  }
  return upper.replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'MUM';
}

export function normalizeBrandCode(brand?: string): string {
  const b = (brand || '').trim().toLowerCase();
  if (b.includes('durkopp') || b.includes('dürkopp') || b.includes('adler')) return 'DURKOPP';
  if (b.includes('vibemac')) return 'VIBEMAC';
  if (b.includes('brother')) return 'BROTHER';
  if (b.includes('juki')) return 'JUKI';
  if (b.includes('typical')) return 'TYPICAL';
  const clean = (brand || 'VIBEMAC').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean || 'VIBEMAC';
}

export const FINANCIAL_YEARS = ['2026-27', '2025-26', '2024-25', '2027-28'] as const;

export function getFinancialYear(dateStr?: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (isNaN(d.getTime())) return '2026-27';
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1 to 12
  const startYear = month >= 4 ? year : year - 1;
  const endYear = (startYear + 1) % 100;
  return `${startYear}-${String(endYear).padStart(2, '0')}`;
}

export interface ParsedClaimNumber {
  branchCode: string;
  brandCode: string;
  financialYear: string;
  sequenceNumber: number;
}

export function parseClaimNumber(claimNo: string): ParsedClaimNumber | null {
  if (!claimNo) return null;
  // Match standard format: CLM-TSC-<Branch>-<Brand>-<FY>-<Seq>
  // Example: CLM-TSC-MUM-VIBEMAC-2026-27-001
  const m1 = claimNo.match(/^CLM-TSC-([A-Za-z0-9]+)-([A-Za-z0-9_-]+)-(\d{4}-\d{2})-(\d+)$/);
  if (m1) {
    return {
      branchCode: m1[1].toUpperCase(),
      brandCode: m1[2].toUpperCase(),
      financialYear: m1[3],
      sequenceNumber: parseInt(m1[4], 10)
    };
  }
  // Match 2-digit FY legacy format: CLM-TSC-LDH-TY-25-26-001
  const m2 = claimNo.match(/^CLM-TSC-([A-Za-z0-9]+)-([A-Za-z0-9_-]+)-(\d{2}-\d{2})-(\d+)$/);
  if (m2) {
    return {
      branchCode: m2[1].toUpperCase(),
      brandCode: m2[2].toUpperCase(),
      financialYear: `20${m2[3]}`,
      sequenceNumber: parseInt(m2[4], 10)
    };
  }
  return null;
}

export const CLAIM_SEQUENCE_REGISTRY_KEY = 'tsc.claim_sequence_registry';

export function getSequenceRegistry(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(CLAIM_SEQUENCE_REGISTRY_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function saveSequenceRegistry(reg: Record<string, number>): void {
  try {
    localStorage.setItem(CLAIM_SEQUENCE_REGISTRY_KEY, JSON.stringify(reg));
  } catch (e) {
    console.error('Failed to save sequence registry', e);
  }
}

export function getNextSequence(
  branch: string,
  brand: string,
  financialYear: string,
  existingClaims: Claim[] = []
): number {
  const branchCode = getBranchCode(branch);
  const brandCode = normalizeBrandCode(brand);
  const fy = financialYear.trim();
  const comboKey = `${branchCode}_${brandCode}_${fy}`;

  // 1. Scan all existing claims for this combination
  let maxFromClaims = 0;
  for (const cl of existingClaims) {
    const parsed = parseClaimNumber(cl.claimNo);
    if (parsed) {
      if (
        parsed.branchCode === branchCode &&
        parsed.brandCode === brandCode &&
        parsed.financialYear === fy
      ) {
        if (parsed.sequenceNumber > maxFromClaims) {
          maxFromClaims = parsed.sequenceNumber;
        }
      }
    }
  }

  // 2. Read registry of issued sequences (ensures deleted/cancelled numbers are never reused)
  const reg = getSequenceRegistry();
  const maxFromReg = reg[comboKey] || 0;

  const currentMax = Math.max(maxFromClaims, maxFromReg);
  return currentMax + 1;
}

export function formatClaimNumber(
  branch: string,
  brand: string,
  financialYear: string,
  seq: number
): string {
  const branchCode = getBranchCode(branch);
  const brandCode = normalizeBrandCode(brand);
  const fy = financialYear.trim();
  const seqStr = String(seq).padStart(3, '0');
  return `CLM-TSC-${branchCode}-${brandCode}-${fy}-${seqStr}`;
}

export function generateNextClaimNumber(
  branch: string,
  brand: string,
  financialYear: string,
  existingClaims: Claim[] = []
): string {
  const seq = getNextSequence(branch, brand, financialYear, existingClaims);
  return formatClaimNumber(branch, brand, financialYear, seq);
}

export function commitClaimSequence(claimNo: string): void {
  const parsed = parseClaimNumber(claimNo);
  if (!parsed) return;
  const comboKey = `${parsed.branchCode}_${parsed.brandCode}_${parsed.financialYear}`;
  const reg = getSequenceRegistry();
  if (!reg[comboKey] || parsed.sequenceNumber > reg[comboKey]) {
    reg[comboKey] = parsed.sequenceNumber;
    saveSequenceRegistry(reg);
  }
}

export function compareClaimNumbers(aClaim: Claim, bClaim: Claim): number {
  const a = parseClaimNumber(aClaim.claimNo);
  const b = parseClaimNumber(bClaim.claimNo);

  if (a && b) {
    const aKey = `${a.branchCode}_${a.brandCode}_${a.financialYear}`;
    const bKey = `${b.branchCode}_${b.brandCode}_${b.financialYear}`;

    if (aKey === bKey) {
      // Ascending numerical order within the same combination
      return a.sequenceNumber - b.sequenceNumber;
    }
    return aKey.localeCompare(bKey);
  }

  if (a && !b) return -1;
  if (!a && b) return 1;
  return (aClaim.claimNo || '').localeCompare(bClaim.claimNo || '');
}

// -------------------------------------------------------------
// FULL CLAIM REGISTER EXCEL REPORT EXPORT SPECIFICATION
// Exact column order matching Claim_Workflow_Advanced_Software.xlsx
// -------------------------------------------------------------

export const FULL_CLAIM_REGISTER_EXCEL_COLUMNS = [
  'Sr No',
  'Claim against',
  'Call no',
  'Call date',
  'Claim Date',
  'Claim No.',
  'Brand',
  'Customer Name',
  'Model',
  'Serial No.',
  'Part No.',
  'Description',
  'Qty',
  'Remark',
  'Import Invoice No',
  'Import Invoice Date',
  'Turel Tax Invoice Number',
  'Turel Tax Invoice Date',
  'Customer Response on Claim Status',
  'Customer Damaged Part Inward',
  'GRN no',
  'GRN date',
  'Principal New Part Inward in Head Office',
  'GRN no',
  'GRN date',
  'Claim Challan No',
  'Challan date',
  'Principal New Part Inward in Claimed Branch Office',
  'GRN no',
  'GRN date',
  'Turel New Part Outward',
  'Customer receipt Date',
  'Service/Installation Call Status (Auto)',
  'Organization Claim Status (Auto)',
  'Final Status (Auto)',
  'call to challan',
  'claim to challan Ageing'
] as const;

export function formatExportYN(v: string | undefined | null): string {
  if (!v) return '';
  const trimmed = String(v).trim().toLowerCase();
  if (trimmed === 'y' || trimmed === 'yes') return 'Yes';
  if (trimmed === 'n' || trimmed === 'no') return 'No';
  return String(v);
}

export function buildFullClaimRegisterRow(
  c: Claim,
  index: number,
  config?: Config
): (string | number)[] {
  const auto = computeAutoFields(c, config?.mode || 'calendar');
  return [
    index + 1,                                            // 1. Sr No
    c.claimAgainst || '',                                 // 2. Claim against
    c.callNo || '',                                       // 3. Call no
    c.callDate || '',                                     // 4. Call date
    c.claimDate || '',                                    // 5. Claim Date
    c.claimNo || '',                                      // 6. Claim No.
    c.brand || '',                                        // 7. Brand
    c.customerName || '',                                 // 8. Customer Name
    c.model || '',                                        // 9. Model
    c.serialNo || '',                                     // 10. Serial No.
    c.partNo || '',                                       // 11. Part No.
    c.description || '',                                  // 12. Description
    c.qty ?? '',                                          // 13. Qty
    c.remark || '',                                       // 14. Remark
    c.importInvoiceNo || '',                              // 15. Import Invoice No
    c.importInvoiceDate || '',                            // 16. Import Invoice Date
    c.turelTaxInvoiceNo || '',                            // 17. Turel Tax Invoice Number
    c.turelTaxInvoiceDate || '',                          // 18. Turel Tax Invoice Date
    c.vendorResponse || '',                               // 19. Customer Response on Claim Status
    formatExportYN(c.damagedPartInward),                  // 20. Customer Damaged Part Inward
    c.damagedPartGRNNo || '',                             // 21. GRN no (Damaged Part)
    c.damagedPartGRNDate || '',                           // 22. GRN date (Damaged Part)
    formatExportYN(c.newPartAtHO),                        // 23. Principal New Part Inward in Head Office
    c.hoGRNNo || '',                                      // 24. GRN no (HO)
    c.hoGRNDate || '',                                    // 25. GRN date (HO)
    c.claimChallanNo || '',                               // 26. Claim Challan No
    c.challanDate || '',                                  // 27. Challan date
    formatExportYN(c.newPartAtBranch),                    // 28. Principal New Part Inward in Claimed Branch Office
    c.branchGRNNo || '',                                  // 29. GRN no (Branch)
    c.branchGRNDate || '',                                // 30. GRN date (Branch)
    formatExportYN(c.turelNewPartOutward),                // 31. Turel New Part Outward
    c.customerReceiptDate || '',                          // 32. Customer receipt Date
    auto.serviceCallStatusAuto,                           // 33. Service/Installation Call Status (Auto)
    auto.orgClaimStatusAuto,                              // 34. Organization Claim Status (Auto)
    auto.finalStatusAuto,                                 // 35. Final Status (Auto)
    auto.callToChallanDays,                               // 36. call to challan
    auto.claimToChallanAgeing                             // 37. claim to challan Ageing
  ];
}

// -------------------------------------------------------------
// DYNAMIC OUTCOME / DECISION REMARK TRANSITION HELPERS
// Keeps per-option remarks isolated and clears stale details.
// -------------------------------------------------------------

export function applyOemOutcomeChange(prev: Claim, newOutcome: Outcome): Claim {
  const prevMap: Partial<Record<Outcome, string>> = { ...(prev.oemOutcomeRemarks || {}) };
  if (prev.oemOutcomeRemark !== undefined && prev.oemClaimOutcome) {
    prevMap[prev.oemClaimOutcome] = prev.oemOutcomeRemark;
  }

  const nextRemark = prevMap[newOutcome] ?? '';
  const updated: Claim = {
    ...prev,
    oemClaimOutcome: newOutcome,
    oemOutcomeRemarks: prevMap,
    oemOutcomeRemark: nextRemark
  };

  if (newOutcome === 'Settled') {
    const method = prev.oemSettlementMethod || prev.oemSettlementExpected || '';
    updated.oemSettlementExpected = method;
    updated.oemSettlementMethod = method;
    if (method !== 'Others') {
      updated.oemSettlementOtherDetails = '';
    }
    updated.oemAcceptedParts = '';
    updated.oemRejectedParts = '';
  } else if (newOutcome === 'Rejected') {
    updated.oemSettlementExpected = '';
    updated.oemSettlementMethod = '';
    updated.oemSettlementOtherDetails = '';
    updated.oemAcceptedParts = '';
    updated.oemRejectedParts = '';
  } else if (newOutcome === 'Pending') {
    updated.oemSettlementMethod = '';
    if (updated.oemSettlementExpected !== 'Others') {
      updated.oemSettlementOtherDetails = '';
    }
    updated.oemAcceptedParts = '';
    updated.oemRejectedParts = '';
  } else if (newOutcome === 'Partial') {
    updated.oemSettlementMethod = '';
    if (updated.oemSettlementExpected !== 'Others') {
      updated.oemSettlementOtherDetails = '';
    }
  }

  return updated;
}

export function applyOemOutcomeRemarkChange(prev: Claim, text: string): Claim {
  return {
    ...prev,
    oemOutcomeRemark: text,
    oemOutcomeRemarks: {
      ...(prev.oemOutcomeRemarks || {}),
      [prev.oemClaimOutcome]: text
    }
  };
}

export function applyOemSettlementChange(prev: Claim, method: SettlementMethod): Claim {
  return {
    ...prev,
    oemSettlementExpected: method,
    oemSettlementMethod: prev.oemClaimOutcome === 'Settled' ? method : '',
    oemSettlementOtherDetails: method === 'Others' ? (prev.oemSettlementOtherDetails || '') : ''
  };
}

export function applyVendorResponseChange(prev: Claim, newResponse: Response): Claim {
  const prevMap: Partial<Record<Response, string>> = { ...(prev.vendorResponseRemarks || {}) };
  if (prev.vendorResponseRemark !== undefined && prev.vendorResponse && prev.vendorResponse !== 'Pending') {
    prevMap[prev.vendorResponse] = prev.vendorResponseRemark;
  }

  return {
    ...prev,
    vendorResponse: newResponse,
    vendorResponseRemarks: prevMap,
    vendorResponseRemark: newResponse === 'Pending' ? '' : (prevMap[newResponse] ?? '')
  };
}

export function applyVendorResponseRemarkChange(prev: Claim, text: string): Claim {
  return {
    ...prev,
    vendorResponseRemark: text,
    vendorResponseRemarks: {
      ...(prev.vendorResponseRemarks || {}),
      [prev.vendorResponse]: text
    }
  };
}

export function applyCapaStatusChange(prev: Claim, newStatus: Claim['capaStatus']): Claim {
  const prevMap: Partial<Record<'Open' | 'In Progress' | 'Closed', string>> = { ...(prev.capaRemarks || {}) };
  if (prev.capaRemark !== undefined && prev.capaStatus && prev.capaStatus !== 'N/A') {
    prevMap[prev.capaStatus] = prev.capaRemark;
  }

  return {
    ...prev,
    capaStatus: newStatus,
    capaRemarks: prevMap,
    capaRemark: newStatus === 'N/A' ? '' : (prevMap[newStatus] ?? '')
  };
}

export function applyCapaRemarkChange(prev: Claim, text: string): Claim {
  if (prev.capaStatus === 'N/A') {
    return { ...prev, capaRemark: text };
  }
  return {
    ...prev,
    capaRemark: text,
    capaRemarks: {
      ...(prev.capaRemarks || {}),
      [prev.capaStatus]: text
    }
  };
}

const STATUS_TRIGGER_LABELS: { key: keyof Claim; label: string }[] = [
  { key: 'vendorResponse', label: 'OEM response' },
  { key: 'damagedPartInward', label: 'Damaged Part Inward' },
  { key: 'newPartAtHO', label: 'New Part at HO' },
  { key: 'newPartAtBranch', label: 'New Part at Branch' },
  { key: 'turelNewPartOutward', label: 'Part Dispatched to Customer' },
  { key: 'customerReceiptDate', label: 'Customer Receipt Date' },
  { key: 'closingNoteNo', label: 'Closing Note' },
  { key: 'oemClaimOutcome', label: 'OEM Claim Outcome' },
  { key: 'financeReceivableCleared', label: 'Finance Cleared' }
];

export function buildAutomatedStatusHistoryEntry(
  previousClaim: Claim | null,
  nextClaim: Claim,
  user?: AppUser | null
): AuditLog | null {
  const prevStatus = previousClaim
    ? (previousClaim.finalStatusAuto || computeAutoFields(previousClaim).finalStatusAuto)
    : null;
  const nextStatus = nextClaim.finalStatusAuto || computeAutoFields(nextClaim).finalStatusAuto;

  if (prevStatus !== null && prevStatus === nextStatus) {
    return null;
  }

  const changedTriggers = previousClaim
    ? STATUS_TRIGGER_LABELS
        .filter(({ key }) => (previousClaim[key] || '') !== (nextClaim[key] || ''))
        .map(({ label }) => label)
    : [];

  const triggerSuffix = changedTriggers.length > 0
    ? ` (${changedTriggers.join(', ')})`
    : '';

  return {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
    user: user ? `${user.name} (${user.role})` : 'System',
    action: `Automated Claim Status Changed${triggerSuffix}`,
    previousValue: prevStatus ?? 'New Claim',
    newValue: nextStatus
  };
}

// -------------------------------------------------------------
// SEQUENTIAL TWO-LEVEL APPROVAL WORKFLOW (SECTION 3)
// Level 1: Service In-charge -> Level 2: Import & Export In-charge
// -------------------------------------------------------------

export function computeClaimPdfSnapshotHash(claim: Partial<Claim>): string {
  const inwardIn =
    claim.principalNewPartInwardIn ||
    (claim.newPartAtBranch === 'Y' && claim.newPartAtHO !== 'Y' ? 'Branch' : 'Head Office');

  const payload = {
    claimNo: (claim.claimNo || '').trim(),
    initiator: (claim.initiator || '').trim(),
    claimAgainst: (claim.claimAgainst || '').trim(),
    claimAgainstOtherDetails: (claim.claimAgainstOtherDetails || '').trim(),
    callNo: (claim.callNo || '').trim(),
    callDate: (claim.callDate || '').trim(),
    claimDate: (claim.claimDate || '').trim(),
    branch: (claim.branch || '').trim(),
    brand: (claim.brand || '').trim(),
    customerName: (claim.customerName || '').trim(),
    customerAddress: (claim.customerAddress || '').trim(),
    model: (claim.model || '').trim(),
    serialNo: (claim.serialNo || '').trim(),
    partNo: (claim.partNo || '').trim(),
    problemDescription: (claim.problemDescription || '').trim(),
    importInvoiceNo: (claim.importInvoiceNo || '').trim(),
    importInvoiceDate: (claim.importInvoiceDate || '').trim(),
    turelTaxInvoiceNo: (claim.turelTaxInvoiceNo || '').trim(),
    turelTaxInvoiceDate: (claim.turelTaxInvoiceDate || '').trim(),
    partImportInvoiceNo: (claim.partImportInvoiceNo || '').trim(),
    partImportInvoiceDate: (claim.partImportInvoiceDate || '').trim(),
    partTurelTaxInvoiceNo: (claim.partTurelTaxInvoiceNo || '').trim(),
    partTurelTaxInvoiceDate: (claim.partTurelTaxInvoiceDate || '').trim(),
    principalNewPartInwardIn: inwardIn,
    principalNewPartInwardBranch: inwardIn === 'Branch' ? (claim.principalNewPartInwardBranch || '').trim() : '',
    oemDeliveryTo: (claim.oemDeliveryTo || '').trim(),
    parts: (claim.parts || []).map(p => ({
      srNo: p.srNo,
      partNo: p.partNo || '',
      description: p.description || '',
      qty: p.qty,
      technicalDetails: p.technicalDetails || '',
      images: (p.images || []).map(img => img.id || img.fileName)
    })),
    level1: claim.serviceInchargeApproval?.status || claim.approvalStatus || 'Pending',
    level2: claim.importExportApproval?.status || 'Pending'
  };

  const json = JSON.stringify(payload);
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `snap-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export interface EffectiveApprovalState {
  level1: ApprovalLevelRecord;
  level2: ApprovalLevelRecord;
  currentStage:
    | 'Level 1 Pending (Service In-charge)'
    | 'Rejected at Level 1 (Service In-charge)'
    | 'Level 2 Pending (Import & Export In-charge)'
    | 'Rejected at Level 2 (Import & Export In-charge)'
    | 'Fully Approved (Level 1 & Level 2)'
    | 'Submitted (Finalized)';
  canProceedToLevel2: boolean;
  isFullyApproved: boolean;
  pdfReviewedForCurrentData: boolean;
  isSubmitted: boolean;
  canGeneratePdf: boolean;
  canSubmitFinal: boolean;
}

export function getEffectiveApprovalState(claim: Partial<Claim>): EffectiveApprovalState {
  // Backward compatibility: map legacy approvalStatus only if Level 1 record is absent
  let level1: ApprovalLevelRecord;
  if (claim.serviceInchargeApproval) {
    level1 = claim.serviceInchargeApproval;
  } else if (claim.approvalStatus === 'Approved' || claim.approvalStatus === 'Rejected') {
    level1 = {
      status: claim.approvalStatus,
      actionBy: claim.approvedBy,
      actionAt: claim.approvedDate,
      remarks: claim.approvalRemarks
    };
  } else {
    level1 = { status: 'Pending' };
  }

  const level2: ApprovalLevelRecord =
    level1.status === 'Approved'
      ? (claim.importExportApproval || { status: 'Pending' })
      : { status: 'Pending' };

  const isFullyApproved = level1.status === 'Approved' && level2.status === 'Approved';
  const currentHash = computeClaimPdfSnapshotHash(claim);
  const pdfReviewedForCurrentData = !!(
    isFullyApproved &&
    claim.pdfReview?.reviewed &&
    claim.pdfReview.snapshotHash === currentHash
  );
  const isSubmitted = !!(isFullyApproved && claim.finalSubmission?.status === 'Submitted');

  let currentStage: EffectiveApprovalState['currentStage'] = 'Level 1 Pending (Service In-charge)';
  if (level1.status === 'Rejected') {
    currentStage = 'Rejected at Level 1 (Service In-charge)';
  } else if (level1.status !== 'Approved') {
    currentStage = 'Level 1 Pending (Service In-charge)';
  } else if (level2.status === 'Rejected') {
    currentStage = 'Rejected at Level 2 (Import & Export In-charge)';
  } else if (level2.status !== 'Approved') {
    currentStage = 'Level 2 Pending (Import & Export In-charge)';
  } else if (isSubmitted) {
    currentStage = 'Submitted (Finalized)';
  } else {
    currentStage = 'Fully Approved (Level 1 & Level 2)';
  }

  return {
    level1,
    level2,
    currentStage,
    canProceedToLevel2: level1.status === 'Approved',
    isFullyApproved,
    pdfReviewedForCurrentData,
    isSubmitted,
    canGeneratePdf: isFullyApproved,
    canSubmitFinal: isFullyApproved && pdfReviewedForCurrentData && !isSubmitted
  };
}

export interface ApprovalActionResult {
  success: boolean;
  error?: string;
  updatedClaim?: Claim;
}

export function executeApprovalAction(
  claim: Claim,
  level: 1 | 2,
  decision: 'Approved' | 'Rejected',
  user: AppUser | null | undefined,
  remarks?: string
): ApprovalActionResult {
  if (!user || user.status === 'Inactive') {
    return {
      success: false,
      error: 'Authentication with an Active user account is required to record approvals.'
    };
  }

  const timestamp = new Date().toISOString();
  const effective = getEffectiveApprovalState(claim);

  if (level === 1) {
    if (!canApproveServiceIncharge(user)) {
      return {
        success: false,
        error: `Access Restricted: '${user.name}' (${user.role}) is not authorized for Level 1 Service In-charge approval.`
      };
    }

    const previousStatus = effective.level1.status;
    const newLevel1: ApprovalLevelRecord = {
      status: decision,
      actionBy: user.name,
      actionByRole: user.role,
      actionByEmployeeId: user.employeeId,
      actionAt: timestamp,
      remarks: (remarks || '').trim()
    };

    const historyEntry: ApprovalHistoryEntry = {
      id: crypto.randomUUID(),
      level: 1,
      levelName: 'Service In-charge',
      action: decision,
      previousStatus,
      newStatus: decision,
      performedBy: user.name,
      performedByRole: user.role,
      performedByEmployeeId: user.employeeId,
      timestamp,
      remarks: (remarks || '').trim()
    };

    // If Level 1 rejects, ensure Level 2 cannot hold stale Approved/Rejected state
    const nextLevel2: ApprovalLevelRecord =
      decision === 'Rejected' ? { status: 'Pending' } : effective.level2;

    const updatedClaim: Claim = {
      ...claim,
      serviceInchargeApproval: newLevel1,
      importExportApproval: nextLevel2,
      approvalHistory: [historyEntry, ...(claim.approvalHistory || [])]
    };

    return { success: true, updatedClaim };
  }

  // Level 2 — Import & Export In-charge
  if (!canApproveImportExportIncharge(user)) {
    return {
      success: false,
      error: `Access Restricted: '${user.name}' (${user.role}) is not authorized for Level 2 Import & Export In-charge approval.`
    };
  }

  if (effective.level1.status !== 'Approved') {
    const reason =
      effective.level1.status === 'Rejected'
        ? 'Level 1 (Service In-charge) rejected this claim. A rejected claim cannot proceed to Import & Export approval.'
        : 'Sequential Approval Enforced: Level 1 (Service In-charge) approval must be completed before Import & Export In-charge can review or approve.';
    return {
      success: false,
      error: reason
    };
  }

  const previousStatus = effective.level2.status;
  const newLevel2: ApprovalLevelRecord = {
    status: decision,
    actionBy: user.name,
    actionByRole: user.role,
    actionByEmployeeId: user.employeeId,
    actionAt: timestamp,
    remarks: (remarks || '').trim()
  };

  const historyEntry: ApprovalHistoryEntry = {
    id: crypto.randomUUID(),
    level: 2,
    levelName: 'Import & Export In-charge',
    action: decision,
    previousStatus,
    newStatus: decision,
    performedBy: user.name,
    performedByRole: user.role,
    performedByEmployeeId: user.employeeId,
    timestamp,
    remarks: (remarks || '').trim()
  };

  const updatedClaim: Claim = {
    ...claim,
    serviceInchargeApproval: effective.level1,
    importExportApproval: newLevel2,
    approvalHistory: [historyEntry, ...(claim.approvalHistory || [])]
  };

  return { success: true, updatedClaim };
}

export function executePdfReviewAction(
  claim: Claim,
  user: AppUser | null | undefined,
  pdfDocumentNo?: string
): ApprovalActionResult {
  if (!user || user.status === 'Inactive') {
    return {
      success: false,
      error: 'Authentication with an Active user account is required to review the Claims Sheet PDF.'
    };
  }

  const effective = getEffectiveApprovalState(claim);
  if (!effective.isFullyApproved) {
    return {
      success: false,
      error: 'PDF Review Locked: Complete both Level 1 (Service In-charge) and Level 2 (Import & Export In-charge) approvals first.'
    };
  }

  const timestamp = new Date().toISOString();
  const snapshotHash = computeClaimPdfSnapshotHash(claim);
  const updatedClaim: Claim = {
    ...claim,
    pdfReview: {
      reviewed: true,
      reviewedBy: user.name,
      reviewedByRole: user.role,
      reviewedAt: timestamp,
      snapshotHash,
      pdfDocumentNo: pdfDocumentNo || `CAS-${claim.claimNo ? claim.claimNo.replace(/[^a-zA-Z0-9]/g, '').slice(-7) : '001'}`
    }
  };

  return { success: true, updatedClaim };
}

export function executeFinalSubmissionAction(
  claim: Claim,
  user: AppUser | null | undefined,
  remarks?: string
): ApprovalActionResult {
  if (!user || user.status === 'Inactive') {
    return {
      success: false,
      error: 'Authentication with an Active user account is required to submit this claim.'
    };
  }

  if (!canSubmitApprovedClaim(user)) {
    return {
      success: false,
      error: `Access Restricted: '${user.name}' (${user.role}) is not authorized to perform final submission.`
    };
  }

  const effective = getEffectiveApprovalState(claim);
  if (!effective.isFullyApproved) {
    return {
      success: false,
      error: 'Sequential Workflow Enforced: Both Level 1 (Service In-charge) and Level 2 (Import & Export In-charge) approvals must be completed before submission.'
    };
  }

  if (effective.isSubmitted || claim.finalSubmission?.status === 'Submitted') {
    return {
      success: false,
      error: 'Duplicate Submission Prevented: This claim has already been finalized and submitted.'
    };
  }

  const currentHash = computeClaimPdfSnapshotHash(claim);
  if (!claim.pdfReview?.reviewed || claim.pdfReview.snapshotHash !== currentHash) {
    return {
      success: false,
      error: 'Outdated or Missing PDF Review: Please generate and view the latest Claims Sheet PDF before confirming Review and Submit.'
    };
  }

  const timestamp = new Date().toISOString();
  const cleanRemarks = (remarks || '').trim();
  const finalSubmission: FinalSubmissionRecord = {
    status: 'Submitted',
    submittedBy: user.name,
    submittedByRole: user.role,
    submittedByEmployeeId: user.employeeId,
    submittedAt: timestamp,
    pdfDocumentNo: claim.pdfReview.pdfDocumentNo,
    pdfSnapshotHash: currentHash,
    remarks: cleanRemarks
  };

  const historyEntry: ApprovalHistoryEntry = {
    id: crypto.randomUUID(),
    level: 3,
    levelName: 'PDF Review & Final Submit',
    action: 'Submitted',
    previousStatus: 'Not Submitted',
    newStatus: 'Submitted',
    performedBy: user.name,
    performedByRole: user.role,
    performedByEmployeeId: user.employeeId,
    timestamp,
    remarks: cleanRemarks || `Reviewed PDF (${claim.pdfReview.pdfDocumentNo || 'Claims Sheet'}) & Submitted`
  };

  const updatedClaim: Claim = {
    ...claim,
    finalSubmission,
    approvalHistory: [historyEntry, ...(claim.approvalHistory || [])]
  };

  return { success: true, updatedClaim };
}
