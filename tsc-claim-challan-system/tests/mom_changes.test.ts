import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  Claim,
  DEFAULT_CONFIG,
  CLAIM_AGAINST_OPTIONS,
  normalizeClaimAgainstOption,
  validate,
  validateTeamFieldChanges,
  getEffectiveApprovalState,
  executeApprovalAction
} from '../src/domain';
import {
  AppUser,
  DEFAULT_ADMIN_USER,
  ROLE_DEFAULT_PERMISSIONS,
  canApproveServiceIncharge,
  canApproveImportExportIncharge
} from '../src/auth';
import { AuthProvider } from '../src/AuthContext';
import { MockRepository } from '../src/repository';
import { ClaimDetailDrawer } from '../src/components/ClaimDetailDrawer';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const serviceInchargeUser: AppUser = {
  id: 'usr-l1-svc',
  employeeId: 'TSC-EMP-701',
  name: 'Rohan Kulkarni',
  username: 'rohan.svc.lead',
  email: 'rohan.k@turelgroup.com',
  role: 'Service/Claim User',
  branch: 'Mumbai HO',
  status: 'Active',
  team: 'Service Team',
  designation: 'Service In-charge',
  permissions: [...ROLE_DEFAULT_PERMISSIONS['Service/Claim User'], 'claim:approve']
};

const importExportUser: AppUser = {
  id: 'usr-l2-impexp',
  employeeId: 'TSC-EMP-702',
  name: 'Meera Nair',
  username: 'meera.impexp',
  email: 'meera.n@turelgroup.com',
  role: 'Service/Claim User',
  branch: 'Mumbai HO',
  status: 'Active',
  team: 'Input Team',
  designation: 'Import & Export In-charge',
  permissions: [...ROLE_DEFAULT_PERMISSIONS['Service/Claim User'], 'claim:approve', 'finance:manage']
};

const viewerUser: AppUser = {
  id: 'usr-viewer-99',
  employeeId: 'TSC-EMP-799',
  name: 'Read Only Auditor',
  username: 'viewer.auditor',
  email: 'viewer@turelgroup.com',
  role: 'Viewer',
  branch: 'Mumbai HO',
  status: 'Active',
  team: 'Management/Admin',
  permissions: [...ROLE_DEFAULT_PERMISSIONS['Viewer']]
};

const baseClaim = (overrides: Partial<Claim> = {}): Claim => ({
  id: 'claim-mom-001',
  claimAgainst: 'Service Call',
  claimAgainstOtherDetails: '',
  callNo: 'SC/MUM/26-27/301',
  callDate: '2026-12-01',
  claimDate: '2026-12-02',
  claimNo: 'CLM-TSC-MUM-VIBEMAC-2026-27-301',
  branch: 'Mumbai HO',
  financialYear: '2026-27',
  brand: 'Vibemac',
  customerName: 'Shahi Exports Pvt Ltd',
  model: 'MACH-PART-88',
  serialNo: 'SN-880011',
  partNo: 'Lockstitch Sewing Unit',
  description: '',
  qty: 1,
  parts: [
    {
      id: 'part-row-1',
      srNo: 1,
      partNo: 'SOL-22',
      description: 'Solenoid Valve',
      qty: 1,
      remarks: '',
      technicalDetails: 'Coil short circuit at 24V DC',
      images: []
    }
  ],
  importInvoiceNo: 'IMP-MACH-2026-01',
  importInvoiceDate: '2026-11-01',
  turelTaxInvoiceNo: 'TAX-MACH-01',
  turelTaxInvoiceDate: '2026-11-05',
  installationDate: '2026-11-10',
  partImportInvoiceNo: 'IMP-PART-2026-99',
  partImportInvoiceDate: '2026-11-15',
  partTurelTaxInvoiceNo: '',
  partTurelTaxInvoiceDate: '',
  category: 'Defective – Functional',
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
  turelNewPartOutward: 'N',
  customerReceiptDate: '',
  oemClaimNo: 'OEM-MUM-301',
  oemClaimDate: '2026-12-02',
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
  createdAt: '2026-12-02T09:00:00Z',
  updatedAt: '2026-12-02T09:00:00Z',
  source: 'MANUAL_PILOT',
  ...overrides
});

describe('WE Application — 9 MoM Changes', () => {
  describe('Changes 1, 2, 4 & 7: Domain, Validation, Independence & Sequential Approval Rules', () => {
    let repo: MockRepository;

    beforeEach(() => {
      localStorage.clear();
      repo = new MockRepository();
    });

    it('Change 1: exposes exact 5 Claim Against options and normalizes legacy values safely', () => {
      expect([...CLAIM_AGAINST_OPTIONS]).toEqual([
        'Installation Call',
        'Service Call',
        'Invoice No.',
        'Challan No.',
        'Other'
      ]);
      expect(normalizeClaimAgainstOption('Service call')).toBe('Service Call');
      expect(normalizeClaimAgainstOption('Installation call')).toBe('Installation Call');
      expect(normalizeClaimAgainstOption('Invoice No.')).toBe('Invoice No.');
      expect(normalizeClaimAgainstOption('Challan No.')).toBe('Challan No.');
      expect(normalizeClaimAgainstOption('Other')).toBe('Other');
      expect(normalizeClaimAgainstOption('Legacy Custom Reference')).toBe('Other');
    });

    it('Change 2: keeps Customer/Product partNo completely independent from Itemized Defect Audit parts', async () => {
      const claim = baseClaim({
        partNo: 'Complete Machine Assembly',
        parts: [
          { id: 'p1', srNo: 1, partNo: 'DEF-PART-01', description: 'Broken Sensor', qty: 2, technicalDetails: 'Pin bent' }
        ]
      });

      const errs = validate(claim, [], claim.id);
      expect(Object.keys(errs)).toHaveLength(0);
      expect(claim.partNo).toBe('Complete Machine Assembly');

      await repo.saveClaim(claim, DEFAULT_ADMIN_USER);
      const loaded = (await repo.claims()).find(c => c.id === claim.id)!;
      expect(loaded.partNo).toBe('Complete Machine Assembly');
      expect(loaded.parts?.[0].partNo).toBe('DEF-PART-01');
      expect(loaded.parts?.[0].technicalDetails).toBe('Pin bent');
    });

    it('allows saving claims with all previously mandatory fields left blank', () => {
      const emptyClaim: Partial<Claim> = {
        callNo: '',
        callDate: '',
        claimDate: '',
        claimNo: '',
        customerName: '',
        serialNo: '',
        partNo: '',
        category: undefined,
        importInvoiceNo: '',
        importInvoiceDate: '',
        oemClaimNo: '',
        turelNewPartOutward: 'Y',
        parts: [{ id: 'p-blank', srNo: 1, partNo: '', description: '', qty: 0 }]
      };
      expect(validate(emptyClaim)).toEqual({});
    });

    it('Change 7: enforces permission separation and strict Level 1 -> Level 2 sequential workflow', async () => {
      expect(canApproveServiceIncharge(serviceInchargeUser)).toBe(true);
      expect(canApproveImportExportIncharge(serviceInchargeUser)).toBe(false);
      expect(canApproveImportExportIncharge(importExportUser)).toBe(true);
      expect(canApproveServiceIncharge(importExportUser)).toBe(false);
      expect(canApproveServiceIncharge(viewerUser)).toBe(false);
      expect(canApproveImportExportIncharge(viewerUser)).toBe(false);

      const claim = baseClaim();
      await repo.saveClaim(claim, DEFAULT_ADMIN_USER);

      // 1. Level 2 cannot approve before Level 1
      const prematureL2 = executeApprovalAction(claim, 2, 'Approved', importExportUser, 'Trying prematurely');
      expect(prematureL2.success).toBe(false);
      expect(prematureL2.error).toContain('Level 1');

      // Direct repository save attempt for premature Level 2 must ALSO fail (even as Admin)
      await expect(
        repo.saveClaim(
          {
            ...claim,
            importExportApproval: { status: 'Approved', actionBy: importExportUser.name }
          },
          DEFAULT_ADMIN_USER
        )
      ).rejects.toThrow(/Sequential Approval Violation/);

      // 2. Unauthorized user cannot perform Level 1
      const unauthL1 = executeApprovalAction(claim, 1, 'Approved', importExportUser, 'Not service in-charge');
      expect(unauthL1.success).toBe(false);

      // 3. Level 1 Service In-charge approves
      const l1Approved = executeApprovalAction(claim, 1, 'Approved', serviceInchargeUser, 'Warranty confirmed');
      expect(l1Approved.success).toBe(true);
      const afterL1 = l1Approved.updatedClaim!;
      expect(afterL1.serviceInchargeApproval?.status).toBe('Approved');
      expect(afterL1.serviceInchargeApproval?.actionBy).toBe(serviceInchargeUser.name);
      expect(afterL1.approvalHistory?.length).toBe(1);
      expect(afterL1.approvalHistory?.[0].level).toBe(1);

      await repo.saveClaim(afterL1, serviceInchargeUser);

      // 4. Now Level 2 Import & Export In-charge can approve
      const l2Approved = executeApprovalAction(afterL1, 2, 'Approved', importExportUser, 'Import docs cleared');
      expect(l2Approved.success).toBe(true);
      const afterL2 = l2Approved.updatedClaim!;
      expect(afterL2.importExportApproval?.status).toBe('Approved');
      expect(afterL2.importExportApproval?.actionBy).toBe(importExportUser.name);
      expect(afterL2.approvalHistory?.length).toBe(2);
      expect(afterL2.approvalHistory?.[0].level).toBe(2);

      await repo.saveClaim(afterL2, importExportUser);
      const reopened = (await repo.claims()).find(c => c.id === claim.id)!;
      const state = getEffectiveApprovalState(reopened);
      expect(state.isFullyApproved).toBe(true);
      expect(state.currentStage).toBe('Fully Approved (Level 1 & Level 2)');
    });

    it('Change 7: blocks Level 2 when Level 1 rejects and preserves backward compatibility with legacy approvalStatus', () => {
      const claim = baseClaim();
      const l1Rejected = executeApprovalAction(claim, 1, 'Rejected', serviceInchargeUser, 'Customer physical abuse');
      expect(l1Rejected.success).toBe(true);
      const rejectedClaim = l1Rejected.updatedClaim!;
      expect(rejectedClaim.serviceInchargeApproval?.status).toBe('Rejected');

      const attemptL2 = executeApprovalAction(rejectedClaim, 2, 'Approved', importExportUser, 'Override');
      expect(attemptL2.success).toBe(false);
      expect(attemptL2.error).toContain('rejected');

      // Legacy claim with old approvalStatus maps cleanly to Level 1 while requiring Level 2
      const legacyClaim = baseClaim({
        approvalStatus: 'Approved',
        approvedBy: 'Legacy Service Head',
        approvedDate: '2026-01-10',
        approvalRemarks: 'Legacy approval'
      });
      const legacyState = getEffectiveApprovalState(legacyClaim);
      expect(legacyState.level1.status).toBe('Approved');
      expect(legacyState.level1.actionBy).toBe('Legacy Service Head');
      expect(legacyState.canProceedToLevel2).toBe(true);
      expect(legacyState.level2.status).toBe('Pending');
    });
  });

  describe('UI Rendering, Conditional Controls, Removal & Persistence in ClaimDetailDrawer', () => {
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

    it('renders all 9 MoM UI requirements, conditional fields, removed sections, and per-part Technical Details', async () => {
      const existing = baseClaim({
        machineLabelImage: {
          id: 'lbl-img-1',
          fileName: 'machine_rating_label.png',
          fileUrl: 'data:image/png;base64,iVBORw0KGgo=',
          fileSize: '84 KB',
          uploadedBy: DEFAULT_ADMIN_USER.name,
          uploadedAt: '2026-12-02T10:00:00Z'
        },
        parts: [
          { id: 'p1', srNo: 1, partNo: 'PART-A', description: 'Desc A', qty: 1, technicalDetails: 'Tech note A', images: [] },
          { id: 'p2', srNo: 2, partNo: 'PART-B', description: 'Desc B', qty: 2, technicalDetails: 'Tech note B', images: [] }
        ]
      });

      await repo.addClaimDocument({
        id: 'doc-mach-1',
        claimId: existing.id,
        documentType: 'MACHINE_INVOICE',
        documentNo: 'IMP-MACH-2026-01',
        fileName: 'machine_commercial_invoice.pdf',
        fileUrl: 'data:application/pdf;base64,JVBERi0=',
        uploadedBy: DEFAULT_ADMIN_USER.name,
        uploadedAt: '2026-12-02T10:00:00Z',
        fileSize: '120 KB'
      });

      await repo.addClaimDocument({
        id: 'doc-part-1',
        claimId: existing.id,
        documentType: 'PART_INVOICE',
        documentNo: 'IMP-PART-2026-99',
        fileName: 'part_commercial_invoice.pdf',
        fileUrl: 'data:application/pdf;base64,JVBERi0=',
        uploadedBy: DEFAULT_ADMIN_USER.name,
        uploadedAt: '2026-12-02T10:05:00Z',
        fileSize: '95 KB'
      });

      await act(async () => {
        root.render(
          React.createElement(AuthProvider, {
            repo,
            children: React.createElement(ClaimDetailDrawer, {
              initial: existing,
              config: DEFAULT_CONFIG,
              allClaims: [existing],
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

      // Change 5: Section 1: Defect Evidence tab is removed and no separate Itemized Defect Audit tab is created
      const navTabs = Array.from(container.querySelectorAll('.drawer-nav-tab')) as HTMLButtonElement[];
      const navTabTexts = navTabs.map(b => b.textContent?.trim());
      expect(navTabTexts).not.toContain('Section 1: Defect Evidence');
      expect(navTabTexts).not.toContain('Itemized Defect Audit');
      expect(navTabTexts).toContain('Section 1: Customer / Product');
      expect(navTabTexts).toContain('Section 3: Approval Workflow');

      // Itemized Defect Audit lives inside Section 1: Customer / Product
      const customerTab = navTabs.find(b => b.textContent?.trim() === 'Section 1: Customer / Product')!;
      await act(async () => {
        customerTab.click();
      });
      expect(container.textContent).toContain('4. CUSTOMER / PRODUCT');
      expect(container.textContent).toContain('ITEMIZED DEFECT AUDIT');
      const allSectionsTab = navTabs.find(b => b.textContent?.trim() === 'All Sections')!;
      await act(async () => {
        allSectionsTab.click();
      });

      // Change 8 & 9: Quantity, Technical Description, Technical Approval Status, and header Approve Claim button removed
      const fieldLabels = Array.from(container.querySelectorAll('.field-label')).map(el => el.textContent?.trim() || '');
      expect(fieldLabels.some(l => l.startsWith('Quantity'))).toBe(false);
      expect(fieldLabels.some(l => l.includes('Technical Description'))).toBe(false);
      expect(fieldLabels.some(l => l.includes('Technical Approval Status'))).toBe(false);
      expect(container.textContent).not.toContain('Approve Now');
      expect(container.textContent).not.toContain('QA Approved');
      expect(container.querySelectorAll('.req')).toHaveLength(0);

      // Change 1: Claim Against dropdown + conditional Other field
      const claimAgainstSelect = Array.from(container.querySelectorAll('select')).find(s =>
        Array.from(s.options).some(o => o.value === 'Installation Call')
      ) as HTMLSelectElement;
      expect(Array.from(claimAgainstSelect.options).map(o => o.value)).toEqual([
        'Installation Call',
        'Service Call',
        'Invoice No.',
        'Challan No.',
        'Other'
      ]);
      expect(container.querySelector('[data-testid="claim-against-other-field"]')).toBeNull();

      const setSelectVal = (el: HTMLSelectElement, val: string) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
        setter?.call(el, val);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      await act(async () => {
        setSelectVal(claimAgainstSelect, 'Other');
      });
      expect(container.querySelector('[data-testid="claim-against-other-field"]')).not.toBeNull();

      await act(async () => {
        setSelectVal(claimAgainstSelect, 'Invoice No.');
      });
      expect(container.querySelector('[data-testid="claim-against-other-field"]')).toBeNull();

      // Change 3: Machine Identification / Rating Label Image displayed cleanly alongside Serial No.
      const labelSection = container.querySelector('[data-testid="machine-label-section"]');
      expect(labelSection?.textContent).toContain('machine_rating_label.png');

      // Change 4: Technical Details column exists per part in Itemized Defect Audit
      const headers = Array.from(container.querySelectorAll('.parts-matrix-table th')).map(th => th.textContent?.trim());
      expect(headers).toContain('Technical Details');
      const techInputs = Array.from(container.querySelectorAll('.part-technical-input')) as HTMLTextAreaElement[];
      expect(techInputs).toHaveLength(2);
      expect(techInputs[0].value).toBe('Tech note A');
      expect(techInputs[1].value).toBe('Tech note B');

      // Change 6: Separate Commercial Invoice subsections with separate attachments
      const machineSub = container.querySelector('[data-testid="commercial-machine-subsection"]');
      const partSub = container.querySelector('[data-testid="commercial-part-subsection"]');
      expect(machineSub?.textContent).toContain('2.5.1 Commercial Invoice – Machine Details');
      expect(machineSub?.textContent).toContain('machine_commercial_invoice.pdf');
      expect(machineSub?.textContent).not.toContain('part_commercial_invoice.pdf');

      expect(partSub?.textContent).toContain('2.5.2 Commercial Invoice – Part Details');
      expect(partSub?.textContent).toContain('part_commercial_invoice.pdf');
      expect(partSub?.textContent).not.toContain('machine_commercial_invoice.pdf');

      // Change 7: Section 3 Approval Workflow shows Level 2 locked until Level 1 approved
      const approvalSec = container.querySelector('[data-testid="approval-workflow-section"]');
      expect(approvalSec?.textContent).toContain('Service In-charge');
      expect(approvalSec?.textContent).toContain('Import & Export In-charge');
      const l2ApproveBtn = Array.from(approvalSec?.querySelectorAll('button') || []).find(b =>
        b.textContent?.includes('Approve (Level 2)')
      ) as HTMLButtonElement;
      expect(l2ApproveBtn.disabled).toBe(true);
    });
  });
});

