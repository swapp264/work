import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  Claim,
  DEFAULT_CONFIG,
  applyOemOutcomeChange,
  applyOemOutcomeRemarkChange,
  applyOemSettlementChange,
  applyVendorResponseChange,
  applyVendorResponseRemarkChange,
  applyCapaStatusChange,
  applyCapaRemarkChange,
  validateTeamFieldChanges
} from '../src/domain';
import { DEFAULT_ADMIN_USER, AppUser, ROLE_DEFAULT_PERMISSIONS } from '../src/auth';
import { AuthProvider } from '../src/AuthContext';
import { MockRepository } from '../src/repository';
import { ClaimDetailDrawer } from '../src/components/ClaimDetailDrawer';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const baseClaim: Claim = {
  id: 'claim-remarks-test-001',
  claimAgainst: 'Service call',
  callNo: 'SC/MUM/26-27/001',
  callDate: '2026-10-01',
  claimDate: '2026-10-02',
  claimNo: 'CLM-TSC-MUM-VIBEMAC-2026-27-010',
  branch: 'Mumbai HO',
  financialYear: '2026-27',
  brand: 'Vibemac',
  customerName: 'Test Garments Pvt Ltd',
  model: 'V-300',
  serialNo: 'SN-10001',
  partNo: 'P-100',
  description: 'Servo Motor',
  qty: 1,
  parts: [
    { id: 'pt-1', srNo: 1, partNo: 'P-100', description: 'Servo Motor', qty: 1, remarks: '', images: [] }
  ],
  importInvoiceNo: 'IMP-2026-100',
  importInvoiceDate: '2026-08-01',
  turelTaxInvoiceNo: '',
  turelTaxInvoiceDate: '',
  installationDate: '',
  category: 'Defective – Functional',
  remark: 'Initial customer report',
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
  oemClaimNo: 'OEM-TEST-100',
  oemClaimDate: '2026-10-02',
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
  createdAt: '2026-10-02T10:00:00Z',
  updatedAt: '2026-10-02T10:00:00Z',
  source: 'MANUAL_PILOT'
};

describe('Dynamic Remark Fields & OEM Settlement Others Option', () => {
  describe('1. Domain Transition & Isolation Logic', () => {
    it('associates OEM outcome remarks per outcome and prevents stale remarks across transitions', () => {
      let cl = applyOemOutcomeChange(baseClaim, 'Settled');
      cl = applyOemOutcomeRemarkChange(cl, 'Full credit approved by OEM');
      expect(cl.oemOutcomeRemark).toBe('Full credit approved by OEM');
      expect(cl.oemOutcomeRemarks?.Settled).toBe('Full credit approved by OEM');

      // Switch to Rejected -> should not carry Settled remark into Rejected box
      cl = applyOemOutcomeChange(cl, 'Rejected');
      expect(cl.oemClaimOutcome).toBe('Rejected');
      expect(cl.oemOutcomeRemark).toBe('');
      cl = applyOemOutcomeRemarkChange(cl, 'Outside 12-month warranty');
      expect(cl.oemOutcomeRemarks?.Rejected).toBe('Outside 12-month warranty');

      // Switch back to Settled -> recovers Settled remark cleanly without data loss
      cl = applyOemOutcomeChange(cl, 'Settled');
      expect(cl.oemOutcomeRemark).toBe('Full credit approved by OEM');
    });

    it('supports Others in OEM settlement and clears stale details when switching to Credit Note or Replacement', () => {
      let cl = applyOemOutcomeChange(baseClaim, 'Settled');
      cl = applyOemSettlementChange(cl, 'Others');
      cl = { ...cl, oemSettlementOtherDetails: 'Adjusted against annual spares credit pool' };

      expect(cl.oemSettlementExpected).toBe('Others');
      expect(cl.oemSettlementMethod).toBe('Others');
      expect(cl.oemSettlementOtherDetails).toBe('Adjusted against annual spares credit pool');

      // Switching to Credit Note hides/clears stale Others details
      cl = applyOemSettlementChange(cl, 'Credit Note');
      expect(cl.oemSettlementExpected).toBe('Credit Note');
      expect(cl.oemSettlementMethod).toBe('Credit Note');
      expect(cl.oemSettlementOtherDetails).toBe('');

      // Switching to Replacement preserves clean state
      cl = applyOemSettlementChange(cl, 'Replacement');
      expect(cl.oemSettlementExpected).toBe('Replacement');
      expect(cl.oemSettlementMethod).toBe('Replacement');
      expect(cl.oemSettlementOtherDetails).toBe('');
    });

    it('clears Others settlement details if OEM Claim Outcome changes to Rejected', () => {
      let cl = applyOemOutcomeChange(baseClaim, 'Settled');
      cl = applyOemSettlementChange(cl, 'Others');
      cl = { ...cl, oemSettlementOtherDetails: 'Custom offset agreement' };

      cl = applyOemOutcomeChange(cl, 'Rejected');
      expect(cl.oemSettlementExpected).toBe('');
      expect(cl.oemSettlementMethod).toBe('');
      expect(cl.oemSettlementOtherDetails).toBe('');
    });

    it('isolates Customer Response (vendorResponse) remarks between Approved, Reject, and Pending', () => {
      let cl = applyVendorResponseChange(baseClaim, 'Approved');
      cl = applyVendorResponseRemarkChange(cl, 'Customer confirmed replacement acceptance');
      expect(cl.vendorResponseRemark).toBe('Customer confirmed replacement acceptance');

      cl = applyVendorResponseChange(cl, 'Reject');
      expect(cl.vendorResponseRemark).toBe('');
      cl = applyVendorResponseRemarkChange(cl, 'Customer rejected non-OEM substitute');
      expect(cl.vendorResponseRemarks?.Reject).toBe('Customer rejected non-OEM substitute');

      cl = applyVendorResponseChange(cl, 'Pending');
      expect(cl.vendorResponseRemark).toBe('');
    });

    it('isolates CAPA status remarks across Open, In Progress, Closed, and N/A', () => {
      let cl = applyCapaStatusChange(baseClaim, 'Open');
      cl = applyCapaRemarkChange(cl, 'Containment initiated at branch store');
      expect(cl.capaRemark).toBe('Containment initiated at branch store');

      cl = applyCapaStatusChange(cl, 'Closed');
      expect(cl.capaRemark).toBe('');
      cl = applyCapaRemarkChange(cl, 'Verified packaging checklist training complete');
      expect(cl.capaRemarks?.Closed).toBe('Verified packaging checklist training complete');

      cl = applyCapaStatusChange(cl, 'N/A');
      expect(cl.capaRemark).toBe('');
    });

    it('enforces Input Team permission checks on vendorResponseRemark alongside vendorResponse', () => {
      const serviceUser: AppUser = {
        id: 'usr-svc-1',
        employeeId: 'TSC-EMP-501',
        name: 'Service Exec',
        username: 'svc.exec',
        email: 'svc@turelgroup.com',
        role: 'Service/Claim User',
        branch: 'Mumbai HO',
        status: 'Active',
        team: 'Service Team',
        permissions: [...ROLE_DEFAULT_PERMISSIONS['Service/Claim User']]
      };

      const attempted: Claim = {
        ...baseClaim,
        vendorResponse: 'Reject',
        vendorResponseRemark: 'Unauthorized edit'
      };

      const check = validateTeamFieldChanges(attempted, baseClaim, serviceUser);
      expect(check.allowed).toBe(false);
      expect(check.violations.some(v => v.includes('vendorResponseRemark'))).toBe(true);
      expect(check.sanitized.vendorResponseRemark).toBe(baseClaim.vendorResponseRemark);
    });
  });

  describe('2. ClaimDetailDrawer UI Interactions & Persistence', () => {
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

    it('dynamically renders OEM Outcome remarks, Others settlement remark, and other decision remarks, then persists across reopen', async () => {
      let savedClaim: Claim | null = null;

      await act(async () => {
        root.render(
          React.createElement(AuthProvider, {
            repo,
            children: React.createElement(ClaimDetailDrawer, {
              initial: baseClaim,
              config: DEFAULT_CONFIG,
              allClaims: [baseClaim],
              onClose: () => {},
              onSave: async (c: Claim) => {
                savedClaim = c;
                await repo.saveClaim(c, DEFAULT_ADMIN_USER);
              },
              repo
            })
          })
        );
      });

      await act(async () => {
        await new Promise(r => setTimeout(r, 20));
      });

      // Initially Pending: vendorResponse & capaStatus remark boxes are hidden
      expect(container.querySelector('[data-testid="oem-outcome-remark-box"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="oem-settlement-others-box"]')).toBeNull();
      expect(container.querySelector('[data-testid="vendor-response-remark-box"]')).toBeNull();
      expect(container.querySelector('[data-testid="capa-status-remark-box"]')).toBeNull();

      // Find OEM Claim Outcome select and change to Settled
      const selects = Array.from(container.querySelectorAll('select'));
      const outcomeSelect = selects.find(s =>
        Array.from(s.options).some(o => o.value === 'Partial')
      ) as HTMLSelectElement;
      expect(outcomeSelect).toBeDefined();

      const setSelectVal = (el: HTMLSelectElement, val: string) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
        setter?.call(el, val);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      const setTextareaVal = (el: HTMLTextAreaElement, val: string) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        setter?.call(el, val);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };

      await act(async () => {
        setSelectVal(outcomeSelect, 'Settled');
      });

      const outcomeRemarkBox = container.querySelector('[data-testid="oem-outcome-remark-box"]');
      expect(outcomeRemarkBox?.textContent).toContain('Settlement Remark');
      const outcomeTextarea = outcomeRemarkBox?.querySelector('textarea') as HTMLTextAreaElement;
      await act(async () => {
        setTextareaVal(outcomeTextarea, 'Settled via OEM warranty pool');
      });

      // Select "Others" in OEM Settlement Completed As
      const settlementSelect = Array.from(container.querySelectorAll('select')).find(s =>
        Array.from(s.options).some(o => o.value === 'Others')
      ) as HTMLSelectElement;
      expect(settlementSelect).toBeDefined();

      await act(async () => {
        setSelectVal(settlementSelect, 'Others');
      });

      const othersBox = container.querySelector('[data-testid="oem-settlement-others-box"]');
      expect(othersBox).not.toBeNull();
      expect(othersBox?.textContent).toContain('Settlement Details (Others)');
      const othersTextarea = othersBox?.querySelector('textarea') as HTMLTextAreaElement;
      await act(async () => {
        setTextareaVal(othersTextarea, 'OEM provided spares credit voucher');
      });

      // Switch to Credit Note -> Others box hides
      await act(async () => {
        setSelectVal(settlementSelect, 'Credit Note');
      });
      expect(container.querySelector('[data-testid="oem-settlement-others-box"]')).toBeNull();

      // Switch back to Others and verify stale text was cleared cleanly, then enter fresh value
      await act(async () => {
        setSelectVal(settlementSelect, 'Others');
      });
      const othersBox2 = container.querySelector('[data-testid="oem-settlement-others-box"]');
      const othersTextarea2 = othersBox2?.querySelector('textarea') as HTMLTextAreaElement;
      expect(othersTextarea2.value).toBe('');
      await act(async () => {
        setTextareaVal(othersTextarea2, 'Direct service adjustment note');
      });

      // Set Customer Response to Reject -> dynamic Reason for Rejection appears
      const vendorSelect = Array.from(container.querySelectorAll('select')).find(s =>
        Array.from(s.options).some(o => o.value === 'Reject')
      ) as HTMLSelectElement;
      await act(async () => {
        setSelectVal(vendorSelect, 'Reject');
      });
      const vendorRemarkBox = container.querySelector('[data-testid="vendor-response-remark-box"]');
      expect(vendorRemarkBox?.textContent).toContain('Reason for Rejection');
      const vendorTextarea = vendorRemarkBox?.querySelector('textarea') as HTMLTextAreaElement;
      await act(async () => {
        setTextareaVal(vendorTextarea, 'Customer requested original OEM motor');
      });

      // Set CAPA Status to Open -> dynamic CAPA remark appears
      const capaSelect = Array.from(container.querySelectorAll('select')).find(s =>
        Array.from(s.options).some(o => o.value === 'In Progress')
      ) as HTMLSelectElement;
      await act(async () => {
        setSelectVal(capaSelect, 'Open');
      });
      const capaRemarkBox = container.querySelector('[data-testid="capa-status-remark-box"]');
      expect(capaRemarkBox?.textContent).toContain('CAPA Open / Action Remark');
      const capaTextarea = capaRemarkBox?.querySelector('textarea') as HTMLTextAreaElement;
      await act(async () => {
        setTextareaVal(capaTextarea, 'Supplier motor winding audit opened');
      });

      // Save via primary Save Changes button
      const saveBtn = Array.from(container.querySelectorAll('button')).find(b =>
        b.textContent?.includes('Save Changes')
      ) as HTMLButtonElement;
      await act(async () => {
        saveBtn.click();
        await new Promise(r => setTimeout(r, 30));
      });

      expect(savedClaim).not.toBeNull();
      const persistedList = await repo.claims();
      const reopened = persistedList.find(c => c.id === baseClaim.id)!;

      expect(reopened.oemClaimOutcome).toBe('Settled');
      expect(reopened.oemOutcomeRemark).toBe('Settled via OEM warranty pool');
      expect(reopened.oemSettlementExpected).toBe('Others');
      expect(reopened.oemSettlementMethod).toBe('Others');
      expect(reopened.oemSettlementOtherDetails).toBe('Direct service adjustment note');
      expect(reopened.vendorResponse).toBe('Reject');
      expect(reopened.vendorResponseRemark).toBe('Customer requested original OEM motor');
      expect(reopened.capaStatus).toBe('Open');
      expect(reopened.capaRemark).toBe('Supplier motor winding audit opened');

      // Reopen the saved claim in a fresh drawer and verify remarks render from saved state
      await act(async () => {
        root.render(
          React.createElement(AuthProvider, {
            repo,
            children: React.createElement(ClaimDetailDrawer, {
              initial: reopened,
              config: DEFAULT_CONFIG,
              allClaims: [reopened],
              onClose: () => {},
              onSave: async () => {},
              repo
            })
          })
        );
      });

      await act(async () => {
        await new Promise(r => setTimeout(r, 20));
      });

      expect(
        (container.querySelector('[data-testid="oem-outcome-remark-box"] textarea') as HTMLTextAreaElement)?.value
      ).toBe('Settled via OEM warranty pool');
      expect(
        (container.querySelector('[data-testid="oem-settlement-others-box"] textarea') as HTMLTextAreaElement)?.value
      ).toBe('Direct service adjustment note');
      expect(
        (container.querySelector('[data-testid="vendor-response-remark-box"] textarea') as HTMLTextAreaElement)?.value
      ).toBe('Customer requested original OEM motor');
      expect(
        (container.querySelector('[data-testid="capa-status-remark-box"] textarea') as HTMLTextAreaElement)?.value
      ).toBe('Supplier motor winding audit opened');
    });
  });
});

