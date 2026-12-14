import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  Claim,
  DEFAULT_CONFIG,
  computeAutoFields,
  derived,
  validateTeamFieldChanges,
  buildFullClaimRegisterRow
} from '../src/domain';
import { DEFAULT_ADMIN_USER } from '../src/auth';
import { AuthProvider } from '../src/AuthContext';
import { MockRepository } from '../src/repository';
import { ClaimDetailDrawer } from '../src/components/ClaimDetailDrawer';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const makeTestClaim = (overrides: Partial<Claim> = {}): Claim => ({
  id: 'claim-status-test-001',
  claimAgainst: 'Service call',
  callNo: 'SC/MUM/26-27/101',
  callDate: '2026-10-01',
  claimDate: '2026-10-02',
  claimNo: 'CLM-TSC-MUM-VIBEMAC-2026-27-101',
  branch: 'Mumbai HO',
  financialYear: '2026-27',
  brand: 'Vibemac',
  customerName: 'Apex Apparel Pvt Ltd',
  model: 'MP-500',
  serialNo: 'SN-55100',
  partNo: 'Main Drive Belt',
  description: 'Drive belt slippage',
  qty: 1,
  parts: [
    { id: 'pt-1', srNo: 1, partNo: 'Main Drive Belt', description: 'Drive belt slippage', qty: 1, remarks: '', images: [] }
  ],
  importInvoiceNo: 'IMP-2026-500',
  importInvoiceDate: '2026-08-15',
  turelTaxInvoiceNo: '',
  turelTaxInvoiceDate: '',
  installationDate: '',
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
  oemClaimNo: 'OEM-500',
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
  createdAt: '2026-10-02T09:00:00Z',
  updatedAt: '2026-10-02T09:00:00Z',
  source: 'MANUAL_PILOT',
  ...overrides
});

describe('Change 1, 2 & 3 — Labels, OEM Response & 10-Rule Automated Claim Status Management', () => {
  describe('Change 3A: All 10 Priority Status Rules', () => {
    it('Priority 1: Claim Approval Status = Reject -> Claim Rejected & Closed (overrides Service Closed)', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Reject',
        turelNewPartOutward: 'Y',
        customerReceiptDate: '2026-10-10',
        closingNoteNo: 'CN-001'
      });
      expect(auto.serviceCallStatusAuto).toBe('Closed');
      expect(auto.finalStatusAuto).toBe('Claim Rejected & Closed');
    });

    it('Priority 2: Claim Approval Status = Pending AND Service Status = Closed -> Claim Pending but Service Closed', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Pending',
        turelNewPartOutward: 'Y',
        customerReceiptDate: '2026-10-10'
      });
      expect(auto.serviceCallStatusAuto).toBe('Closed');
      expect(auto.finalStatusAuto).toBe('Claim Pending but Service Closed');
    });

    it('Priority 3: Claim Approval Status = Pending (and Service Open) -> Claim Pending Approval', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Pending',
        turelNewPartOutward: 'N',
        customerReceiptDate: ''
      });
      expect(auto.serviceCallStatusAuto).toBe('Open');
      expect(auto.finalStatusAuto).toBe('Claim Pending Approval');
    });

    it('Priority 4: Approved AND Damaged Part Inward = No -> Approved - Awaiting Damaged Part Inward (even if HO/Service Closed)', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Approved',
        damagedPartInward: 'N',
        newPartAtHO: 'Y',
        turelNewPartOutward: 'Y'
      });
      expect(auto.finalStatusAuto).toBe('Approved - Awaiting Damaged Part Inward');
    });

    it('Priority 5: Approved AND Damaged Part Inward = Yes AND New Part at HO = No -> Approved - Awaiting New Part at HO', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Approved',
        damagedPartInward: 'Y',
        newPartAtHO: 'N',
        newPartAtBranch: 'Y'
      });
      expect(auto.finalStatusAuto).toBe('Approved - Awaiting New Part at HO');
    });

    it('Priority 6: Approved + Damaged Inward + HO = Yes + Branch = No -> Approved - Awaiting New Part at Branch', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Approved',
        damagedPartInward: 'Y',
        newPartAtHO: 'Y',
        newPartAtBranch: 'N',
        turelNewPartOutward: 'Y'
      });
      expect(auto.finalStatusAuto).toBe('Approved - Awaiting New Part at Branch');
    });

    it('Priority 7: Approved + Damaged Inward + HO + Branch = Yes + Dispatch = No -> Approved - Awaiting Part Dispatch to Customer', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Approved',
        damagedPartInward: 'Y',
        newPartAtHO: 'Y',
        newPartAtBranch: 'Y',
        turelNewPartOutward: 'N',
        customerReceiptDate: '2026-10-12' // Even if Service Status is Closed, Priority 7 beats Priority 8
      });
      expect(auto.serviceCallStatusAuto).toBe('Closed');
      expect(auto.finalStatusAuto).toBe('Approved - Awaiting Part Dispatch to Customer');
    });

    it('Priority 8: Service Status = Closed AND Claim Status (Org) = Open -> Service Closed but Claim Approval Pending', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Approved',
        damagedPartInward: 'Y',
        newPartAtHO: 'Y',
        newPartAtBranch: 'Y',
        turelNewPartOutward: 'Y',
        closingNoteNo: ''
      });
      expect(auto.serviceCallStatusAuto).toBe('Closed');
      expect(auto.orgClaimStatusAuto).toBe('Open');
      expect(auto.finalStatusAuto).toBe('Service Closed but Claim Approval Pending');
    });

    it('Priority 9: Service Status = Closed AND Claim Status (Org) = Closed -> Claim Completed & Closed', () => {
      const auto = computeAutoFields({
        vendorResponse: 'Approved',
        damagedPartInward: 'Y',
        newPartAtHO: 'Y',
        newPartAtBranch: 'Y',
        turelNewPartOutward: 'Y',
        closingNoteNo: 'CN-TSC-2026-101'
      });
      expect(auto.serviceCallStatusAuto).toBe('Closed');
      expect(auto.orgClaimStatusAuto).toBe('Closed');
      expect(auto.finalStatusAuto).toBe('Claim Completed & Closed');
    });

    it('Priority 10: Fallback when none of conditions 1-9 match -> Claim Under Process', () => {
      const auto = computeAutoFields({
        vendorResponse: '' as any,
        turelNewPartOutward: 'N',
        customerReceiptDate: ''
      });
      expect(auto.serviceCallStatusAuto).toBe('Open');
      expect(auto.finalStatusAuto).toBe('Claim Under Process');
    });
  });

  describe('Change 3B, C, D & E: Override Prevention, Consistency & Status History', () => {
    let repo: MockRepository;

    beforeEach(async () => {
      localStorage.clear();
      repo = new MockRepository();
      await repo.saveUser(DEFAULT_ADMIN_USER);
      await repo.setCurrentUser(DEFAULT_ADMIN_USER);
    });

    it('prevents manual tampering of finalStatusAuto and keeps reports consistent', () => {
      const claim = makeTestClaim({
        vendorResponse: 'Approved',
        damagedPartInward: 'Y',
        newPartAtHO: 'Y',
        newPartAtBranch: 'N',
        finalStatusAuto: 'Manually Forged Status'
      });

      const res = validateTeamFieldChanges(claim, claim, DEFAULT_ADMIN_USER);
      expect(res.sanitized.finalStatusAuto).toBe('Approved - Awaiting New Part at Branch');

      const d = derived(res.sanitized, DEFAULT_CONFIG);
      const exportRow = buildFullClaimRegisterRow(res.sanitized, 0, DEFAULT_CONFIG);
      expect(d.finalStatusAuto).toBe('Approved - Awaiting New Part at Branch');
      expect(exportRow[34]).toBe('Approved - Awaiting New Part at Branch');
    });

    it('records status history on actual transitions and avoids duplicate history when status is unchanged', async () => {
      const initial = makeTestClaim({ vendorResponse: 'Pending' });
      await repo.saveClaim(initial, DEFAULT_ADMIN_USER);

      let saved = (await repo.claims()).find(c => c.id === initial.id)!;
      expect(saved.finalStatusAuto).toBe('Claim Pending Approval');
      expect(saved.auditLogs?.some(l => l.action.includes('Automated Claim Status Changed') && l.newValue === 'Claim Pending Approval')).toBe(true);
      const countAfterCreate = saved.auditLogs?.filter(l => l.action.includes('Automated Claim Status Changed')).length || 0;

      // Save an unrelated edit (remark only) -> status stays 'Claim Pending Approval', so NO duplicate status history entry
      await repo.saveClaim({ ...saved, remark: 'Updated note only' }, DEFAULT_ADMIN_USER);
      saved = (await repo.claims()).find(c => c.id === initial.id)!;
      const countAfterUnchangedSave = saved.auditLogs?.filter(l => l.action.includes('Automated Claim Status Changed')).length || 0;
      expect(countAfterUnchangedSave).toBe(countAfterCreate);

      // Update dependent field vendorResponse -> 'Approved' -> status changes to 'Approved - Awaiting Damaged Part Inward'
      await repo.saveClaim({ ...saved, vendorResponse: 'Approved' }, DEFAULT_ADMIN_USER);
      saved = (await repo.claims()).find(c => c.id === initial.id)!;
      expect(saved.finalStatusAuto).toBe('Approved - Awaiting Damaged Part Inward');
      const statusLogs = saved.auditLogs?.filter(l => l.action.includes('Automated Claim Status Changed')) || [];
      expect(statusLogs.length).toBe(countAfterCreate + 1);
      expect(statusLogs[0].previousValue).toBe('Claim Pending Approval');
      expect(statusLogs[0].newValue).toBe('Approved - Awaiting Damaged Part Inward');
      expect(statusLogs[0].user).toContain(DEFAULT_ADMIN_USER.name);
      expect(statusLogs[0].action).toContain('OEM response');
    });
  });

  describe('Change 1 & 2 UI Labels & Live Status Recalculation in ClaimDetailDrawer', () => {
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

    it('renders renamed labels (Machine Part no., Part name / description, OEM response) while preserving bindings and live status', async () => {
      const claim = makeTestClaim({
        model: 'MP-990',
        partNo: 'Rotary Hook Assembly',
        vendorResponse: 'Pending'
      });

      await act(async () => {
        root.render(
          React.createElement(AuthProvider, {
            repo,
            children: React.createElement(ClaimDetailDrawer, {
              initial: claim,
              config: DEFAULT_CONFIG,
              allClaims: [claim],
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

      const labelsText = Array.from(container.querySelectorAll('.field-label')).map(el => el.textContent?.trim() || '');
      expect(labelsText.some(t => t === 'Machine Part no.')).toBe(true);
      expect(labelsText.some(t => t.startsWith('Part name / description'))).toBe(true);
      expect(labelsText.some(t => t.startsWith('OEM response'))).toBe(true);

      // Old labels removed
      expect(labelsText.some(t => t === 'Machine Model')).toBe(false);
      expect(labelsText.some(t => t.startsWith('Customer Response'))).toBe(false);

      // Underlying field values preserved
      const inputs = Array.from(container.querySelectorAll('input')) as HTMLInputElement[];
      expect(inputs.some(i => i.value === 'MP-990')).toBe(true);
      expect(inputs.some(i => i.value === 'Rotary Hook Assembly')).toBe(true);

      // Live generated status starts at Claim Pending Approval
      expect(container.querySelector('.drawer-header')?.textContent).toContain('Claim Pending Approval');
      expect(container.querySelector('.auto-yellow-section')?.textContent).toContain('Claim Pending Approval');

      // Change OEM response dropdown to Approved -> generated status recalculates immediately
      const oemRespSelect = Array.from(container.querySelectorAll('select')).find(s =>
        Array.from(s.options).some(o => o.value === 'Reject')
      ) as HTMLSelectElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      await act(async () => {
        setter?.call(oemRespSelect, 'Approved');
        oemRespSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });

      expect(container.querySelector('.drawer-header')?.textContent).toContain('Approved - Awaiting Damaged Part Inward');
      expect(container.querySelector('.auto-yellow-section')?.textContent).toContain('Approved - Awaiting Damaged Part Inward');
    });
  });
});

