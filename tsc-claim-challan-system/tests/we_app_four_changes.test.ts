// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const textCalls = vi.hoisted(() => [] as { text: string; x: number; y: number; page: number }[]);

vi.mock('jspdf', async () => {
  const actual = await vi.importActual<typeof import('jspdf')>('jspdf');
  class SpyJsPDF extends actual.jsPDF {
    constructor(options?: any) {
      super(options);
      const origText = (this as any).text.bind(this);
      (this as any).text = (text: any, x: number, y: number, opts?: any, transform?: any) => {
        const pageInfo = this.getCurrentPageInfo();
        const lines = Array.isArray(text) ? text : [String(text)];
        lines.forEach(line => {
          textCalls.push({ text: String(line), x, y, page: pageInfo.pageNumber });
        });
        return origText(text, x, y, opts, transform);
      };
    }
  }
  return { ...actual, jsPDF: SpyJsPDF };
});

import {
  CATEGORIES,
  Claim,
  DEFAULT_CONFIG,
  executeApprovalAction,
  executePdfReviewAction,
  executeFinalSubmissionAction,
  formatClaimCategoryDisplay,
  getEffectiveApprovalState,
  validateTeamFieldChanges
} from '../src/domain';
import { BRANCHES, DEFAULT_ADMIN_USER, generateInitialUsers, AppUser } from '../src/auth';
import { MockRepository } from '../src/repository';
import { AuthProvider } from '../src/AuthContext';
import { ClaimDetailDrawer } from '../src/components/ClaimDetailDrawer';
import { generateClaimsApplicationSheet, generateMilestonePdf } from '../src/pdfService';

const makeClaim = (overrides: Partial<Claim> = {}): Claim => ({
  id: 'clm-4changes-1',
  initiator: 'Rohan Kulkarni',
  claimAgainst: 'Invoice No.',
  claimAgainstOtherDetails: '',
  callNo: 'SC/MUM/26-27/110',
  callDate: '2026-11-01',
  claimDate: '2026-11-02',
  claimNo: 'CLM-TSC-MUM-VIBEMAC-2026-27-205',
  branch: 'Mumbai HO',
  financialYear: '2026-27',
  brand: 'Vibemac',
  customerName: 'Shahi Exports Pvt Ltd',
  customerAddress: 'Plot 52, Sector 18, Gurugram, Haryana',
  model: 'VM-3020',
  serialNo: '220987654',
  partNo: 'Pocket Setter Unit',
  description: '',
  problemDescription: 'Pneumatic clamp cylinder leaks air pressure during stitching.',
  qty: 1,
  parts: [
    {
      id: 'p1',
      srNo: 1,
      partNo: 'CYL-99',
      description: 'Air Cylinder',
      qty: 1,
      technicalDetails: 'Seal torn near piston rod',
      images: []
    }
  ],
  importInvoiceNo: 'IMP-MACH-2026-771',
  importInvoiceDate: '2026-09-14',
  turelTaxInvoiceNo: 'TAX-MACH-001',
  turelTaxInvoiceDate: '2026-09-18',
  installationDate: '2026-09-25',
  partImportInvoiceNo: 'IMP-PART-2026-994',
  partImportInvoiceDate: '2026-10-21',
  partTurelTaxInvoiceNo: 'PTAX-2026-09',
  partTurelTaxInvoiceDate: '2026-10-24',
  category: CATEGORIES[0],
  remark: '',
  vendorResponse: 'Pending',
  damagedPartInward: 'N',
  damagedPartGRNNo: '',
  damagedPartGRNDate: '',
  newPartAtHO: 'N',
  hoGRNNo: '',
  hoGRNDate: '',
  claimChallanNo: '',
  challanDate: '',
  newPartAtBranch: 'N',
  branchGRNNo: '',
  branchGRNDate: '',
  principalNewPartInwardIn: 'Head Office',
  principalNewPartInwardBranch: '',
  oemDeliveryTo: 'Delhi / NCR',
  turelNewPartOutward: 'N',
  customerReceiptDate: '',
  oemClaimNo: '',
  oemClaimDate: '',
  oemSettlementExpected: '',
  oemClaimOutcome: 'Pending',
  oemReplacementReceived: 'N',
  creditNoteVerified: 'N',
  inventoryAdjusted: 'N',
  financeReceivableCleared: 'N',
  localPurchaseExpenseSettled: 'Y',
  interimOption: '',
  branchTransferRequestNo: '',
  localPO: '',
  localPurchaseGRN: '',
  temporaryLocalPurchaseCost: null,
  oemCreditValue: null,
  rootCauseBrief: '',
  capaNo: '',
  capaStatus: 'N/A',
  isoClauseRef: 'Cl. 8.7',
  serviceInchargeApproval: { status: 'Pending' },
  importExportApproval: { status: 'Pending' },
  pdfReview: { reviewed: false },
  finalSubmission: { status: 'Not Submitted' },
  approvalHistory: [],
  createdAt: '2026-11-02T09:00:00Z',
  updatedAt: '2026-11-02T09:00:00Z',
  source: 'MANUAL_PILOT',
  ...overrides
});

describe('WE Application — 4 New Changes (PDF Dates, Block 8 Inward/Delivery, PDF Review & Submit)', () => {
  beforeEach(() => {
    textCalls.length = 0;
    localStorage.clear();
  });

  it('Change 1: renders both Machine & Part Invoice Numbers with their Invoice Dates vertically in Claims Sheet PDF', () => {
    const claim = makeClaim();
    generateClaimsApplicationSheet(claim);

    const mNoLabel = textCalls.find(c => c.text.includes('1. Import Invoice No. (Machine):'))!;
    const mNoVal = textCalls.find(c => c.text.includes('IMP-MACH-2026-771'))!;
    const mDateLabel = textCalls.find(c => c.text.includes('Import Invoice Date (Machine):'))!;
    const mDateVal = textCalls.find(c => c.text.includes('14/09/2026'))!;
    const pNoLabel = textCalls.find(c => c.text.includes('2. Part Import Invoice No.:'))!;
    const pNoVal = textCalls.find(c => c.text.includes('IMP-PART-2026-994'))!;
    const pDateLabel = textCalls.find(c => c.text.includes('Part Import Invoice Date:'))!;
    const pDateVal = textCalls.find(c => c.text.includes('21/10/2026'))!;

    expect(mNoLabel).toBeDefined();
    expect(mNoVal).toBeDefined();
    expect(mDateLabel).toBeDefined();
    expect(mDateVal).toBeDefined();
    expect(pNoLabel).toBeDefined();
    expect(pNoVal).toBeDefined();
    expect(pDateLabel).toBeDefined();
    expect(pDateVal).toBeDefined();

    // Vertical sequence: Machine No -> Machine Date -> Part No -> Part Date
    expect(mDateLabel.y).toBeGreaterThan(mNoLabel.y);
    expect(pNoLabel.y).toBeGreaterThan(mDateLabel.y);
    expect(pDateLabel.y).toBeGreaterThan(pNoLabel.y);
  });

  it('Change 1: handles missing invoice numbers or dates gracefully without breaking PDF', () => {
    const claim = makeClaim({
      importInvoiceNo: '',
      importInvoiceDate: '',
      partImportInvoiceNo: '',
      partImportInvoiceDate: ''
    });

    const res = generateClaimsApplicationSheet(claim);
    expect(res.blob.size).toBeGreaterThan(1500);
    expect(textCalls.some(c => c.text.includes('Import Invoice Date (Machine):'))).toBe(true);
    expect(textCalls.some(c => c.text.includes('Part Import Invoice Date:'))).toBe(true);
  });

  it('Change 3 PDF: displays Material / Part Inward Details with conditional Branch Name only when Branch selected', () => {
    // Case A: Head Office selected -> Branch Name omitted
    const hoClaim = makeClaim({
      principalNewPartInwardIn: 'Head Office',
      principalNewPartInwardBranch: 'Tirupur', // Even if stale, should not display
      oemDeliveryTo: 'Bengaluru'
    });
    generateClaimsApplicationSheet(hoClaim);

    expect(textCalls.some(c => c.text === 'MATERIAL / PART INWARD DETAILS')).toBe(true);
    expect(textCalls.some(c => c.text === 'Principal New Part Inward In')).toBe(true);
    expect(textCalls.some(c => c.text === 'Head Office')).toBe(true);
    expect(textCalls.some(c => c.text === 'Branch Name')).toBe(false);
    expect(textCalls.some(c => c.text === 'Bengaluru')).toBe(true);

    // Case B: Branch selected -> Branch Name displayed separately from Delivery To
    textCalls.length = 0;
    const branchClaim = makeClaim({
      principalNewPartInwardIn: 'Branch',
      principalNewPartInwardBranch: 'Tirupur',
      oemDeliveryTo: 'Surat'
    });
    generateClaimsApplicationSheet(branchClaim);

    expect(textCalls.some(c => c.text === 'Branch')).toBe(true);
    expect(textCalls.some(c => c.text === 'Branch Name')).toBe(true);
    expect(textCalls.some(c => c.text === 'Tirupur')).toBe(true);
    expect(textCalls.some(c => c.text === 'Surat')).toBe(true);
  });

  it('Change 4 Workflow: enforces L1 + L2 approval -> PDF Review -> Review and Submit, blocks stale data, unauthorized users & duplicates', async () => {
    const repo = new MockRepository();
    const users = generateInitialUsers();
    const serviceIncharge = users.find(u => u.designation === 'Service In-charge' && u.permissions.includes('claim:approve'))!;
    const importExportIncharge = users.find(u => u.designation === 'Import & Export In-charge' && u.permissions.includes('claim:approve'))!;
    const viewerUser: AppUser = {
      ...users[1],
      id: 'usr-viewer-1',
      name: 'Read Only Viewer',
      role: 'Viewer',
      permissions: ['dashboard:view', 'ledger:view']
    };

    const claim = makeClaim();
    await repo.saveClaim(claim, DEFAULT_ADMIN_USER);

    // Cannot review PDF or submit before L1 + L2 approve
    expect(getEffectiveApprovalState(claim).canGeneratePdf).toBe(false);
    expect(executePdfReviewAction(claim, serviceIncharge).success).toBe(false);
    expect(executeFinalSubmissionAction(claim, importExportIncharge).success).toBe(false);

    // Stage 1: L1 approves
    const l1Res = executeApprovalAction(claim, 1, 'Approved', serviceIncharge, 'Defect verified');
    expect(l1Res.success).toBe(true);
    // Still blocked before L2
    expect(executePdfReviewAction(l1Res.updatedClaim!, importExportIncharge).success).toBe(false);

    // Stage 2: L2 approves
    const l2Res = executeApprovalAction(l1Res.updatedClaim!, 2, 'Approved', importExportIncharge, 'Invoices matched');
    expect(l2Res.success).toBe(true);
    const approvedClaim = l2Res.updatedClaim!;
    expect(getEffectiveApprovalState(approvedClaim).canGeneratePdf).toBe(true);

    // Cannot submit before PDF review
    expect(executeFinalSubmissionAction(approvedClaim, importExportIncharge).success).toBe(false);

    // Stage 3: Generate & review PDF
    const reviewRes = executePdfReviewAction(approvedClaim, importExportIncharge, 'CAS-205');
    expect(reviewRes.success).toBe(true);
    const reviewedClaim = reviewRes.updatedClaim!;
    expect(getEffectiveApprovalState(reviewedClaim).canSubmitFinal).toBe(true);

    // Underlying claim change after PDF review invalidates stale submission
    const modifiedAfterReview: Claim = { ...reviewedClaim, oemDeliveryTo: 'Chennai' };
    expect(getEffectiveApprovalState(modifiedAfterReview).pdfReviewedForCurrentData).toBe(false);
    expect(getEffectiveApprovalState(modifiedAfterReview).canSubmitFinal).toBe(false);
    const staleSubmitAttempt = executeFinalSubmissionAction(modifiedAfterReview, importExportIncharge);
    expect(staleSubmitAttempt.success).toBe(false);
    expect(staleSubmitAttempt.error).toContain('Outdated or Missing PDF Review');

    // Also blocked in validateTeamFieldChanges / repository
    const forgedSave = validateTeamFieldChanges(
      {
        ...modifiedAfterReview,
        finalSubmission: { status: 'Submitted', submittedBy: importExportIncharge.name }
      },
      reviewedClaim,
      importExportIncharge
    );
    expect(forgedSave.allowed).toBe(false);

    // Re-review updated claim PDF
    const reReviewRes = executePdfReviewAction(modifiedAfterReview, importExportIncharge, 'CAS-205');
    expect(reReviewRes.success).toBe(true);
    const readyClaim = reReviewRes.updatedClaim!;

    // Unauthorized Viewer cannot submit
    const unauthorizedSubmit = executeFinalSubmissionAction(readyClaim, viewerUser);
    expect(unauthorizedSubmit.success).toBe(false);
    expect(unauthorizedSubmit.error).toContain('not authorized');

    // Stage 4: Authorized Review & Submit succeeds
    const finalRes = executeFinalSubmissionAction(readyClaim, importExportIncharge, 'Ready for OEM dispatch');
    expect(finalRes.success).toBe(true);
    const submittedClaim = finalRes.updatedClaim!;
    expect(submittedClaim.finalSubmission?.status).toBe('Submitted');
    expect(submittedClaim.finalSubmission?.submittedBy).toBe(importExportIncharge.name);
    expect(submittedClaim.finalSubmission?.submittedAt).toBeDefined();
    expect(submittedClaim.approvalHistory?.[0].action).toBe('Submitted');
    expect(getEffectiveApprovalState(submittedClaim).currentStage).toBe('Submitted (Finalized)');

    await repo.saveClaim(submittedClaim, DEFAULT_ADMIN_USER);

    // Duplicate submission is prevented
    const dupRes = executeFinalSubmissionAction(submittedClaim, DEFAULT_ADMIN_USER, 'Duplicate try');
    expect(dupRes.success).toBe(false);
    expect(dupRes.error).toContain('Duplicate');
  });
});

describe('ClaimDetailDrawer UI — Block 8 Destination & Section 3 PDF Review / Submit', () => {
  let container: HTMLDivElement;
  let root: Root;
  let repo: MockRepository;

  beforeEach(async () => {
    localStorage.clear();
    repo = new MockRepository();
    await repo.saveUser(DEFAULT_ADMIN_USER);
    await repo.setCurrentUser(DEFAULT_ADMIN_USER);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('Block 8: renders Principal New Part Inward In with conditional Select Branch & independent Delivery To below it, persisting across reopen', async () => {
    const claim = makeClaim({
      principalNewPartInwardIn: 'Head Office',
      principalNewPartInwardBranch: '',
      oemDeliveryTo: 'Mumbai HO'
    });
    await repo.saveClaim(claim, DEFAULT_ADMIN_USER);

    await act(async () => {
      root.render(
        React.createElement(AuthProvider, {
          repo,
          children: React.createElement(ClaimDetailDrawer, {
            initial: claim,
            config: DEFAULT_CONFIG,
            allClaims: [claim],
            onClose: () => {},
            onSave: async (cl: Claim) => {
              await repo.saveClaim(cl, DEFAULT_ADMIN_USER);
            },
            repo
          })
        })
      );
    });

    await act(async () => {
      await new Promise(r => setTimeout(r, 25));
    });

    const group = container.querySelector('[data-testid="block8-inward-delivery-group"]')!;
    expect(group).not.toBeNull();
    // Head Office selected -> Select Branch hidden
    expect(container.querySelector('[data-testid="inward-branch-select-field"]')).toBeNull();

    const inwardSelect = Array.from(group.querySelectorAll('select'))[0] as HTMLSelectElement;
    expect(Array.from(inwardSelect.options).map(o => o.value)).toEqual(['Head Office', 'Branch']);

    const setSelectVal = (el: HTMLSelectElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    // Switch to Branch -> Select Branch appears populated from BRANCHES
    await act(async () => {
      setSelectVal(inwardSelect, 'Branch');
    });
    const branchWrap = container.querySelector('[data-testid="inward-branch-select-field"]')!;
    expect(branchWrap).not.toBeNull();
    const branchSelect = branchWrap.querySelector('select') as HTMLSelectElement;
    BRANCHES.forEach(b => {
      expect(Array.from(branchSelect.options).some(o => o.value === b)).toBe(true);
    });

    const deliverySelect = container.querySelector('[data-testid="oem-delivery-to-field"] select') as HTMLSelectElement;
    // Delivery To appears after Principal New Part Inward In
    expect(group.innerHTML.indexOf('Delivery To')).toBeGreaterThan(
      group.innerHTML.indexOf('Principal New Part Inward In')
    );

    // Select independent destinations: Inward = Branch (Tirupur), Delivery To = Surat
    await act(async () => {
      setSelectVal(branchSelect, 'Tirupur');
      setSelectVal(deliverySelect, 'Surat');
    });

    vi.spyOn(window, 'alert').mockImplementation(() => {});
    const saveBtn = Array.from(container.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Save Changes')
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
      await new Promise(r => setTimeout(r, 25));
    });

    const saved = (await repo.claims()).find(c => c.id === claim.id)!;
    expect(saved.principalNewPartInwardIn).toBe('Branch');
    expect(saved.principalNewPartInwardBranch).toBe('Tirupur');
    expect(saved.oemDeliveryTo).toBe('Surat');

    // Switch back to Head Office -> clears stale branch consistently
    await act(async () => {
      setSelectVal(inwardSelect, 'Head Office');
    });
    expect(container.querySelector('[data-testid="inward-branch-select-field"]')).toBeNull();
    await act(async () => {
      saveBtn.click();
      await new Promise(r => setTimeout(r, 25));
    });
    const afterHo = (await repo.claims()).find(c => c.id === claim.id)!;
    expect(afterHo.principalNewPartInwardIn).toBe('Head Office');
    expect(afterHo.principalNewPartInwardBranch).toBe('');
    expect(afterHo.oemDeliveryTo).toBe('Surat');

    vi.restoreAllMocks();
  });

  it('Section 3 UI: unlocks Generate/View Claims Sheet PDF after L1+L2, requires re-review on data change, and completes Review and Submit once', async () => {
    const claim = makeClaim();
    await repo.saveClaim(claim, DEFAULT_ADMIN_USER);

    await act(async () => {
      root.render(
        React.createElement(AuthProvider, {
          repo,
          children: React.createElement(ClaimDetailDrawer, {
            initial: claim,
            config: DEFAULT_CONFIG,
            allClaims: [claim],
            onClose: () => {},
            onSave: async (cl: Claim) => {
              await repo.saveClaim(cl, DEFAULT_ADMIN_USER);
            },
            repo
          })
        })
      );
    });

    await act(async () => {
      await new Promise(r => setTimeout(r, 25));
    });

    const pdfBtn = () => container.querySelector('[data-testid="btn-generate-review-pdf"]') as HTMLButtonElement;
    const submitBtn = () => container.querySelector('[data-testid="btn-review-and-submit"]') as HTMLButtonElement;
    const l1Btn = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('Approve (Level 1)')) as HTMLButtonElement;
    const l2Btn = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('Approve (Level 2)')) as HTMLButtonElement;

    expect(pdfBtn().disabled).toBe(true);
    expect(submitBtn().disabled).toBe(true);

    // Approve L1 & L2
    await act(async () => {
      l1Btn.click();
      await new Promise(r => setTimeout(r, 15));
    });
    await act(async () => {
      l2Btn.click();
      await new Promise(r => setTimeout(r, 15));
    });

    expect(pdfBtn().disabled).toBe(false);
    expect(submitBtn().disabled).toBe(true);

    // Stage 3: Generate / View Claims Sheet PDF
    vi.spyOn(window, 'open').mockImplementation(() => null);
    await act(async () => {
      pdfBtn().click();
      await new Promise(r => setTimeout(r, 25));
    });

    expect(submitBtn().disabled).toBe(false);

    // Modify claim data -> submit immediately locks due to stale PDF
    const deliverySelect = container.querySelector('[data-testid="oem-delivery-to-field"] select') as HTMLSelectElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(deliverySelect, 'Jaipur');
      deliverySelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(submitBtn().disabled).toBe(true);

    // Save changes & re-generate/view PDF
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    const saveBtn = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('Save Changes')) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
      await new Promise(r => setTimeout(r, 25));
    });
    await act(async () => {
      pdfBtn().click();
      await new Promise(r => setTimeout(r, 25));
    });
    expect(submitBtn().disabled).toBe(false);

    // Stage 4: Review and Submit
    await act(async () => {
      submitBtn().click();
      await new Promise(r => setTimeout(r, 30));
    });

    expect(submitBtn().disabled).toBe(true);
    expect(submitBtn().textContent).toContain('Submitted');
    expect(container.querySelector('[data-testid="final-submission-meta"]')?.textContent).toContain(DEFAULT_ADMIN_USER.name);

    const finalized = (await repo.claims()).find(c => c.id === claim.id)!;
    expect(finalized.finalSubmission?.status).toBe('Submitted');
    expect(finalized.finalSubmission?.submittedBy).toBe(DEFAULT_ADMIN_USER.name);

    vi.restoreAllMocks();
  });

  it('Change 5 & 6: renames HO GRN labels to GRN No./GRN Date and handles Claim Category Other + Remark cleanly across UI, persistence, and PDFs', async () => {
    const claim = makeClaim({
      hoGRNNo: 'GRN-EXIST-501',
      hoGRNDate: '2026-10-15',
      category: CATEGORIES[0],
      categoryOtherRemark: ''
    });
    await repo.saveClaim(claim, DEFAULT_ADMIN_USER);

    await act(async () => {
      root.render(
        React.createElement(AuthProvider, {
          repo,
          children: React.createElement(ClaimDetailDrawer, {
            initial: claim,
            config: DEFAULT_CONFIG,
            allClaims: [claim],
            onClose: () => {},
            onSave: async (cl: Claim) => {
              await repo.saveClaim(cl, DEFAULT_ADMIN_USER);
            },
            repo
          })
        })
      );
    });

    await act(async () => {
      await new Promise(r => setTimeout(r, 25));
    });

    // Change 5: HO GRN labels renamed to GRN No. & GRN Date while keeping existing values
    const fieldLabels = Array.from(container.querySelectorAll('.field-label')).map(el => el.textContent?.trim());
    expect(fieldLabels).toContain('GRN No.');
    expect(fieldLabels).toContain('GRN Date');
    expect(fieldLabels).not.toContain('HO GRN No.');
    expect(fieldLabels).not.toContain('HO GRN Date');

    const grnNoInput = Array.from(container.querySelectorAll('label.form-field')).find(
      l => l.querySelector('.field-label')?.textContent?.trim() === 'GRN No.'
    )?.querySelector('input') as HTMLInputElement;
    const grnDateInput = Array.from(container.querySelectorAll('label.form-field')).find(
      l => l.querySelector('.field-label')?.textContent?.trim() === 'GRN Date'
    )?.querySelector('input') as HTMLInputElement;
    expect(grnNoInput.value).toBe('GRN-EXIST-501');
    expect(grnDateInput.value).toBe('2026-10-15');

    // Change 6: Claim Category includes Other; Remark hidden initially
    const categoryGroup = container.querySelector('[data-testid="claim-category-group"]')!;
    const catSelect = categoryGroup.querySelector('select') as HTMLSelectElement;
    expect(Array.from(catSelect.options).map(o => o.value)).toContain('Other');
    expect(container.querySelector('[data-testid="claim-category-other-remark-field"]')).toBeNull();

    const setSelectVal = (el: HTMLSelectElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const setInputVal = (el: HTMLInputElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    // Select Other -> displays Claim Category Remark immediately below
    await act(async () => {
      setSelectVal(catSelect, 'Other');
    });
    const remarkField = container.querySelector('[data-testid="claim-category-other-remark-field"]')!;
    expect(remarkField).not.toBeNull();
    expect(remarkField.querySelector('.field-label')?.textContent?.trim()).toBe('Claim Category Remark');

    const remarkInput = remarkField.querySelector('input') as HTMLInputElement;
    await act(async () => {
      setInputVal(remarkInput, 'Firmware calibration mismatch');
      setInputVal(grnNoInput, 'GRN-NEW-888');
    });

    vi.spyOn(window, 'alert').mockImplementation(() => {});
    const saveBtn = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('Save Changes')) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
      await new Promise(r => setTimeout(r, 25));
    });

    const savedOther = (await repo.claims()).find(c => c.id === claim.id)!;
    expect(savedOther.hoGRNNo).toBe('GRN-NEW-888');
    expect(savedOther.category).toBe('Other');
    expect(savedOther.categoryOtherRemark).toBe('Firmware calibration mismatch');
    expect(formatClaimCategoryDisplay(savedOther)).toBe('Other — Firmware calibration mismatch');

    // Milestone PDFs displaying Claim Category show custom remark
    textCalls.length = 0;
    generateMilestonePdf('APPROVAL_NOTE', savedOther);
    expect(textCalls.some(c => c.text.includes('Other — Firmware calibration mismatch'))).toBe(true);

    // Switching back from Other to standard category hides remark and clears stale remark consistently
    await act(async () => {
      setSelectVal(catSelect, 'Broken – Mfg defect');
    });
    expect(container.querySelector('[data-testid="claim-category-other-remark-field"]')).toBeNull();

    await act(async () => {
      saveBtn.click();
      await new Promise(r => setTimeout(r, 25));
    });
    const savedStandard = (await repo.claims()).find(c => c.id === claim.id)!;
    expect(savedStandard.category).toBe('Broken – Mfg defect');
    expect(savedStandard.categoryOtherRemark).toBe('');
    expect(formatClaimCategoryDisplay(savedStandard)).toBe('Broken – Mfg defect');

    vi.restoreAllMocks();
  });
});

