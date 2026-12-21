import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Claim, Config, CATEGORIES, Category, derived, validate, ClaimEvent, 
  ClaimDocument, gates, ClaimPart, ClaimPartImage, ClaimLabelImage, getFinancialYear, 
  FINANCIAL_YEARS, generateNextClaimNumber, commitClaimSequence,
  validateTeamFieldChanges, computeAutoFields, Outcome, Response, SettlementMethod,
  CLAIM_AGAINST_OPTIONS, ClaimAgainstOption, normalizeClaimAgainstOption,
  getEffectiveApprovalState, executeApprovalAction,
  executePdfReviewAction, executeFinalSubmissionAction,
  computeClaimPdfSnapshotHash, PrincipalInwardLocation,
  applyOemOutcomeChange, applyOemOutcomeRemarkChange, applyOemSettlementChange,
  applyVendorResponseChange, applyVendorResponseRemarkChange,
  applyCapaStatusChange, applyCapaRemarkChange
} from '../domain';
import { 
  BRANCHES, 
  canEditServiceSection, 
  canEditInputSection, 
  canEditStoreSection, 
  canApproveServiceIncharge,
  canApproveImportExportIncharge,
  canSubmitApprovedClaim,
  getUserTeam 
} from '../auth';
import { Repository } from '../repository';
import { GateVerification } from './GateVerification';
import { WorkflowTimeline } from './WorkflowTimeline';
import { StatusBadge, SLAStatusBadge } from './StatusBadge';
import { ClaimLedger } from './ClaimLedger';
import { DocumentVault } from './DocumentVault';
import { PartManager } from './PartManager';
import { generateMilestonePdf, viewPdf, downloadPdf } from '../pdfService';
import { 
  X, Save, FileText, Package, ShoppingBag, Truck, Building2, 
  HelpCircle, DollarSign, AlertTriangle, ShieldCheck, History, 
  Paperclip, CheckCircle2, ListOrdered, FolderOpen, Award, Camera, 
  Lock, Check, Sparkles, Info, XCircle, Split, Plus,
  Upload, Eye, Download, ZoomIn, Trash2
} from 'lucide-react';
import { useAuth } from '../AuthContext';

interface ClaimDetailDrawerProps {
  initial: Claim;
  config: Config;
  allClaims: Claim[];
  onClose: () => void;
  onSave: (c: Claim) => Promise<void>;
  repo: Repository;
}

export function ClaimDetailDrawer({ initial, config, allClaims, onClose, onSave, repo }: ClaimDetailDrawerProps) {
  const { currentUser, hasPermission } = useAuth();
  const isNewClaim = !initial.claimNo;

  const [c, setC] = useState<Claim>(() => {
    const base = { ...initial };
    if (!base.parts || base.parts.length === 0) {
      base.parts = [
        {
          id: crypto.randomUUID(),
          srNo: 1,
          partNo: '',
          description: '',
          qty: base.qty || 1,
          remarks: '',
          technicalDetails: '',
          images: []
        }
      ];
    }
    // Preserve custom legacy claimAgainst string safely in claimAgainstOtherDetails
    const normalizedAgainst = normalizeClaimAgainstOption(base.claimAgainst);
    if (base.claimAgainst && normalizedAgainst === 'Other' && base.claimAgainst.trim().toLowerCase() !== 'other' && !base.claimAgainstOtherDetails) {
      base.claimAgainstOtherDetails = base.claimAgainst;
      base.claimAgainst = 'Other';
    } else if (base.claimAgainst) {
      base.claimAgainst = normalizedAgainst;
    } else {
      base.claimAgainst = 'Service Call';
    }
    // Auto-generate claim number & default initiator on new claim filing
    if (!base.claimNo) {
      const branch = base.branch || currentUser.branch || 'Mumbai HO';
      const brand = base.brand || 'Vibemac';
      const fy = base.financialYear || getFinancialYear(base.claimDate);
      base.branch = branch;
      base.brand = brand;
      base.financialYear = fy;
      base.claimNo = generateNextClaimNumber(branch, brand, fy, allClaims);
    }
    if (!base.claimNo || !initial.claimNo) {
      if (base.initiator === undefined && currentUser?.name) {
        base.initiator = currentUser.name;
      }
    }
    return base;
  });
  const [err, setErr] = useState<Record<string, string>>({});
  const [activeTabSection, setActiveTabSection] = useState<string>('all');
  const [events, setEvents] = useState<ClaimEvent[]>([]);
  const [documents, setDocuments] = useState<ClaimDocument[]>([]);
  const [labelUploadError, setLabelUploadError] = useState<string | null>(null);
  const [showLabelLightbox, setShowLabelLightbox] = useState<boolean>(false);
  const [machineInvoiceError, setMachineInvoiceError] = useState<string | null>(null);
  const [partInvoiceError, setPartInvoiceError] = useState<string | null>(null);
  const [level1RemarksInput, setLevel1RemarksInput] = useState<string>(() => initial.serviceInchargeApproval?.remarks || initial.approvalRemarks || '');
  const [level2RemarksInput, setLevel2RemarksInput] = useState<string>(() => initial.importExportApproval?.remarks || '');
  const [submissionRemarksInput, setSubmissionRemarksInput] = useState<string>(() => initial.finalSubmission?.remarks || '');
  const [approvalActionError, setApprovalActionError] = useState<string | null>(null);
  const [savedSnapshotHash, setSavedSnapshotHash] = useState<string>(() => computeClaimPdfSnapshotHash(initial));
  const [reviewedPdfResult, setReviewedPdfResult] = useState<{ dataUrl: string; blob: Blob; fileName: string; documentNo: string } | null>(null);
  const labelFileInputRef = useRef<HTMLInputElement | null>(null);
  const machineInvoiceInputRef = useRef<HTMLInputElement | null>(null);
  const partInvoiceInputRef = useRef<HTMLInputElement | null>(null);

  const canApproveLevel1 = canApproveServiceIncharge(currentUser);
  const canApproveLevel2 = canApproveImportExportIncharge(currentUser);
  const canSubmitFinal = canSubmitApprovedClaim(currentUser);
  const userTeam = getUserTeam(currentUser);
  const canEditService = canEditServiceSection(currentUser);
  const canEditInput = canEditInputSection(currentUser);
  const canEditStore = canEditStoreSection(currentUser);

  const d = derived(c, config);
  const effectiveApproval = getEffectiveApprovalState(c);
  const currentContentHash = computeClaimPdfSnapshotHash(c);
  const hasUnsavedChanges = currentContentHash !== savedSnapshotHash;

  // Load events, documents and part images on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const evs = await repo.getClaimEvents(initial.id);
        const docs = await repo.getClaimDocuments(initial.id);
        const partImgs = await repo.getClaimPartImages(initial.id);
        if (mounted) {
          setEvents(evs);
          setDocuments(docs);
          const labelDoc = docs.find(doc => doc.documentType === 'MACHINE_LABEL_IMAGE' && doc.fileUrl);
          if (labelDoc || partImgs.length > 0) {
            setC(prev => {
              const currentParts = prev.parts && prev.parts.length > 0 ? prev.parts : [
                {
                  id: crypto.randomUUID(),
                  srNo: 1,
                  partNo: '',
                  description: prev.description || '',
                  qty: prev.qty || 1,
                  remarks: '',
                  technicalDetails: '',
                  images: []
                }
              ];
              const updatedParts = partImgs.length > 0
                ? currentParts.map(p => {
                    const imgsForPart = partImgs.filter(img => img.partId === p.id);
                    return imgsForPart.length > 0 ? { ...p, images: imgsForPart } : p;
                  })
                : currentParts;
              const restoredLabel = (!prev.machineLabelImage && labelDoc && labelDoc.fileUrl)
                ? {
                    id: labelDoc.id,
                    fileName: labelDoc.fileName,
                    fileUrl: labelDoc.fileUrl,
                    fileSize: labelDoc.fileSize,
                    uploadedBy: labelDoc.uploadedBy,
                    uploadedAt: labelDoc.uploadedAt
                  }
                : prev.machineLabelImage;
              const nextClaimState = { ...prev, parts: updatedParts, machineLabelImage: restoredLabel };
              setSavedSnapshotHash(computeClaimPdfSnapshotHash(nextClaimState));
              return nextClaimState;
            });
          }
        }
      } catch (e) {
        console.error('Error fetching events/docs/part images', e);
      }
    })();
    return () => { mounted = false; };
  }, [initial.id, repo]);

  const set = (k: keyof Claim, v: any) => {
    setC(prev => {
      const updated = { ...prev, [k]: v };
      return updated;
    });
  };

  const handleUpdateNumberingField = (field: 'branch' | 'brand' | 'financialYear' | 'claimDate', value: string) => {
    setC(prev => {
      const updated = { ...prev, [field]: value };
      if (!initial.claimNo) {
        if (field === 'claimDate' && !updated.financialYear) {
          updated.financialYear = getFinancialYear(value);
        }
        const branch = updated.branch || currentUser.branch || 'Mumbai HO';
        const brand = updated.brand || 'Vibemac';
        const fy = updated.financialYear || getFinancialYear(updated.claimDate);
        updated.claimNo = generateNextClaimNumber(branch, brand, fy, allClaims);
      }
      return updated;
    });
  };

  // Handle OEM Claim Outcome changes safely avoiding stale or inconsistent values
  const handleOutcomeChange = (newOutcome: Outcome) => {
    setC(prev => applyOemOutcomeChange(prev, newOutcome));
  };

  const handleOutcomeRemarkChange = (text: string) => {
    setC(prev => applyOemOutcomeRemarkChange(prev, text));
  };

  const handleSettlementChange = (val: SettlementMethod) => {
    setC(prev => applyOemSettlementChange(prev, val));
  };

  const handleVendorResponseChange = (val: Response) => {
    setC(prev => applyVendorResponseChange(prev, val));
  };

  const handleVendorResponseRemarkChange = (text: string) => {
    setC(prev => applyVendorResponseRemarkChange(prev, text));
  };

  const handleCapaStatusChange = (val: Claim['capaStatus']) => {
    setC(prev => applyCapaStatusChange(prev, val));
  };

  const handleCapaRemarkChange = (text: string) => {
    setC(prev => applyCapaRemarkChange(prev, text));
  };

  // Extract parts list for quick-add in Partial Outcome Breakdown
  const availablePartsList = useMemo(() => {
    if (c.parts && c.parts.length > 0) {
      return c.parts;
    }
    if (c.partNo) {
      return [{ id: 'p-scalar', srNo: 1, partNo: c.partNo, description: c.description || '', qty: c.qty || 1 }];
    }
    return [];
  }, [c.parts, c.partNo, c.description, c.qty]);

  const handleAddPartTo = (type: 'accepted' | 'rejected', part: { partNo: string; description?: string; qty: number }) => {
    const line = `${part.partNo}${part.description ? ` (${part.description})` : ''} - Qty: ${part.qty || 1}`;
    setC(prev => {
      if (type === 'accepted') {
        const current = prev.oemAcceptedParts || '';
        const updated = current.trim() ? `${current.trim()}\n• ${line}` : `• ${line}`;
        return { ...prev, oemAcceptedParts: updated };
      } else {
        const current = prev.oemRejectedParts || '';
        const updated = current.trim() ? `${current.trim()}\n• ${line}` : `• ${line}`;
        return { ...prev, oemRejectedParts: updated };
      }
    });
  };

  // Extract available vendors for Local PO dropdown
  const availableVendors = useMemo(() => {
    const set = new Set<string>(['Typical', 'Vibemac', 'Dürkopp Adler', 'Brother', 'Juki']);
    allClaims.forEach(cl => {
      if (cl.brand) set.add(cl.brand);
      if (cl.localPOVendor) set.add(cl.localPOVendor);
    });
    return Array.from(set).filter(Boolean);
  }, [allClaims]);

  // Extract known GRN dates across all system claims and stored GRN documents
  const knownGrnDates = useMemo(() => {
    const map: Record<string, string> = {};
    allClaims.forEach(cl => {
      if (cl.damagedPartGRNNo && cl.damagedPartGRNDate) {
        map[cl.damagedPartGRNNo.trim().toUpperCase()] = cl.damagedPartGRNDate;
      }
      if (cl.hoGRNNo && cl.hoGRNDate) {
        map[cl.hoGRNNo.trim().toUpperCase()] = cl.hoGRNDate;
      }
      if (cl.branchGRNNo && cl.branchGRNDate) {
        map[cl.branchGRNNo.trim().toUpperCase()] = cl.branchGRNDate;
      }
      if (cl.localPurchaseGRN && cl.localPurchaseGRNDate) {
        map[cl.localPurchaseGRN.trim().toUpperCase()] = cl.localPurchaseGRNDate;
      }
    });
    documents.forEach(doc => {
      if (doc.documentType === 'GRN' && doc.documentNo && doc.documentDate) {
        map[doc.documentNo.trim().toUpperCase()] = doc.documentDate;
      }
    });
    return map;
  }, [allClaims, documents]);

  const handleToggleGate = (key: keyof Claim, val: any) => {
    set(key, val);
  };

  const handleChangeParts = (updatedParts: ClaimPart[]) => {
    setC(prev => {
      const u = { ...prev, parts: updatedParts };
      if (updatedParts.length > 0) {
        u.description = updatedParts[0].description;
        u.qty = updatedParts.reduce((sum, p) => sum + (Number(p.qty) || 0), 0);
      }
      return u;
    });
    setErr(prev => {
      const newErr = { ...prev };
      delete newErr.qty;
      return newErr;
    });
  };

  const handleClaimAgainstChange = (option: ClaimAgainstOption) => {
    setC(prev => ({
      ...prev,
      claimAgainst: option,
      claimAgainstOtherDetails: option === 'Other' ? (prev.claimAgainstOtherDetails || '') : ''
    }));
  };

  const handleCategoryChange = (category: Category) => {
    setC(prev => ({
      ...prev,
      category,
      categoryOtherRemark: category === 'Other' ? (prev.categoryOtherRemark || '') : ''
    }));
  };

  const formatFileSize = (bytes: number) =>
    bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const handleMachineLabelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setLabelUploadError(null);
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      setLabelUploadError(`Unsupported format "${file.name}". Please upload a JPG, PNG, or WEBP image.`);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLabelUploadError(`File too large (${formatFileSize(file.size)}). Maximum allowed image size is 5 MB.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setLabelUploadError('Unable to read image file.');
        return;
      }
      const nowIso = new Date().toISOString();
      const id = crypto.randomUUID();
      const labelImage: ClaimLabelImage = {
        id,
        fileName: file.name,
        fileUrl: dataUrl,
        fileSize: formatFileSize(file.size),
        uploadedBy: currentUser.name,
        uploadedAt: nowIso
      };
      setC(prev => ({ ...prev, machineLabelImage: labelImage }));
      await repo.addClaimDocument({
        id,
        claimId: c.id,
        documentType: 'MACHINE_LABEL_IMAGE',
        documentNo: c.serialNo ? `LBL-${c.serialNo}` : `LBL-${id.slice(0, 6).toUpperCase()}`,
        documentDate: nowIso.substring(0, 10),
        fileName: file.name,
        fileUrl: dataUrl,
        uploadedBy: currentUser.name,
        uploadedAt: nowIso,
        fileSize: labelImage.fileSize,
        remarks: `Machine rating/serial label photograph (${c.serialNo || 'Serial N/A'})`
      });
      setDocuments(await repo.getClaimDocuments(c.id));
    };
    reader.onerror = () => setLabelUploadError('Failed to read image file. Please try again.');
    reader.readAsDataURL(file);
  };

  const handleInvoiceDocUpload = (docType: 'MACHINE_INVOICE' | 'PART_INVOICE', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const setError = docType === 'MACHINE_INVOICE' ? setMachineInvoiceError : setPartInvoiceError;
    setError(null);
    if (!file) return;

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase()) && !file.name.toLowerCase().endsWith('.pdf')) {
      setError(`Unsupported format "${file.name}". Please upload a PDF, JPG, PNG, or WEBP file.`);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(`File too large (${formatFileSize(file.size)}). Maximum allowed file size is 5 MB.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setError('Unable to read invoice document.');
        return;
      }
      const nowIso = new Date().toISOString();
      const docNo =
        docType === 'MACHINE_INVOICE'
          ? (c.importInvoiceNo || c.turelTaxInvoiceNo || `MINV-${Date.now().toString().slice(-5)}`)
          : (c.partImportInvoiceNo || c.partTurelTaxInvoiceNo || `PINV-${Date.now().toString().slice(-5)}`);
      const doc: ClaimDocument = {
        id: crypto.randomUUID(),
        claimId: c.id,
        documentType: docType,
        documentNo: docNo,
        documentDate: nowIso.substring(0, 10),
        fileName: file.name,
        fileUrl: dataUrl,
        uploadedBy: currentUser.name,
        uploadedAt: nowIso,
        fileSize: formatFileSize(file.size),
        remarks: docType === 'MACHINE_INVOICE' ? 'Machine commercial invoice attachment' : 'Part commercial invoice attachment'
      };
      await repo.addClaimDocument(doc);
      setDocuments(await repo.getClaimDocuments(c.id));
    };
    reader.onerror = () => setError('Failed to read document file. Please try again.');
    reader.readAsDataURL(file);
  };

  const handleViewClaimDoc = (doc: ClaimDocument) => {
    if (!doc.fileUrl) {
      alert('No file preview data stored for this attachment.');
      return;
    }
    if (doc.fileUrl.startsWith('data:image/')) {
      const w = window.open('');
      if (w) {
        w.document.write(`
          <html>
            <head><title>${doc.fileName}</title></head>
            <body style="margin:0;padding:24px;background:#0f172a;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:sans-serif;color:#f8fafc;">
              <h3 style="margin-bottom:8px;">${doc.fileName}</h3>
              <img src="${doc.fileUrl}" style="max-width:92%;max-height:82vh;object-fit:contain;border-radius:8px;" alt="${doc.fileName}" />
            </body>
          </html>
        `);
      }
      return;
    }
    viewPdf(doc.fileUrl);
  };

  const handleAddPartImage = async (partId: string, image: ClaimPartImage) => {
    await repo.addClaimPartImage(image);
    setC(prev => {
      const updatedParts = (prev.parts || []).map(p => {
        if (p.id === partId) {
          const currentImages = p.images || [];
          return { ...p, images: [...currentImages, image] };
        }
        return p;
      });
      return { ...prev, parts: updatedParts };
    });
    setDocuments(await repo.getClaimDocuments(c.id));
  };

  const handleDeletePartImage = async (partId: string, imageId: string) => {
    await repo.deleteClaimPartImage(imageId);
    setC(prev => {
      const updatedParts = (prev.parts || []).map(p => {
        if (p.id === partId) {
          const filteredImages = (p.images || []).filter(img => img.id !== imageId);
          return { ...p, images: filteredImages };
        }
        return p;
      });
      return { ...prev, parts: updatedParts };
    });
    setDocuments(await repo.getClaimDocuments(c.id));
  };

  // Sequential Two-Level Approval Workflow Handler (Section 3 — Change 7)
  const handleSequentialApproval = async (level: 1 | 2, decision: 'Approved' | 'Rejected') => {
    setApprovalActionError(null);
    const remarks = level === 1 ? level1RemarksInput : level2RemarksInput;
    const res = executeApprovalAction(c, level, decision, currentUser, remarks);
    if (!res.success || !res.updatedClaim) {
      const msg = res.error || 'Approval action denied.';
      setApprovalActionError(msg);
      return;
    }

    const updated = res.updatedClaim;
    setC(updated);

    const today = new Date().toISOString().substring(0, 10);
    const eventId = crypto.randomUUID();
    const docId = crypto.randomUUID();
    const apvNo = `APV-L${level}-${c.claimNo ? c.claimNo.replace(/[^a-zA-Z0-9]/g, '').slice(-7) : Date.now().toString().slice(-6)}`;
    const levelLabel = level === 1 ? 'Level 1 (Service In-charge)' : 'Level 2 (Import & Export In-charge)';

    const event: ClaimEvent = {
      id: eventId,
      claimId: c.id,
      eventType: decision === 'Approved' ? 'CLAIM_APPROVED' : 'CLAIM_REJECTED',
      eventDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
      status: `${levelLabel} ${decision}`,
      referenceNo: apvNo,
      remarks: remarks.trim() || `${levelLabel} marked claim as ${decision}.`,
      performedBy: `${currentUser.name} (${currentUser.role})`,
      performedByRole: currentUser.role,
      createdAt: new Date().toISOString(),
      documentId: decision === 'Approved' ? docId : undefined
    };

    await repo.addClaimEvent(event);
    if (decision === 'Approved') {
      const doc: ClaimDocument = {
        id: docId,
        claimId: c.id,
        eventId,
        documentType: 'APPROVAL_NOTE',
        documentNo: apvNo,
        documentDate: today,
        fileName: `Approval_L${level}_${c.claimNo || 'Claim'}.pdf`,
        uploadedBy: currentUser.name,
        uploadedAt: new Date().toISOString(),
        fileSize: '45 KB'
      };
      await repo.addClaimDocument(doc);
    }

    setEvents(await repo.getClaimEvents(c.id));
    setDocuments(await repo.getClaimDocuments(c.id));
    if (!isNewClaim) {
      await onSave(updated);
      setSavedSnapshotHash(computeClaimPdfSnapshotHash(updated));
    }
  };

  // Stage 3: Generate / View Claims Sheet PDF after L1 + L2 Approvals
  const handleGenerateReviewPdf = async () => {
    setApprovalActionError(null);
    if (!effectiveApproval.isFullyApproved) {
      setApprovalActionError('PDF review unlocks only after both Level 1 and Level 2 approvals are completed.');
      return;
    }
    if (hasUnsavedChanges) {
      setApprovalActionError('Unsaved changes detected. Please click "Save Changes" first so the Claims Sheet PDF reflects the latest saved claim details.');
      return;
    }

    const pdfRes = generateMilestonePdf('CLAIM_NOTE', c);
    const reviewRes = executePdfReviewAction(c, currentUser, pdfRes.documentNo);
    if (!reviewRes.success || !reviewRes.updatedClaim) {
      setApprovalActionError(reviewRes.error || 'Unable to record PDF review.');
      return;
    }

    setReviewedPdfResult(pdfRes);
    setC(reviewRes.updatedClaim);
    try {
      viewPdf(pdfRes.dataUrl);
    } catch {
      // Inline preview/download links remain available if popup window is blocked
    }

    if (!isNewClaim) {
      await onSave(reviewRes.updatedClaim);
      setSavedSnapshotHash(computeClaimPdfSnapshotHash(reviewRes.updatedClaim));
    }
  };

  // Stage 4: Final Review and Submit after PDF Review
  const handleReviewAndSubmit = async () => {
    setApprovalActionError(null);
    if (hasUnsavedChanges) {
      setApprovalActionError('Claim details have unsaved modifications. Save changes and re-generate/view the Claims Sheet PDF before submitting.');
      return;
    }

    const submitRes = executeFinalSubmissionAction(c, currentUser, submissionRemarksInput);
    if (!submitRes.success || !submitRes.updatedClaim) {
      setApprovalActionError(submitRes.error || 'Final submission denied.');
      return;
    }

    const updated = submitRes.updatedClaim;
    setC(updated);

    const today = new Date().toISOString().substring(0, 10);
    const eventId = crypto.randomUUID();
    const docId = crypto.randomUUID();
    const subRefNo = updated.finalSubmission?.pdfDocumentNo || `SUB-${c.claimNo || Date.now().toString().slice(-6)}`;

    const submitEvent: ClaimEvent = {
      id: eventId,
      claimId: c.id,
      eventType: 'CLAIM_SUBMITTED',
      eventDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
      status: 'Submitted (PDF Reviewed & Finalized)',
      referenceNo: subRefNo,
      remarks: submissionRemarksInput.trim() || `Claims Sheet PDF (${subRefNo}) reviewed and submitted.`,
      performedBy: `${currentUser.name} (${currentUser.role})`,
      performedByRole: currentUser.role,
      createdAt: new Date().toISOString(),
      documentId: docId
    };

    const submitDoc: ClaimDocument = {
      id: docId,
      claimId: c.id,
      eventId,
      documentType: 'CLAIM_NOTE',
      documentNo: subRefNo,
      documentDate: today,
      fileName: `Submitted_Claims_Sheet_${c.claimNo || 'Claim'}.pdf`,
      uploadedBy: currentUser.name,
      uploadedAt: new Date().toISOString(),
      fileSize: '52 KB'
    };

    await repo.addClaimEvent(submitEvent);
    await repo.addClaimDocument(submitDoc);
    setEvents(await repo.getClaimEvents(c.id));
    setDocuments(await repo.getClaimDocuments(c.id));

    await onSave(updated);
    setSavedSnapshotHash(computeClaimPdfSnapshotHash(updated));
  };

  // Generate Closing Note Action (Strictly 4-Gate Interlocked)
  const handleGenerateClosingNote = async () => {
    const g = gates(c);
    if (!g.oemClaimNo || !g.replacementOrCreditVerified || !g.inventoryAdjusted || !g.financeCleared) {
      alert('Cannot generate Closing Note: All 4 closure gates must pass first.');
      return;
    }

    const today = new Date().toISOString().substring(0, 10);
    const ccnNo = c.closingNoteNo || `CN-TSC-${c.claimNo ? c.claimNo.replace(/[^a-zA-Z0-9]/g, '').slice(-7) : Date.now().toString().slice(-6)}`;
    const updatedClaim: Claim = {
      ...c,
      closingNoteNo: ccnNo,
      closingNoteDate: today,
      closureRemarks: c.closureRemarks || 'All 4 QMS process gates verified. Defective part handled, replacement delivered, stock adjusted, finance cleared.'
    };
    setC(updatedClaim);

    const eventId = crypto.randomUUID();
    const docId = crypto.randomUUID();

    const event: ClaimEvent = {
      id: eventId,
      claimId: c.id,
      eventType: 'CLOSING_NOTE_CREATED',
      eventDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
      status: 'Closed',
      referenceNo: ccnNo,
      remarks: 'All 4 QMS Gates passed. Formal claim closing certificate issued.',
      performedBy: 'Swapnil (Service Head)',
      performedByRole: 'Service Head',
      createdAt: new Date().toISOString(),
      documentId: docId
    };

    const doc: ClaimDocument = {
      id: docId,
      claimId: c.id,
      eventId: eventId,
      documentType: 'CLOSING_NOTE',
      documentNo: ccnNo,
      documentDate: today,
      fileName: `Closing_Note_${c.claimNo || 'Claim'}.pdf`,
      uploadedBy: 'Swapnil (Service Head)',
      uploadedAt: new Date().toISOString(),
      fileSize: '52 KB'
    };

    await repo.addClaimEvent(event);
    await repo.addClaimDocument(doc);
    setEvents(await repo.getClaimEvents(c.id));
    setDocuments(await repo.getClaimDocuments(c.id));
    await onSave(updatedClaim);
  };

  // Add document from vault upload modal
  const handleAddVaultDocument = async (doc: ClaimDocument) => {
    await repo.addClaimDocument(doc);
    setDocuments(await repo.getClaimDocuments(c.id));
  };

  const save = async () => {
    // 1. Enforce team-wise input permissions beyond UI
    const originalClaim = initial.claimNo ? initial : null;
    const teamValidation = validateTeamFieldChanges(c, originalClaim, currentUser, config.mode);
    if (!teamValidation.allowed) {
      alert(`Team Permission Denied:\n\n${teamValidation.violations.join('\n')}\n\nUnauthorized modifications were discarded to preserve data integrity.`);
      setC(teamValidation.sanitized);
      return;
    }

    const claimToSave = teamValidation.sanitized;

    // 2. Validate claim integrity fields (dates, uniqueness) without mandatory field locks
    const e = validate(claimToSave, allClaims, claimToSave.id);
    setErr(e);
    if (Object.keys(e).length > 0) {
      alert('Please correct highlighted validation errors.');
      return;
    }

    const today = new Date().toISOString().substring(0, 10);
    const existingEvents = await repo.getClaimEvents(claimToSave.id);

    // If OEM Claim No newly added, record OEM_CLAIM_RAISED event
    if (c.oemClaimNo && !existingEvents.some(ev => ev.eventType === 'OEM_CLAIM_RAISED')) {
      const eventId = crypto.randomUUID();
      const docId = crypto.randomUUID();
      const ev: ClaimEvent = {
        id: eventId,
        claimId: c.id,
        eventType: 'OEM_CLAIM_RAISED',
        eventDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
        status: 'OEM Claim Raised',
        referenceNo: c.oemClaimNo,
        remarks: `OEM Claim filed with ${c.brand || 'manufacturer'}.`,
        performedBy: 'Swapnil (Service Head)',
        performedByRole: 'Service Head',
        createdAt: new Date().toISOString(),
        documentId: docId
      };
      const doc: ClaimDocument = {
        id: docId,
        claimId: c.id,
        eventId: eventId,
        documentType: 'OEM_DOCUMENT',
        documentNo: c.oemClaimNo,
        documentDate: c.oemClaimDate || today,
        fileName: `OEM_Claim_${c.oemClaimNo}.pdf`,
        uploadedBy: 'Service Executive',
        uploadedAt: new Date().toISOString(),
        fileSize: '48 KB'
      };
      await repo.addClaimEvent(ev);
      await repo.addClaimDocument(doc);
    }

    // If GRN No entered, record GRN_RECEIVED event
    const grnNo = c.hoGRNNo || c.damagedPartGRNNo || c.branchGRNNo;
    if (grnNo && !existingEvents.some(ev => ev.eventType === 'GRN_RECEIVED')) {
      const eventId = crypto.randomUUID();
      const docId = crypto.randomUUID();
      const ev: ClaimEvent = {
        id: eventId,
        claimId: c.id,
        eventType: 'GRN_RECEIVED',
        eventDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
        status: 'Material Inwarded',
        referenceNo: grnNo,
        remarks: `Material inwarded against ${grnNo}.`,
        performedBy: 'Stores In-Charge',
        performedByRole: 'Central Stores',
        createdAt: new Date().toISOString(),
        documentId: docId
      };
      const doc: ClaimDocument = {
        id: docId,
        claimId: c.id,
        eventId: eventId,
        documentType: 'GRN',
        documentNo: grnNo,
        documentDate: c.hoGRNDate || c.damagedPartGRNDate || today,
        fileName: `GRN_${grnNo}.pdf`,
        uploadedBy: 'Stores In-Charge',
        uploadedAt: new Date().toISOString(),
        fileSize: '44 KB'
      };
      await repo.addClaimEvent(ev);
      await repo.addClaimDocument(doc);
    }

    // If Challan No entered, record CHALLAN_CREATED event
    if (c.claimChallanNo && !existingEvents.some(ev => ev.eventType === 'CHALLAN_CREATED')) {
      const eventId = crypto.randomUUID();
      const docId = crypto.randomUUID();
      const ev: ClaimEvent = {
        id: eventId,
        claimId: c.id,
        eventType: 'CHALLAN_CREATED',
        eventDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
        status: 'Challan Created',
        referenceNo: c.claimChallanNo,
        remarks: 'Claim delivery challan created for material movement.',
        performedBy: 'Logistics Desk',
        performedByRole: 'Logistics Officer',
        createdAt: new Date().toISOString(),
        documentId: docId
      };
      const doc: ClaimDocument = {
        id: docId,
        claimId: c.id,
        eventId: eventId,
        documentType: 'CHALLAN',
        documentNo: c.claimChallanNo,
        documentDate: c.challanDate || today,
        fileName: `Challan_${c.claimChallanNo.replace(/[^a-zA-Z0-9]/g, '-')}.pdf`,
        uploadedBy: 'Logistics Desk',
        uploadedAt: new Date().toISOString(),
        fileSize: '46 KB'
      };
      await repo.addClaimEvent(ev);
      await repo.addClaimDocument(doc);
    }

    // If Delivery Note No entered, record DELIVERY_NOTE_CREATED event
    if (c.deliveryNoteNo && !existingEvents.some(ev => ev.eventType === 'DELIVERY_NOTE_CREATED')) {
      const eventId = crypto.randomUUID();
      const docId = crypto.randomUUID();
      const ev: ClaimEvent = {
        id: eventId,
        claimId: c.id,
        eventType: 'DELIVERY_NOTE_CREATED',
        eventDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
        status: 'Delivered to Customer',
        referenceNo: c.deliveryNoteNo,
        remarks: 'Customer acknowledgment note created and signed.',
        performedBy: 'Branch Technician',
        performedByRole: 'Service Engineer',
        createdAt: new Date().toISOString(),
        documentId: docId
      };
      const doc: ClaimDocument = {
        id: docId,
        claimId: c.id,
        eventId: eventId,
        documentType: 'DELIVERY_NOTE',
        documentNo: c.deliveryNoteNo,
        documentDate: c.deliveryNoteDate || c.customerReceiptDate || today,
        fileName: `Delivery_Note_${c.deliveryNoteNo}.pdf`,
        uploadedBy: 'Technician',
        uploadedAt: new Date().toISOString(),
        fileSize: '43 KB'
      };
      await repo.addClaimEvent(ev);
      await repo.addClaimDocument(doc);
    }

    // If Finance Cleared, record FINANCE_CLEARED event
    if (c.financeReceivableCleared === 'Y' && !existingEvents.some(ev => ev.eventType === 'FINANCE_CLEARED')) {
      const eventId = crypto.randomUUID();
      const docId = crypto.randomUUID();
      const fsvNo = `FSV-${c.claimNo ? c.claimNo.replace(/[^a-zA-Z0-9]/g, '').slice(-7) : Date.now().toString().slice(-6)}`;
      const ev: ClaimEvent = {
        id: eventId,
        claimId: c.id,
        eventType: 'FINANCE_CLEARED',
        eventDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
        status: 'Finance Cleared',
        referenceNo: fsvNo,
        remarks: 'Finance confirms OEM receivable clearance and account settlement.',
        performedBy: 'Finance Controller',
        performedByRole: 'Finance Lead',
        createdAt: new Date().toISOString(),
        documentId: docId
      };
      const doc: ClaimDocument = {
        id: docId,
        claimId: c.id,
        eventId: eventId,
        documentType: 'FINANCE_NOTE',
        documentNo: fsvNo,
        documentDate: today,
        fileName: `Finance_Clearance_${c.claimNo || 'Claim'}.pdf`,
        uploadedBy: 'Finance Controller',
        uploadedAt: new Date().toISOString(),
        fileSize: '44 KB'
      };
      await repo.addClaimEvent(ev);
      await repo.addClaimDocument(doc);
    }

    // Clean up any deleted parts' images
    const currentPartIds = new Set((c.parts || []).map(p => p.id));
    const previousImages = await repo.getClaimPartImages(c.id);
    for (const img of previousImages) {
      if (!currentPartIds.has(img.partId)) {
        await repo.deleteClaimPartImage(img.id);
      }
    }

    // Append Audit Trail Event for system change history
    const auditLogs = c.auditLogs || [];
    const newLog = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      user: `${currentUser.name} (${currentUser.role})`,
      action: 'Claim Data Updated & Validated',
      previousValue: originalClaim?.finalStatusAuto || 'Previous State',
      newValue: `Status: ${claimToSave.finalStatusAuto || d.finalStatusAuto}, Gates Passed: ${Object.values(d.g).filter(Boolean).length}/4`
    };

    if (claimToSave.claimNo) {
      commitClaimSequence(claimToSave.claimNo);
    }

    const savedRecord: Claim = {
      ...claimToSave,
      auditLogs: [newLog, ...auditLogs],
      updatedAt: new Date().toISOString()
    };

    await onSave(savedRecord);
    setC(savedRecord);
    setSavedSnapshotHash(computeClaimPdfSnapshotHash(savedRecord));

    setEvents(await repo.getClaimEvents(claimToSave.id));
    setDocuments(await repo.getClaimDocuments(claimToSave.id));
    onClose();
  };

  const sections = [
    { id: 'info', label: 'Section 1: Claim Information', icon: FileText },
    { id: 'customer', label: 'Section 1: Customer / Product', icon: Package },
    { id: 'commercial', label: 'Section 2: Commercial / Invoice', icon: ShoppingBag },
    { id: 'approval', label: 'Section 3: Approval Workflow', icon: ShieldCheck },
    { id: 'oem', label: 'Block 6 — OEM Control', icon: Building2 },
    { id: 'interim', label: 'Section 3: Interim Sourcing', icon: AlertTriangle },
    { id: 'movement', label: 'Section 3: Material Movement', icon: Truck },
    { id: 'auto', label: 'Section 4: Yellow Auto Fields', icon: Award },
    { id: 'finance', label: 'Finance & Receivables', icon: DollarSign },
    { id: 'capa', label: 'CAPA Controls', icon: HelpCircle },
    { id: 'closure', label: 'Closure Control & 4 Gates', icon: ShieldCheck },
    { id: 'ledger', label: 'Claim Ledger', icon: ListOrdered },
    { id: 'vault', label: 'Document Vault', icon: FolderOpen },
    { id: 'audit', label: 'Audit Trail', icon: History }
  ];

  {/* SECTION RENDER HELPERS - PRESERVING EVERY ORIGINAL INPUT BLOCK EXACTLY */}
  const renderClosureSection = () => (
            <div className="drawer-section-group">
              <GateVerification 
                claim={c} 
                config={config} 
                onToggleGate={handleToggleGate} 
                onGenerateClosingNote={handleGenerateClosingNote}
                editable={true} 
              />
              <WorkflowTimeline claim={c} config={config} />
            </div>
  );

  const renderLedgerSection = () => (
            <div className="drawer-section-group">
              <ClaimLedger 
                claim={c} 
                events={events} 
                documents={documents} 
                currentStatus={d.finalStatusAuto} 
                isClosed={d.final === 'Closed'} 
              />
            </div>
  );

  const renderClaimInfoSection = () => (
            <fieldset className="enterprise-fieldset">
              <legend>
                <div className="section-legend-header">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><FileText size={16} /> 3. CLAIM INFORMATION</span>
                  <span className={`fieldset-team-tag ${canEditService ? 'editable' : 'readonly'}`}>
                    {canEditService ? <Check size={12} /> : <Lock size={12} />}
                    <span>Service Team {canEditService ? 'Editable' : 'Only (Read-Only)'}</span>
                  </span>
                </div>
              </legend>
              <div className="form-grid-3">
                <label className="form-field">
                  <span className="field-label">Claim Against</span>
                  <select
                    value={normalizeClaimAgainstOption(c.claimAgainst)}
                    onChange={e => handleClaimAgainstChange(e.target.value as ClaimAgainstOption)}
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  >
                    {CLAIM_AGAINST_OPTIONS.map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                  {err.claimAgainst && <small className="field-error">{err.claimAgainst}</small>}
                </label>
                {normalizeClaimAgainstOption(c.claimAgainst) === 'Other' && (
                  <label className="form-field" data-testid="claim-against-other-field">
                    <span className="field-label">Claim Against Description (Other)</span>
                    <input
                      type="text"
                      value={c.claimAgainstOtherDetails || ''}
                      onChange={e => set('claimAgainstOtherDetails', e.target.value)}
                      placeholder="Specify claim reference / description..."
                      disabled={!canEditService}
                      className={!canEditService ? 'field-locked' : ''}
                    />
                  </label>
                )}
                <label className="form-field">
                  <span className="field-label">Call No.</span>
                  <input 
                    type="text" 
                    value={c.callNo} 
                    onChange={e => set('callNo', e.target.value)} 
                    placeholder="e.g. SC/MUM/25-26/AMC/000145"
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                  {err.callNo && <small className="field-error">{err.callNo}</small>}
                </label>
                <label className="form-field">
                  <span className="field-label">Call Date</span>
                  <input 
                    type="date" 
                    value={c.callDate} 
                    onChange={e => set('callDate', e.target.value)}
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                  {err.callDate && <small className="field-error">{err.callDate}</small>}
                </label>
                <label className="form-field">
                  <span className="field-label">Claim Date</span>
                  <input 
                    type="date" 
                    value={c.claimDate} 
                    onChange={e => handleUpdateNumberingField('claimDate', e.target.value)}
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                  {err.claimDate && <small className="field-error">{err.claimDate}</small>}
                </label>
                <label className="form-field">
                  <span className="field-label">Branch</span>
                  <select 
                    value={c.branch || currentUser.branch || 'Mumbai HO'} 
                    onChange={e => handleUpdateNumberingField('branch', e.target.value)}
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  >
                    {BRANCHES.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">Brand</span>
                  <input 
                    type="text" 
                    list="brand-catalog-list"
                    value={c.brand} 
                    onChange={e => handleUpdateNumberingField('brand', e.target.value)} 
                    placeholder="e.g. Vibemac / Durkopp Adler / Typical"
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                  <datalist id="brand-catalog-list">
                    <option value="Vibemac" />
                    <option value="Dürkopp Adler" />
                    <option value="Typical" />
                    <option value="Brother" />
                    <option value="Juki" />
                  </datalist>
                  {err.brand && <small className="field-error">{err.brand}</small>}
                </label>
                <label className="form-field">
                  <span className="field-label">Financial Year</span>
                  <select 
                    value={c.financialYear || getFinancialYear(c.claimDate)} 
                    onChange={e => handleUpdateNumberingField('financialYear', e.target.value)}
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  >
                    {FINANCIAL_YEARS.map(fy => <option key={fy} value={fy}>{fy}</option>)}
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">
                    Claim No. <span style={{ fontSize: '10px', background: '#e0f2fe', color: '#0369a1', padding: '1px 6px', borderRadius: '4px', marginLeft: '4px', fontWeight: 600 }}>Auto-Generated</span>
                  </span>
                  <input 
                    type="text" 
                    value={c.claimNo} 
                    readOnly 
                    title="Claim numbers are generated automatically per Branch, Brand, and Financial Year combination"
                    style={{ background: '#f8fafc', fontWeight: 600, color: '#0f172a' }}
                  />
                  {err.claimNo && <small className="field-error">{err.claimNo}</small>}
                </label>
                <div className="form-field inward-dest-group" data-testid="claim-category-group">
                  <label className="form-field">
                    <span className="field-label">Claim Category</span>
                    <select 
                      value={c.category} 
                      onChange={e => handleCategoryChange(e.target.value as Category)}
                      disabled={!canEditService}
                      className={!canEditService ? 'field-locked' : ''}
                    >
                      {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                    {err.category && <small className="field-error">{err.category}</small>}
                  </label>
                  {c.category === 'Other' && (
                    <label className="form-field" data-testid="claim-category-other-remark-field">
                      <span className="field-label">Claim Category Remark</span>
                      <input
                        type="text"
                        value={c.categoryOtherRemark || ''}
                        onChange={e => set('categoryOtherRemark', e.target.value)}
                        placeholder="Specify custom claim category or description..."
                        disabled={!canEditService}
                        className={!canEditService ? 'field-locked' : ''}
                      />
                    </label>
                  )}
                </div>
                <label className="form-field" data-testid="initiator-field">
                  <span className="field-label">Initiator</span>
                  <input
                    type="text"
                    value={c.initiator ?? ''}
                    onChange={e => set('initiator', e.target.value)}
                    placeholder="e.g. Swapnil Mote"
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                </label>
              </div>
            </fieldset>
  );

  const renderCustomerProductSection = () => (
            <fieldset className="enterprise-fieldset">
              <legend>
                <div className="section-legend-header">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Package size={16} /> 4. CUSTOMER / PRODUCT</span>
                  <span className={`fieldset-team-tag ${canEditService ? 'editable' : 'readonly'}`}>
                    {canEditService ? <Check size={12} /> : <Lock size={12} />}
                    <span>Service Team {canEditService ? 'Editable' : 'Only (Read-Only)'}</span>
                  </span>
                </div>
              </legend>
              <div className="form-grid-2">
                <label className="form-field">
                  <span className="field-label">Customer Name</span>
                  <input 
                    type="text" 
                    value={c.customerName} 
                    onChange={e => set('customerName', e.target.value)} 
                    placeholder="e.g. Super House Limited"
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                  {err.customerName && <small className="field-error">{err.customerName}</small>}
                </label>
                <label className="form-field">
                  <span className="field-label">Machine Part no.</span>
                  <input 
                    type="text" 
                    value={c.model} 
                    onChange={e => set('model', e.target.value)} 
                    placeholder="e.g. TC-131B 6040HB"
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field span-2">
                  <span className="field-label">Address of Customer</span>
                  <textarea
                    rows={2}
                    value={c.customerAddress ?? ''}
                    onChange={e => set('customerAddress', e.target.value)}
                    placeholder="Enter customer street address, city, state, pincode..."
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Serial No.</span>
                  <input 
                    type="text" 
                    value={c.serialNo} 
                    onChange={e => set('serialNo', e.target.value)} 
                    placeholder="e.g. 2102408043"
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                  {err.serialNo && <small className="field-error">{err.serialNo}</small>}
                </label>
                <label className="form-field">
                  <span className="field-label">Part name / description</span>
                  <input 
                    type="text" 
                    value={c.partNo} 
                    onChange={e => set('partNo', e.target.value)} 
                    placeholder="e.g. High-Speed Lockstitch Machine"
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                  {err.partNo && <small className="field-error">{err.partNo}</small>}
                </label>
                {/* Change 3: Machine Identification / Rating Label Image Attachment */}
                <div className="form-field span-2 machine-label-upload-box" data-testid="machine-label-section">
                  <span className="field-label">Machine Identification / Rating Label Photo (Serial No. Verification)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    ref={labelFileInputRef}
                    style={{ display: 'none' }}
                    onChange={handleMachineLabelUpload}
                    disabled={!canEditService}
                    aria-label="Upload Machine Identification Label Image"
                  />
                  <div className="machine-label-row">
                    {c.machineLabelImage ? (
                      <div className="machine-label-preview-card">
                        <img
                          src={c.machineLabelImage.fileUrl}
                          alt={c.machineLabelImage.fileName}
                          className="machine-label-thumb"
                          onClick={() => setShowLabelLightbox(true)}
                          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                        />
                        <div className="machine-label-meta">
                          <strong>{c.machineLabelImage.fileName}</strong>
                          <small>
                            {c.machineLabelImage.fileSize || 'Image'} · {c.machineLabelImage.uploadedBy}
                          </small>
                        </div>
                        <div className="machine-label-actions">
                          <button
                            type="button"
                            className="btn-inline-approve"
                            onClick={() => setShowLabelLightbox(true)}
                            title="Preview machine identification label"
                          >
                            <Eye size={12} /> View
                          </button>
                          {canEditService && (
                            <>
                              <button
                                type="button"
                                className="btn-inline-approve"
                                onClick={() => labelFileInputRef.current?.click()}
                              >
                                <Camera size={12} /> Replace
                              </button>
                              <button
                                type="button"
                                className="btn-inline-approve"
                                onClick={() => set('machineLabelImage', undefined)}
                                title="Remove attachment"
                              >
                                <Trash2 size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="machine-label-empty">
                        <span className="machine-label-hint">Upload photo of machine rating/serial label (JPG, PNG, WEBP · max 5 MB)</span>
                        {canEditService && (
                          <button
                            type="button"
                            className="btn-attach-image"
                            onClick={() => labelFileInputRef.current?.click()}
                          >
                            <Camera size={14} />
                            <span>+ Attach Rating Label</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {labelUploadError && <small className="field-error">{labelUploadError}</small>}
                </div>
                {/* Change 3: Separate Problem Description Field (after machine details, before Itemized Defect Audit) */}
                <label className="form-field span-2" data-testid="problem-description-field">
                  <span className="field-label">Problem Description</span>
                  <textarea
                    rows={3}
                    value={c.problemDescription ?? ''}
                    onChange={e => set('problemDescription', e.target.value)}
                    placeholder="Describe the overall problem reported with the machine..."
                    disabled={!canEditService}
                    className={!canEditService ? 'field-locked' : ''}
                  />
                </label>
              </div>
              {showLabelLightbox && c.machineLabelImage && (
                <div className="image-lightbox-overlay" onClick={() => setShowLabelLightbox(false)}>
                  <div className="image-lightbox-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px' }}>
                    <div className="lightbox-header">
                      <div className="lightbox-title-left">
                        <Camera size={18} />
                        <div>
                          <h4>Machine Identification / Rating Label</h4>
                          <p className="lightbox-sub">Serial No: <strong>{c.serialNo || 'N/A'}</strong> · {c.machineLabelImage.fileName}</p>
                        </div>
                      </div>
                      <button type="button" className="lightbox-close-btn" onClick={() => setShowLabelLightbox(false)}>
                        <X size={18} />
                      </button>
                    </div>
                    <div className="lightbox-body" style={{ padding: '16px', textAlign: 'center' }}>
                      <img
                        src={c.machineLabelImage.fileUrl}
                        alt={c.machineLabelImage.fileName}
                        style={{ maxWidth: '100%', maxHeight: '65vh', objectFit: 'contain', borderRadius: '6px' }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </fieldset>
  );

  const renderPartManagerSection = () => (
            <div className="drawer-section-group">
              <PartManager
                claim={c}
                parts={c.parts || []}
                onChangeParts={handleChangeParts}
                onAddPartImage={handleAddPartImage}
                onDeletePartImage={handleDeletePartImage}
                errors={err}
                disabled={!canEditService}
              />
            </div>
  );

  const renderCommercialInvoiceSection = () => {
    const machineInvoiceDocs = documents.filter(doc => doc.documentType === 'MACHINE_INVOICE');
    const partInvoiceDocs = documents.filter(doc => doc.documentType === 'PART_INVOICE');

    return (
            <fieldset className="enterprise-fieldset">
              <legend>
                <div className="section-legend-header">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><ShoppingBag size={16} /> 5. COMMERCIAL / INVOICE DETAILS</span>
                  <span className={`fieldset-team-tag ${canEditInput ? 'editable' : 'readonly'}`}>
                    {canEditInput ? <Check size={12} /> : <Lock size={12} />}
                    <span>Input Team {canEditInput ? 'Editable' : 'Only (Read-Only)'}</span>
                  </span>
                </div>
              </legend>

              <div className="commercial-subsections-stack">
                {/* 2.5.1 Commercial Invoice – Machine Details */}
                <div className="commercial-subsection" data-testid="commercial-machine-subsection">
                  <div className="commercial-subsection-header">
                    <strong>2.5.1 Commercial Invoice – Machine Details</strong>
                    {canEditInput && (
                      <button
                        type="button"
                        className="btn-inline-approve"
                        onClick={() => machineInvoiceInputRef.current?.click()}
                      >
                        <Upload size={12} /> Upload Machine Invoice
                      </button>
                    )}
                    <input
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      ref={machineInvoiceInputRef}
                      style={{ display: 'none' }}
                      onChange={e => handleInvoiceDocUpload('MACHINE_INVOICE', e)}
                      disabled={!canEditInput}
                      aria-label="Upload Machine Commercial Invoice"
                    />
                  </div>
                  <div className="form-grid-3">
                    <label className="form-field">
                      <span className="field-label">Import Invoice No. (Machine)</span>
                      <input 
                        type="text" 
                        value={c.importInvoiceNo} 
                        onChange={e => set('importInvoiceNo', e.target.value)} 
                        placeholder="e.g. IMP-2026-0045"
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                      {err.importInvoiceNo && <small className="field-error">{err.importInvoiceNo}</small>}
                    </label>
                    <label className="form-field">
                      <span className="field-label">Import Invoice Date</span>
                      <input 
                        type="date" 
                        value={c.importInvoiceDate} 
                        onChange={e => set('importInvoiceDate', e.target.value)}
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                      {err.importInvoiceDate && <small className="field-error">{err.importInvoiceDate}</small>}
                    </label>
                    <label className="form-field">
                      <span className="field-label">Installation Date</span>
                      <input 
                        type="date" 
                        value={c.installationDate} 
                        onChange={e => set('installationDate', e.target.value)}
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                    <label className="form-field">
                      <span className="field-label">Turel Tax Invoice No. (Machine)</span>
                      <input 
                        type="text" 
                        value={c.turelTaxInvoiceNo} 
                        onChange={e => set('turelTaxInvoiceNo', e.target.value)}
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                    <label className="form-field">
                      <span className="field-label">Turel Tax Invoice Date</span>
                      <input 
                        type="date" 
                        value={c.turelTaxInvoiceDate} 
                        onChange={e => set('turelTaxInvoiceDate', e.target.value)}
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                    <label className="form-field">
                      <span className="field-label">Machine Invoice Remarks</span>
                      <input
                        type="text"
                        value={c.machineInvoiceRemarks || ''}
                        onChange={e => set('machineInvoiceRemarks', e.target.value)}
                        placeholder="Optional machine invoice notes..."
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                  </div>
                  {machineInvoiceError && <small className="field-error">{machineInvoiceError}</small>}
                  {machineInvoiceDocs.length > 0 && (
                    <div className="invoice-attachments-list">
                      {machineInvoiceDocs.map(doc => (
                        <div key={doc.id} className="invoice-attachment-chip">
                          <FileText size={13} />
                          <span>{doc.fileName}</span>
                          <small>({doc.fileSize || 'File'})</small>
                          <button type="button" className="btn-inline-approve" onClick={() => handleViewClaimDoc(doc)}>
                            <Eye size={11} /> View
                          </button>
                          {doc.fileUrl && (
                            <a href={doc.fileUrl} download={doc.fileName} className="btn-inline-approve" title="Download">
                              <Download size={11} />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2.5.2 Commercial Invoice – Part Details */}
                <div className="commercial-subsection" data-testid="commercial-part-subsection">
                  <div className="commercial-subsection-header">
                    <strong>2.5.2 Commercial Invoice – Part Details</strong>
                    {canEditInput && (
                      <button
                        type="button"
                        className="btn-inline-approve"
                        onClick={() => partInvoiceInputRef.current?.click()}
                      >
                        <Upload size={12} /> Upload Part Invoice
                      </button>
                    )}
                    <input
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      ref={partInvoiceInputRef}
                      style={{ display: 'none' }}
                      onChange={e => handleInvoiceDocUpload('PART_INVOICE', e)}
                      disabled={!canEditInput}
                      aria-label="Upload Part Commercial Invoice"
                    />
                  </div>
                  <div className="form-grid-3">
                    <label className="form-field">
                      <span className="field-label">Part Import Invoice No.</span>
                      <input
                        type="text"
                        value={c.partImportInvoiceNo || ''}
                        onChange={e => set('partImportInvoiceNo', e.target.value)}
                        placeholder="e.g. P-IMP-2026-0112"
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                    <label className="form-field">
                      <span className="field-label">Part Import Invoice Date</span>
                      <input
                        type="date"
                        value={c.partImportInvoiceDate || ''}
                        onChange={e => set('partImportInvoiceDate', e.target.value)}
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                    <label className="form-field">
                      <span className="field-label">Part Tax Invoice No.</span>
                      <input
                        type="text"
                        value={c.partTurelTaxInvoiceNo || ''}
                        onChange={e => set('partTurelTaxInvoiceNo', e.target.value)}
                        placeholder="e.g. P-TAX-2026-0098"
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                    <label className="form-field">
                      <span className="field-label">Part Tax Invoice Date</span>
                      <input
                        type="date"
                        value={c.partTurelTaxInvoiceDate || ''}
                        onChange={e => set('partTurelTaxInvoiceDate', e.target.value)}
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                    <label className="form-field span-2">
                      <span className="field-label">Part Invoice Remarks</span>
                      <input
                        type="text"
                        value={c.partInvoiceRemarks || ''}
                        onChange={e => set('partInvoiceRemarks', e.target.value)}
                        placeholder="Optional part-level commercial invoice notes..."
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                  </div>
                  {partInvoiceError && <small className="field-error">{partInvoiceError}</small>}
                  {partInvoiceDocs.length > 0 && (
                    <div className="invoice-attachments-list">
                      {partInvoiceDocs.map(doc => (
                        <div key={doc.id} className="invoice-attachment-chip">
                          <FileText size={13} />
                          <span>{doc.fileName}</span>
                          <small>({doc.fileSize || 'File'})</small>
                          <button type="button" className="btn-inline-approve" onClick={() => handleViewClaimDoc(doc)}>
                            <Eye size={11} /> View
                          </button>
                          {doc.fileUrl && (
                            <a href={doc.fileUrl} download={doc.fileName} className="btn-inline-approve" title="Download">
                              <Download size={11} />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </fieldset>
    );
  };

  const renderApprovalWorkflowSection = () => (
            <fieldset className="enterprise-fieldset" data-testid="approval-workflow-section">
              <legend>
                <div className="section-legend-header">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ShieldCheck size={16} /> SECTION 3 — SEQUENTIAL TWO-LEVEL APPROVAL WORKFLOW
                  </span>
                  <StatusBadge
                    status={effectiveApproval.currentStage}
                    type={
                      effectiveApproval.currentStage.includes('Rejected')
                        ? 'bad'
                        : effectiveApproval.isFullyApproved
                        ? 'ok'
                        : 'w'
                    }
                  />
                </div>
              </legend>

              {approvalActionError && (
                <div className="upload-error-banner" role="alert">
                  <AlertTriangle size={15} />
                  <span>{approvalActionError}</span>
                  <button type="button" className="close-banner-btn" onClick={() => setApprovalActionError(null)}>×</button>
                </div>
              )}

              <div className="approval-levels-grid">
                {/* LEVEL 1: SERVICE IN-CHARGE */}
                <div
                  className={`approval-level-card ${
                    effectiveApproval.level1.status === 'Approved'
                      ? 'level-approved'
                      : effectiveApproval.level1.status === 'Rejected'
                      ? 'level-rejected'
                      : 'level-pending'
                  }`}
                  data-testid="approval-level-1-card"
                >
                  <div className="approval-level-header">
                    <div>
                      <span className="section-subtitle">LEVEL 1 REVIEW</span>
                      <h5>Service In-charge</h5>
                    </div>
                    <StatusBadge
                      status={effectiveApproval.level1.status}
                      type={
                        effectiveApproval.level1.status === 'Approved'
                          ? 'ok'
                          : effectiveApproval.level1.status === 'Rejected'
                          ? 'bad'
                          : 'w'
                      }
                    />
                  </div>

                  {effectiveApproval.level1.actionBy && (
                    <div className="approval-meta-info">
                      <span>By: <strong>{effectiveApproval.level1.actionBy}</strong>{effectiveApproval.level1.actionByRole ? ` (${effectiveApproval.level1.actionByRole})` : ''}</span>
                      {effectiveApproval.level1.actionAt && (
                        <span>At: {effectiveApproval.level1.actionAt.replace('T', ' ').substring(0, 19)}</span>
                      )}
                    </div>
                  )}

                  <label className="form-field">
                    <span className="field-label">Level 1 Remarks</span>
                    <textarea
                      rows={2}
                      value={level1RemarksInput}
                      onChange={e => setLevel1RemarksInput(e.target.value)}
                      placeholder="Service In-charge review & warranty remarks..."
                      disabled={!canApproveLevel1}
                      className={!canApproveLevel1 ? 'field-locked' : ''}
                    />
                  </label>

                  <div className="approval-level-actions">
                    <button
                      type="button"
                      className={`btn-inline-approve ${!canApproveLevel1 ? 'btn-disabled' : ''}`}
                      onClick={() => handleSequentialApproval(1, 'Approved')}
                      disabled={!canApproveLevel1}
                      title={canApproveLevel1 ? 'Approve as Service In-charge' : 'Service In-charge approval rights required'}
                    >
                      <Check size={13} /> Approve (Level 1)
                    </button>
                    <button
                      type="button"
                      className={`btn-inline-approve btn-reject-inline ${!canApproveLevel1 ? 'btn-disabled' : ''}`}
                      onClick={() => handleSequentialApproval(1, 'Rejected')}
                      disabled={!canApproveLevel1}
                      title={canApproveLevel1 ? 'Reject at Level 1' : 'Service In-charge approval rights required'}
                    >
                      <XCircle size={13} /> Reject (Level 1)
                    </button>
                  </div>
                </div>

                {/* LEVEL 2: IMPORT & EXPORT IN-CHARGE */}
                <div
                  className={`approval-level-card ${
                    effectiveApproval.level2.status === 'Approved'
                      ? 'level-approved'
                      : effectiveApproval.level2.status === 'Rejected'
                      ? 'level-rejected'
                      : !effectiveApproval.canProceedToLevel2
                      ? 'level-locked'
                      : 'level-pending'
                  }`}
                  data-testid="approval-level-2-card"
                >
                  <div className="approval-level-header">
                    <div>
                      <span className="section-subtitle">LEVEL 2 REVIEW (SEQUENTIAL)</span>
                      <h5>Import &amp; Export In-charge</h5>
                    </div>
                    <StatusBadge
                      status={
                        !effectiveApproval.canProceedToLevel2
                          ? 'Locked (Awaiting L1)'
                          : effectiveApproval.level2.status
                      }
                      type={
                        effectiveApproval.level2.status === 'Approved'
                          ? 'ok'
                          : effectiveApproval.level2.status === 'Rejected'
                          ? 'bad'
                          : 'w'
                      }
                    />
                  </div>

                  {!effectiveApproval.canProceedToLevel2 && (
                    <div className="approval-seq-lock-note">
                      <Lock size={13} />
                      <span>
                        {effectiveApproval.level1.status === 'Rejected'
                          ? 'Blocked: Claim was rejected by Level 1 Service In-charge.'
                          : 'Awaiting Level 1 (Service In-charge) approval before Level 2 review can begin.'}
                      </span>
                    </div>
                  )}

                  {effectiveApproval.level2.actionBy && (
                    <div className="approval-meta-info">
                      <span>By: <strong>{effectiveApproval.level2.actionBy}</strong>{effectiveApproval.level2.actionByRole ? ` (${effectiveApproval.level2.actionByRole})` : ''}</span>
                      {effectiveApproval.level2.actionAt && (
                        <span>At: {effectiveApproval.level2.actionAt.replace('T', ' ').substring(0, 19)}</span>
                      )}
                    </div>
                  )}

                  <label className="form-field">
                    <span className="field-label">Level 2 Remarks</span>
                    <textarea
                      rows={2}
                      value={level2RemarksInput}
                      onChange={e => setLevel2RemarksInput(e.target.value)}
                      placeholder="Import & Export In-charge clearance remarks..."
                      disabled={!effectiveApproval.canProceedToLevel2 || !canApproveLevel2}
                      className={(!effectiveApproval.canProceedToLevel2 || !canApproveLevel2) ? 'field-locked' : ''}
                    />
                  </label>

                  <div className="approval-level-actions">
                    <button
                      type="button"
                      className={`btn-inline-approve ${(!effectiveApproval.canProceedToLevel2 || !canApproveLevel2) ? 'btn-disabled' : ''}`}
                      onClick={() => handleSequentialApproval(2, 'Approved')}
                      disabled={!effectiveApproval.canProceedToLevel2 || !canApproveLevel2}
                      title={
                        !effectiveApproval.canProceedToLevel2
                          ? 'Level 1 Service In-charge approval required first'
                          : !canApproveLevel2
                          ? 'Import & Export In-charge approval rights required'
                          : 'Approve as Import & Export In-charge'
                      }
                    >
                      <Check size={13} /> Approve (Level 2)
                    </button>
                    <button
                      type="button"
                      className={`btn-inline-approve btn-reject-inline ${(!effectiveApproval.canProceedToLevel2 || !canApproveLevel2) ? 'btn-disabled' : ''}`}
                      onClick={() => handleSequentialApproval(2, 'Rejected')}
                      disabled={!effectiveApproval.canProceedToLevel2 || !canApproveLevel2}
                      title={
                        !effectiveApproval.canProceedToLevel2
                          ? 'Level 1 Service In-charge approval required first'
                          : !canApproveLevel2
                          ? 'Import & Export In-charge approval rights required'
                          : 'Reject at Level 2'
                      }
                    >
                      <XCircle size={13} /> Reject (Level 2)
                    </button>
                  </div>
                </div>
              </div>

              {/* STAGE 3 & STAGE 4: PDF REVIEW AND FINAL SUBMIT (SECTION 3 SEQUENTIAL WORKFLOW) */}
              <div className="approval-levels-grid approval-post-grid" data-testid="approval-pdf-submit-stage">
                {/* STAGE 3: GENERATE / VIEW CLAIMS SHEET PDF */}
                <div
                  className={`approval-level-card ${
                    !effectiveApproval.isFullyApproved
                      ? 'level-locked'
                      : effectiveApproval.pdfReviewedForCurrentData && !hasUnsavedChanges
                      ? 'level-approved'
                      : 'level-pending'
                  }`}
                  data-testid="approval-stage-3-pdf"
                >
                  <div className="approval-level-header">
                    <div>
                      <span className="section-subtitle">STAGE 3 — PDF REVIEW</span>
                      <h5>Generate / View Claims Sheet PDF</h5>
                    </div>
                    <StatusBadge
                      status={
                        !effectiveApproval.isFullyApproved
                          ? 'Locked (Awaiting L1 & L2)'
                          : hasUnsavedChanges
                          ? 'Save Required'
                          : effectiveApproval.pdfReviewedForCurrentData
                          ? 'Reviewed (Up to Date)'
                          : c.pdfReview?.reviewed
                          ? 'Re-Review Required'
                          : 'Pending Review'
                      }
                      type={
                        !effectiveApproval.isFullyApproved
                          ? 'w'
                          : effectiveApproval.pdfReviewedForCurrentData && !hasUnsavedChanges
                          ? 'ok'
                          : 'w'
                      }
                    />
                  </div>

                  {!effectiveApproval.isFullyApproved && (
                    <div className="approval-seq-lock-note">
                      <Lock size={13} />
                      <span>Available only after Level 1 (Service In-charge) and Level 2 (Import &amp; Export In-charge) approve.</span>
                    </div>
                  )}

                  {effectiveApproval.isFullyApproved && hasUnsavedChanges && (
                    <div className="approval-seq-lock-note">
                      <AlertTriangle size={13} />
                      <span>Claim details have unsaved edits. Save changes first so the PDF contains the latest data.</span>
                    </div>
                  )}

                  {effectiveApproval.isFullyApproved && !hasUnsavedChanges && c.pdfReview?.reviewed && !effectiveApproval.pdfReviewedForCurrentData && (
                    <div className="approval-seq-lock-note">
                      <AlertTriangle size={13} />
                      <span>Underlying claim details changed after the previous PDF review. Re-generate and view the updated PDF before submitting.</span>
                    </div>
                  )}

                  {c.pdfReview?.reviewed && (
                    <div className="approval-meta-info">
                      <span>Reviewed By: <strong>{c.pdfReview.reviewedBy}</strong>{c.pdfReview.reviewedByRole ? ` (${c.pdfReview.reviewedByRole})` : ''}</span>
                      {c.pdfReview.reviewedAt && (
                        <span>At: {c.pdfReview.reviewedAt.replace('T', ' ').substring(0, 19)} · Doc: {c.pdfReview.pdfDocumentNo || 'CAS'}</span>
                      )}
                    </div>
                  )}

                  <div className="approval-level-actions">
                    <button
                      type="button"
                      className={`btn-inline-approve ${(!effectiveApproval.isFullyApproved || hasUnsavedChanges) ? 'btn-disabled' : ''}`}
                      onClick={handleGenerateReviewPdf}
                      disabled={!effectiveApproval.isFullyApproved || hasUnsavedChanges}
                      data-testid="btn-generate-review-pdf"
                      title={
                        !effectiveApproval.isFullyApproved
                          ? 'Complete Level 1 & Level 2 approvals first'
                          : hasUnsavedChanges
                          ? 'Save pending edits before generating review PDF'
                          : 'Generate and open Claims Sheet PDF with latest approved details'
                      }
                    >
                      <FileText size={13} /> Generate / View Claims Sheet PDF
                    </button>
                    {reviewedPdfResult && (
                      <button
                        type="button"
                        className="btn-inline-approve"
                        onClick={() => downloadPdf(reviewedPdfResult.blob, reviewedPdfResult.fileName)}
                        title="Download latest reviewed Claims Sheet PDF"
                      >
                        <Download size={12} /> Download PDF
                      </button>
                    )}
                  </div>
                </div>

                {/* STAGE 4: REVIEW AND SUBMIT */}
                <div
                  className={`approval-level-card ${
                    effectiveApproval.isSubmitted
                      ? 'level-approved'
                      : !effectiveApproval.canSubmitFinal || hasUnsavedChanges
                      ? 'level-locked'
                      : 'level-pending'
                  }`}
                  data-testid="approval-stage-4-submit"
                >
                  <div className="approval-level-header">
                    <div>
                      <span className="section-subtitle">STAGE 4 — FINAL SUBMISSION</span>
                      <h5>Review and Submit</h5>
                    </div>
                    <StatusBadge
                      status={
                        effectiveApproval.isSubmitted
                          ? 'Submitted'
                          : effectiveApproval.canSubmitFinal && !hasUnsavedChanges
                          ? 'Ready to Submit'
                          : 'Locked'
                      }
                      type={
                        effectiveApproval.isSubmitted
                          ? 'ok'
                          : effectiveApproval.canSubmitFinal && !hasUnsavedChanges
                          ? 'info'
                          : 'w'
                      }
                    />
                  </div>

                  {!effectiveApproval.isSubmitted && (!effectiveApproval.canSubmitFinal || hasUnsavedChanges) && (
                    <div className="approval-seq-lock-note">
                      <Lock size={13} />
                      <span>
                        {!effectiveApproval.isFullyApproved
                          ? 'Locked until Level 1 & Level 2 approvals are complete.'
                          : hasUnsavedChanges
                          ? 'Locked: Save changes and re-review the Claims Sheet PDF first.'
                          : 'Locked: Generate & view the latest Claims Sheet PDF (Stage 3) before submitting.'}
                      </span>
                    </div>
                  )}

                  {effectiveApproval.isSubmitted && c.finalSubmission && (
                    <div className="approval-meta-info" data-testid="final-submission-meta">
                      <span>Submitted By: <strong>{c.finalSubmission.submittedBy}</strong>{c.finalSubmission.submittedByRole ? ` (${c.finalSubmission.submittedByRole})` : ''}</span>
                      {c.finalSubmission.submittedAt && (
                        <span>At: {c.finalSubmission.submittedAt.replace('T', ' ').substring(0, 19)}</span>
                      )}
                    </div>
                  )}

                  <label className="form-field">
                    <span className="field-label">Submission Remarks</span>
                    <textarea
                      rows={2}
                      value={submissionRemarksInput}
                      onChange={e => setSubmissionRemarksInput(e.target.value)}
                      placeholder="Optional final submission notes..."
                      disabled={effectiveApproval.isSubmitted || !effectiveApproval.canSubmitFinal || !canSubmitFinal || hasUnsavedChanges}
                      className={(effectiveApproval.isSubmitted || !effectiveApproval.canSubmitFinal || !canSubmitFinal || hasUnsavedChanges) ? 'field-locked' : ''}
                    />
                  </label>

                  <div className="approval-level-actions">
                    <button
                      type="button"
                      className={`btn-inline-approve ${
                        (effectiveApproval.isSubmitted || !effectiveApproval.canSubmitFinal || !canSubmitFinal || hasUnsavedChanges)
                          ? 'btn-disabled'
                          : 'btn-submit-final'
                      }`}
                      onClick={handleReviewAndSubmit}
                      disabled={effectiveApproval.isSubmitted || !effectiveApproval.canSubmitFinal || !canSubmitFinal || hasUnsavedChanges}
                      data-testid="btn-review-and-submit"
                      title={
                        effectiveApproval.isSubmitted
                          ? 'Claim has already been submitted'
                          : !canSubmitFinal
                          ? 'Authorization required for final submission'
                          : (!effectiveApproval.canSubmitFinal || hasUnsavedChanges)
                          ? 'Complete approvals and up-to-date PDF review first'
                          : 'Confirm PDF review and finalize claim submission'
                      }
                    >
                      <CheckCircle2 size={13} /> {effectiveApproval.isSubmitted ? 'Submitted' : 'Review and Submit'}
                    </button>
                  </div>
                </div>
              </div>

              {/* APPROVAL HISTORY */}
              <div className="approval-history-block">
                <span className="field-label">Approval History ({(c.approvalHistory || []).length})</span>
                {(!c.approvalHistory || c.approvalHistory.length === 0) ? (
                  <p className="approval-history-empty">No approval actions recorded yet.</p>
                ) : (
                  <ul className="approval-history-list">
                    {c.approvalHistory.map(h => (
                      <li key={h.id} className="approval-history-item">
                        <strong>L{h.level} ({h.levelName}): {h.action}</strong>
                        <span> · {h.performedBy} ({h.performedByRole})</span>
                        <span> · {h.timestamp.replace('T', ' ').substring(0, 19)}</span>
                        {h.remarks && <em> — "{h.remarks}"</em>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </fieldset>
  );

  const renderOemSection = () => (
            <fieldset className="enterprise-fieldset highlight-oem-box">
              <legend><Building2 size={16} /> Block 6 — OEM-Mandatory First Control</legend>
              <p className="fieldset-notice">
                <AlertTriangle size={14} /> QMS Milestone Control: OEM Claim Number is optional for interim sourcing and can be recorded when confirmed by principal supplier.
              </p>
              <div className="form-grid-3">
                <label className="form-field">
                  <span className="field-label">OEM Claim No. (Optional)</span>
                  <input 
                    type="text" 
                    value={c.oemClaimNo} 
                    onChange={e => set('oemClaimNo', e.target.value)} 
                    placeholder="e.g. OEM-TY-2425-001 (Optional)"
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">OEM Claim Date</span>
                  <input type="date" value={c.oemClaimDate} onChange={e => set('oemClaimDate', e.target.value)} />
                </label>
                <label className="form-field">
                  <span className="field-label">OEM Claim Outcome</span>
                  <select value={c.oemClaimOutcome} onChange={e => handleOutcomeChange(e.target.value as any)}>
                    <option value="Pending">Pending</option>
                    <option value="Settled">Settled</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Partial">Partial</option>
                  </select>
                </label>
                {/* CHANGE 1: DYNAMIC REMARK BOX FOR SELECTED OEM CLAIM OUTCOME */}
                {c.oemClaimOutcome && (
                  <label className="form-field span-3 dynamic-remark-field" data-testid="oem-outcome-remark-box">
                    <span className="field-label dynamic-remark-label">
                      <span>
                        {c.oemClaimOutcome === 'Rejected'
                          ? 'Reason for Rejection (OEM Claim Outcome)'
                          : c.oemClaimOutcome === 'Settled'
                          ? 'Settlement Remark (OEM Claim Outcome)'
                          : c.oemClaimOutcome === 'Partial'
                          ? 'Partial Outcome Remark (OEM Claim Outcome)'
                          : 'Pending Outcome Remark (OEM Claim Outcome)'}
                      </span>
                      <span
                        className={`dynamic-remark-badge ${
                          c.oemClaimOutcome === 'Settled'
                            ? 'badge-ok'
                            : c.oemClaimOutcome === 'Rejected'
                            ? 'badge-bad'
                            : c.oemClaimOutcome === 'Partial'
                            ? 'badge-info'
                            : 'badge-w'
                        }`}
                      >
                        {c.oemClaimOutcome}
                      </span>
                    </span>
                    <textarea
                      rows={2}
                      value={c.oemOutcomeRemark ?? c.oemOutcomeRemarks?.[c.oemClaimOutcome] ?? ''}
                      onChange={e => handleOutcomeRemarkChange(e.target.value)}
                      placeholder={
                        c.oemClaimOutcome === 'Rejected'
                          ? 'Explain why the OEM rejected this claim...'
                          : c.oemClaimOutcome === 'Settled'
                          ? 'Explain OEM settlement confirmation or adjustment notes...'
                          : c.oemClaimOutcome === 'Partial'
                          ? 'Explain why the OEM approved only part of this claim...'
                          : 'Explain current pending status or awaiting OEM action...'
                      }
                    />
                  </label>
                )}
                {/* CHANGE 1 & 2: OEM SETTLEMENT EXPECTED / COMPLETED METHOD + OTHERS DETAILS */}
                <div className="form-field">
                  <label className="form-field">
                    <span className="field-label">
                      {c.oemClaimOutcome === 'Settled' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <span>OEM Settlement Completed As</span>
                          <span style={{ fontSize: '10px', color: '#15803d', background: '#dcfce7', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                            Settled
                          </span>
                        </span>
                      ) : c.oemClaimOutcome === 'Rejected' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <span>OEM Settlement Expected</span>
                          <span style={{ fontSize: '10px', color: '#b91c1c', background: '#fee2e2', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                            N/A (Rejected)
                          </span>
                        </span>
                      ) : c.oemClaimOutcome === 'Partial' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <span>OEM Settlement Expected</span>
                          <span style={{ fontSize: '10px', color: '#0369a1', background: '#e0f2fe', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                            Accepted Items
                          </span>
                        </span>
                      ) : (
                        'OEM Settlement Expected'
                      )}
                    </span>
                    <select 
                      value={c.oemSettlementExpected} 
                      onChange={e => handleSettlementChange(e.target.value as SettlementMethod)}
                      disabled={c.oemClaimOutcome === 'Rejected'}
                      className={c.oemClaimOutcome === 'Rejected' ? 'field-locked' : ''}
                    >
                      {c.oemClaimOutcome === 'Settled' ? (
                        <>
                          <option value="">— Select Completed Settlement Method —</option>
                          <option value="Replacement">Replacement (Physical Replacement Part/Unit Provided)</option>
                          <option value="Credit Note">Credit Note (Financial Credit Note Issued by OEM)</option>
                          <option value="Others">Others (Specify Alternative Settlement Method)</option>
                        </>
                      ) : c.oemClaimOutcome === 'Rejected' ? (
                        <option value="">— N/A (Claim Rejected by OEM) —</option>
                      ) : (
                        <>
                          <option value="">— Select Expected Settlement —</option>
                          <option value="Replacement">Replacement</option>
                          <option value="Credit Note">Credit Note</option>
                          <option value="Others">Others</option>
                        </>
                      )}
                    </select>
                  </label>
                  {c.oemClaimOutcome !== 'Rejected' && c.oemSettlementExpected === 'Others' && (
                    <label className="form-field dynamic-remark-field dynamic-remark-inline" data-testid="oem-settlement-others-box">
                      <span className="field-label dynamic-remark-label">
                        <span>Settlement Details (Others)</span>
                        <span className="dynamic-remark-badge badge-info">Others</span>
                      </span>
                      <textarea
                        rows={2}
                        value={c.oemSettlementOtherDetails || ''}
                        onChange={e => set('oemSettlementOtherDetails', e.target.value)}
                        placeholder="Specify alternative OEM settlement method or details..."
                      />
                    </label>
                  )}
                </div>
                <div className="form-field">
                  <label className="form-field">
                    <span className="field-label">
                      OEM response
                      <span style={{ fontSize: '10px', color: '#1d4ed8', background: '#dbeafe', padding: '1px 5px', borderRadius: '4px', marginLeft: '4px' }}>Input Team</span>
                    </span>
                    <select 
                      value={c.vendorResponse} 
                      onChange={e => handleVendorResponseChange(e.target.value as Response)}
                      disabled={!canEditInput}
                      className={!canEditInput ? 'field-locked' : ''}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Approved">Approved</option>
                      <option value="Reject">Reject</option>
                    </select>
                  </label>
                  {(c.vendorResponse === 'Approved' || c.vendorResponse === 'Reject') && (
                    <label className="form-field dynamic-remark-field dynamic-remark-inline" data-testid="vendor-response-remark-box">
                      <span className="field-label dynamic-remark-label">
                        <span>
                          {c.vendorResponse === 'Reject' ? 'Reason for Rejection' : 'Approval Remark'}
                        </span>
                        <span className={`dynamic-remark-badge ${c.vendorResponse === 'Reject' ? 'badge-bad' : 'badge-ok'}`}>
                          {c.vendorResponse}
                        </span>
                      </span>
                      <textarea
                        rows={2}
                        value={c.vendorResponseRemark ?? c.vendorResponseRemarks?.[c.vendorResponse] ?? ''}
                        onChange={e => handleVendorResponseRemarkChange(e.target.value)}
                        placeholder={
                          c.vendorResponse === 'Reject'
                            ? 'Explain why customer/claim status was rejected...'
                            : 'Record customer approval confirmation or notes...'
                        }
                        disabled={!canEditInput}
                        className={!canEditInput ? 'field-locked' : ''}
                      />
                    </label>
                  )}
                </div>
              </div>
              {/* CHANGE 1 VISIBILITY: CLEAR SETTLEMENT METHOD BANNER WHEN SETTLED */}
              {c.oemClaimOutcome === 'Settled' && (
                <div style={{ marginTop: '12px' }}>
                  {c.oemSettlementExpected ? (
                    <div style={{ padding: '8px 12px', borderRadius: '6px', background: '#f0fdf4', border: '1px solid #86efac', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <CheckCircle2 size={16} color="#16a34a" />
                        <span style={{ fontSize: '12px', color: '#166534', fontWeight: 500 }}>
                          OEM Settlement Method Recorded: <strong>{c.oemSettlementExpected}</strong>
                          {c.oemSettlementExpected === 'Others' && c.oemSettlementOtherDetails ? ` — ${c.oemSettlementOtherDetails}` : ''}
                        </span>
                      </div>
                      <span style={{ fontSize: '11px', color: '#15803d', fontWeight: 600, background: '#dcfce7', padding: '2px 8px', borderRadius: '10px' }}>
                        {c.oemSettlementExpected === 'Credit Note'
                          ? 'Financial Credit Note Received'
                          : c.oemSettlementExpected === 'Others'
                          ? 'Alternative Settlement Recorded'
                          : 'Physical Replacement Part Received'}
                      </span>
                    </div>
                  ) : (
                    <div style={{ padding: '8px 12px', borderRadius: '6px', background: '#fffbeb', border: '1px solid #fde68a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <AlertTriangle size={16} color="#d97706" />
                      <span style={{ fontSize: '12px', color: '#92400e' }}>
                        Claim outcome is marked as <strong>Settled</strong>. Please select whether the OEM provided a <strong>Credit Note</strong>, <strong>Replacement</strong>, or <strong>Others</strong>.
                      </span>
                    </div>
                  )}
                </div>
              )}
              {/* CHANGE 2: PARTIAL CLAIM OUTCOME — ACCEPTED AND REJECTED ITEMS */}
              {c.oemClaimOutcome === 'Partial' && (
                <div 
                  className="partial-outcome-panel" 
                  style={{ 
                    marginTop: '16px', 
                    padding: '16px', 
                    background: '#f8fafc', 
                    border: '1.5px solid #cbd5e1', 
                    borderRadius: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Split size={18} color="#0284c7" />
                      <div>
                        <strong style={{ fontSize: '13px', color: '#0f172a' }}>Partial Claim Outcome — Item Disposition Breakdown</strong>
                        <p style={{ margin: 0, fontSize: '11px', color: '#64748b' }}>
                          Record and distinguish which items/parts were accepted versus rejected by the OEM for this claim.
                        </p>
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>
                      Outcome: Partial
                    </span>
                  </div>
                  {/* Clearly Distinguishable 2-Column Sections for Accepted vs Rejected */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    {/* SECTION A: ACCEPTED ITEMS / PARTS */}
                    <div 
                      className="accepted-parts-section" 
                      style={{ 
                        background: '#f0fdf4', 
                        border: '1.5px solid #86efac', 
                        borderRadius: '6px', 
                        padding: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '13px', color: '#166534' }}>
                          <CheckCircle2 size={16} color="#16a34a" /> Accepted Items / Parts
                        </label>
                        <span style={{ fontSize: '10px', background: '#dcfce7', color: '#15803d', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                          OEM Approved
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={c.oemAcceptedParts || ''}
                        onChange={e => set('oemAcceptedParts', e.target.value)}
                        placeholder="List accepted items/parts, serial numbers, quantities, or approved scope..."
                        style={{ 
                          width: '100%', 
                          fontSize: '12px', 
                          padding: '8px', 
                          borderRadius: '4px', 
                          border: '1px solid #bbf7d0', 
                          background: '#ffffff',
                          boxSizing: 'border-box',
                          fontFamily: 'inherit',
                          resize: 'vertical'
                        }}
                      />
                      {availablePartsList.length > 0 && (
                        <div>
                          <span style={{ fontSize: '10px', color: '#15803d', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                            Quick-add from Claimed Parts:
                          </span>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {availablePartsList.map((p, idx) => (
                              <button
                                key={`acc-p-${idx}`}
                                type="button"
                                onClick={() => handleAddPartTo('accepted', p)}
                                style={{
                                  fontSize: '11px',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  border: '1px solid #86efac',
                                  background: '#ffffff',
                                  color: '#166534',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title={`Add ${p.partNo} to Accepted Items`}
                              >
                                <Plus size={10} /> {p.partNo || `Part ${idx + 1}`} (Qty: {p.qty})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    {/* SECTION B: REJECTED ITEMS / PARTS */}
                    <div 
                      className="rejected-parts-section" 
                      style={{ 
                        background: '#fef2f2', 
                        border: '1.5px solid #fca5a5', 
                        borderRadius: '6px', 
                        padding: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '13px', color: '#991b1b' }}>
                          <XCircle size={16} color="#dc2626" /> Rejected Items / Parts
                        </label>
                        <span style={{ fontSize: '10px', background: '#fee2e2', color: '#b91c1c', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                          OEM Rejected
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={c.oemRejectedParts || ''}
                        onChange={e => set('oemRejectedParts', e.target.value)}
                        placeholder="List rejected items/parts, serial numbers, quantities, and OEM rejection reasons..."
                        style={{ 
                          width: '100%', 
                          fontSize: '12px', 
                          padding: '8px', 
                          borderRadius: '4px', 
                          border: '1px solid #fecaca', 
                          background: '#ffffff',
                          boxSizing: 'border-box',
                          fontFamily: 'inherit',
                          resize: 'vertical'
                        }}
                      />
                      {availablePartsList.length > 0 && (
                        <div>
                          <span style={{ fontSize: '10px', color: '#991b1b', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                            Quick-add from Claimed Parts:
                          </span>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {availablePartsList.map((p, idx) => (
                              <button
                                key={`rej-p-${idx}`}
                                type="button"
                                onClick={() => handleAddPartTo('rejected', p)}
                                style={{
                                  fontSize: '11px',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  border: '1px solid #fca5a5',
                                  background: '#ffffff',
                                  color: '#991b1b',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title={`Add ${p.partNo} to Rejected Items`}
                              >
                                <Plus size={10} /> {p.partNo || `Part ${idx + 1}`} (Qty: {p.qty})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </fieldset>
  );

  const renderInterimSection = () => (
            <fieldset className="enterprise-fieldset">
              <legend>
                <div className="section-legend-header">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><AlertTriangle size={16} /> Block 7 — Interim Sourcing Controls</span>
                  <span className={`fieldset-team-tag ${canEditStore ? 'editable' : 'readonly'}`}>
                    {canEditStore ? <Check size={12} /> : <Lock size={12} />}
                    <span>Store Team {canEditStore ? 'Editable' : 'Only (Read-Only)'}</span>
                  </span>
                </div>
              </legend>
              <div className="form-grid-3">
                <label className="form-field">
                  <span className="field-label">Interim Sourcing Option</span>
                  <select 
                    value={c.interimOption} 
                    onChange={e => set('interimOption', e.target.value as any)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  >
                    <option value="">— None (Standard OEM Flow) —</option>
                    <option value="A">Option A: Stock Transfer from Branch</option>
                    <option value="B">Option B: Advance Dispatch from HO</option>
                    <option value="C">Option C: Local Purchase / Procurement</option>
                  </select>
                </label>
                {/* 5.1 Branch Transfer Request No. with Branch Selection */}
                <div className="form-field">
                  <span className="field-label">Branch Transfer Request No.</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <select 
                        value={c.branchTransferBranch || ''} 
                        onChange={e => set('branchTransferBranch', e.target.value)}
                        disabled={!canEditStore}
                        className={!canEditStore ? 'field-locked' : ''}
                        style={{ flex: 1 }}
                        title="Select Branch for Transfer Request"
                      >
                        <option value="">— Select Source Branch —</option>
                        {BRANCHES.map(b => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                      <input 
                        type="text" 
                        value={c.branchTransferRequestNo} 
                        onChange={e => set('branchTransferRequestNo', e.target.value)} 
                        placeholder="e.g. BTR-KAN-004"
                        disabled={!canEditStore}
                        className={!canEditStore ? 'field-locked' : ''}
                        style={{ flex: 1.2 }}
                      />
                    </div>
                    {c.branchTransferBranch && (
                      <div style={{ fontSize: '11px', color: '#0284c7', background: 'rgba(2,132,199,0.08)', padding: '2px 8px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content' }}>
                        <span>Selected Branch:</span> <strong>{c.branchTransferBranch}</strong>
                      </div>
                    )}
                  </div>
                </div>
                {/* 5.2 Local PO No. with Vendor Selection */}
                <div className="form-field">
                  <span className="field-label">Local PO No. & Vendor</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input 
                        type="text"
                        list="available-po-vendors"
                        value={c.localPOVendor || ''} 
                        onChange={e => set('localPOVendor', e.target.value)} 
                        placeholder="Select or enter Vendor..."
                        disabled={!canEditStore}
                        className={!canEditStore ? 'field-locked' : ''}
                        style={{ flex: 1 }}
                      />
                      <datalist id="available-po-vendors">
                        {availableVendors.map(v => <option key={v} value={v} />)}
                      </datalist>
                      <input 
                        type="text" 
                        value={c.localPO} 
                        onChange={e => set('localPO', e.target.value)} 
                        placeholder="e.g. PO-LOC-2026-088"
                        disabled={!canEditStore}
                        className={!canEditStore ? 'field-locked' : ''}
                        style={{ flex: 1 }}
                      />
                    </div>
                    {c.localPOVendor && (
                      <div style={{ fontSize: '11px', color: '#16a34a', background: 'rgba(22,163,74,0.08)', padding: '2px 8px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content' }}>
                        <span>Associated Vendor:</span> <strong>{c.localPOVendor}</strong>
                      </div>
                    )}
                  </div>
                </div>
                {/* 5.3 Local Purchase GRN & Display GRN Date */}
                <div className="form-field">
                  <span className="field-label">Local Purchase GRN & Date</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input 
                        type="text" 
                        value={c.localPurchaseGRN} 
                        onChange={e => {
                          const val = e.target.value;
                          if (!val) {
                            setC(prev => ({ ...prev, localPurchaseGRN: '', localPurchaseGRNDate: '' }));
                          } else {
                            const matchedDate = knownGrnDates[val.trim().toUpperCase()];
                            setC(prev => ({
                              ...prev,
                              localPurchaseGRN: val,
                              localPurchaseGRNDate: matchedDate !== undefined ? matchedDate : (prev.localPurchaseGRNDate || '')
                            }));
                          }
                        }} 
                        placeholder="e.g. GRN-LOC-0941" 
                        disabled={!canEditStore}
                        className={!canEditStore ? 'field-locked' : ''}
                        style={{ flex: 1.2 }}
                      />
                      <input 
                        type="date"
                        value={c.localPurchaseGRNDate || ''}
                        onChange={e => set('localPurchaseGRNDate', e.target.value)}
                        disabled={!c.localPurchaseGRN || !canEditStore}
                        className={(!c.localPurchaseGRN || !canEditStore) ? 'field-locked' : ''}
                        style={{ flex: 1 }}
                        title="GRN Date"
                      />
                    </div>
                    {c.localPurchaseGRN && (
                      c.localPurchaseGRNDate ? (
                        <div style={{ fontSize: '11px', color: '#0369a1', background: 'rgba(3,105,161,0.08)', padding: '2px 8px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content' }}>
                          <span>GRN Date:</span> <strong>{c.localPurchaseGRNDate}</strong>
                        </div>
                      ) : (
                        <div style={{ fontSize: '11px', color: '#b45309', background: 'rgba(180,83,9,0.08)', padding: '2px 8px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content' }}>
                          <span>GRN Date:</span> <em>Date unavailable in records (please specify)</em>
                        </div>
                      )
                    )}
                  </div>
                </div>
                <label className="form-field">
                  <span className="field-label">Temporary Local Purchase Cost (₹)</span>
                  <input 
                    type="number" 
                    value={c.temporaryLocalPurchaseCost ?? ''} 
                    onChange={e => set('temporaryLocalPurchaseCost', e.target.value ? Number(e.target.value) : null)} 
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
              </div>
            </fieldset>
  );

  const renderMovementSection = () => (
            <fieldset className="enterprise-fieldset">
              <legend>
                <div className="section-legend-header">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Truck size={16} /> Block 8 — Material Movement and Logistics</span>
                  <span className={`fieldset-team-tag ${canEditStore ? 'editable' : 'readonly'}`}>
                    {canEditStore ? <Check size={12} /> : <Lock size={12} />}
                    <span>Store Team {canEditStore ? 'Editable' : 'Only (Read-Only)'}</span>
                  </span>
                </div>
              </legend>
              <div className="form-grid-3">
                <label className="form-field">
                  <span className="field-label">Customer Damaged Part Inward</span>
                  <select 
                    value={c.damagedPartInward} 
                    onChange={e => set('damagedPartInward', e.target.value as any)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  >
                    <option value="Y">Y - Inward Received</option>
                    <option value="N">N - Pending</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">Damaged Part GRN No.</span>
                  <input 
                    type="text" 
                    value={c.damagedPartGRNNo} 
                    onChange={e => set('damagedPartGRNNo', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Damaged Part GRN Date</span>
                  <input 
                    type="date" 
                    value={c.damagedPartGRNDate} 
                    onChange={e => set('damagedPartGRNDate', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                {/* Change 2 & 3: Principal New Part Inward In (+ Select Branch) and Delivery To immediately below */}
                <div className="form-field inward-dest-group" data-testid="block8-inward-delivery-group">
                  <label className="form-field">
                    <span className="field-label">Principal New Part Inward In</span>
                    <select
                      value={c.principalNewPartInwardIn || (c.newPartAtBranch === 'Y' && c.newPartAtHO !== 'Y' ? 'Branch' : 'Head Office')}
                      onChange={e => {
                        const dest = e.target.value as PrincipalInwardLocation;
                        setC(prev => ({
                          ...prev,
                          principalNewPartInwardIn: dest,
                          principalNewPartInwardBranch: dest === 'Head Office' ? '' : (prev.principalNewPartInwardBranch || '')
                        }));
                      }}
                      disabled={!canEditStore}
                      className={!canEditStore ? 'field-locked' : ''}
                    >
                      <option value="Head Office">Head Office</option>
                      <option value="Branch">Branch</option>
                    </select>
                  </label>

                  {(c.principalNewPartInwardIn || (c.newPartAtBranch === 'Y' && c.newPartAtHO !== 'Y' ? 'Branch' : 'Head Office')) === 'Branch' && (
                    <label className="form-field" data-testid="inward-branch-select-field">
                      <span className="field-label">Select Branch</span>
                      <select
                        value={c.principalNewPartInwardBranch || ''}
                        onChange={e => set('principalNewPartInwardBranch', e.target.value)}
                        disabled={!canEditStore}
                        className={!canEditStore ? 'field-locked' : ''}
                      >
                        <option value="">— Select Branch —</option>
                        {BRANCHES.map(b => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="form-field" data-testid="oem-delivery-to-field">
                    <span className="field-label">Delivery To</span>
                    <select
                      value={c.oemDeliveryTo || ''}
                      onChange={e => set('oemDeliveryTo', e.target.value)}
                      disabled={!canEditStore}
                      className={!canEditStore ? 'field-locked' : ''}
                    >
                      <option value="">— Select Delivery Destination —</option>
                      {BRANCHES.map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="form-field">
                  <span className="field-label">GRN No.</span>
                  <input 
                    type="text" 
                    value={c.hoGRNNo} 
                    onChange={e => set('hoGRNNo', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">GRN Date</span>
                  <input 
                    type="date" 
                    value={c.hoGRNDate} 
                    onChange={e => set('hoGRNDate', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Claim Challan No.</span>
                  <input 
                    type="text" 
                    value={c.claimChallanNo} 
                    onChange={e => set('claimChallanNo', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Challan Date</span>
                  <input 
                    type="date" 
                    value={c.challanDate} 
                    onChange={e => set('challanDate', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Principal Part Inward in Claimed Branch</span>
                  <select 
                    value={c.newPartAtBranch} 
                    onChange={e => set('newPartAtBranch', e.target.value as any)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  >
                    <option value="Y">Y - Inward in Branch</option>
                    <option value="N">N - No</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">Branch GRN No.</span>
                  <input 
                    type="text" 
                    value={c.branchGRNNo} 
                    onChange={e => set('branchGRNNo', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Branch GRN Date</span>
                  <input 
                    type="date" 
                    value={c.branchGRNDate} 
                    onChange={e => set('branchGRNDate', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Turel New Part Outward</span>
                  <select 
                    value={c.turelNewPartOutward} 
                    onChange={e => set('turelNewPartOutward', e.target.value as any)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  >
                    <option value="Y">Y - Outward Dispatched</option>
                    <option value="N">N - No</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">Delivery Note No.</span>
                  <input 
                    type="text" 
                    value={c.deliveryNoteNo || ''} 
                    onChange={e => set('deliveryNoteNo', e.target.value)} 
                    placeholder="e.g. DN-TSC-2526-001"
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Delivery Note Date</span>
                  <input 
                    type="date" 
                    value={c.deliveryNoteDate || ''} 
                    onChange={e => set('deliveryNoteDate', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
                <label className="form-field">
                  <span className="field-label">Customer Receipt Date</span>
                  <input 
                    type="date" 
                    value={c.customerReceiptDate} 
                    onChange={e => set('customerReceiptDate', e.target.value)}
                    disabled={!canEditStore}
                    className={!canEditStore ? 'field-locked' : ''}
                  />
                </label>
              </div>
            </fieldset>
  );

  const renderAutoFieldsSection = () => (
            <fieldset className="enterprise-fieldset auto-yellow-section">
              <legend>
                <Sparkles size={16} /> Section 4 — Automatically Generated Fields (Excel Workflow)
              </legend>
              <div className="auto-section-intro">
                <Info size={15} />
                <span>
                  <strong>Read-Only System Derivations:</strong> These values are calculated dynamically from Service, Input, and Store inputs per the Excel master workflow. Manual entry or tampering is strictly prohibited.
                </span>
              </div>
              <div className="auto-metrics-grid">
                {/* 1. Service / Installation Call Status */}
                <div className="auto-metric-card">
                  <div className="auto-metric-label">
                    <span>Service / Call Status</span>
                    <span className={`auto-pill ${d.serviceCallStatusAuto === 'Closed' ? 'auto-pill-closed' : 'auto-pill-open'}`}>
                      {d.serviceCallStatusAuto}
                    </span>
                  </div>
                  <div className="auto-metric-value">
                    {d.serviceCallStatusAuto}
                  </div>
                  <div className="auto-metric-formula">
                    Derived: Closed once customer receipt / part outward is confirmed
                  </div>
                </div>
                {/* 2. Organization Claim Status */}
                <div className="auto-metric-card">
                  <div className="auto-metric-label">
                    <span>Organization Claim Status</span>
                    <span className={`auto-pill ${d.orgClaimStatusAuto === 'Closed' ? 'auto-pill-closed' : 'auto-pill-open'}`}>
                      {d.orgClaimStatusAuto}
                    </span>
                  </div>
                  <div className="auto-metric-value">
                    {d.orgClaimStatusAuto}
                  </div>
                  <div className="auto-metric-formula">
                    Derived: Closed once all 4 closure gates pass & formal note generated
                  </div>
                </div>
                {/* 3. Final Status (Auto) */}
                <div className="auto-metric-card" style={{ gridColumn: 'span 2' }}>
                  <div className="auto-metric-label">
                    <span>Final Status (Auto)</span>
                    <span className={`auto-pill ${
                      d.finalStatusAuto.includes('Dispatch') ? 'auto-pill-dispatch' :
                      d.finalStatusAuto.includes('Inward') ? 'auto-pill-inward' :
                      d.finalStatusAuto.includes('Rejected') ? 'auto-pill-rejected' :
                      d.finalStatusAuto.includes('Settled') || d.finalStatusAuto.includes('Closed') ? 'auto-pill-closed' :
                      'auto-pill-process'
                    }`}>
                      {d.finalStatusAuto}
                    </span>
                  </div>
                  <div className="auto-metric-value" style={{ fontSize: '14.5px' }}>
                    {d.finalStatusAuto}
                  </div>
                  <div className="auto-metric-formula">
                    Derived from OEM response, Damaged Part Inward, HO/Branch Receipt, Outward Dispatch, Service Status &amp; Claim Status
                  </div>
                </div>
                {/* 4. call to challan */}
                <div className="auto-metric-card">
                  <div className="auto-metric-label">
                    <span>Call to Challan</span>
                    <span className="auto-pill auto-pill-open">{d.callToChallanDays} Days</span>
                  </div>
                  <div className="auto-metric-value">
                    {d.callToChallanDays} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>elapsed days</span>
                  </div>
                  <div className="auto-metric-formula">
                    Calculated: Days between Call Date ({c.callDate || 'N/A'}) & Challan Date ({c.challanDate || 'N/A'})
                  </div>
                </div>
                {/* 5. claim to challan Ageing */}
                <div className="auto-metric-card">
                  <div className="auto-metric-label">
                    <span>Claim to Challan Ageing</span>
                    <span className="auto-pill auto-pill-open">{d.claimToChallanAgeing} Days</span>
                  </div>
                  <div className="auto-metric-value">
                    {d.claimToChallanAgeing} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>days ageing</span>
                  </div>
                  <div className="auto-metric-formula">
                    Calculated: Days between Claim Date ({c.claimDate || 'N/A'}) & Challan Date ({c.challanDate || 'N/A'})
                  </div>
                </div>
              </div>
            </fieldset>
  );

  const renderFinanceSection = () => (
            <fieldset className="enterprise-fieldset">
              <legend><DollarSign size={16} /> 9. FINANCE & RECEIVABLES</legend>
              <div className="form-grid-3">
                <label className="form-field">
                  <span className="field-label">OEM Replacement Received (Gate 2)</span>
                  <select value={c.oemReplacementReceived} onChange={e => set('oemReplacementReceived', e.target.value as any)}>
                    <option value="Y">Y - Replacement Received</option>
                    <option value="N">N - Pending</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">Credit Note Verified (Gate 2)</span>
                  <select value={c.creditNoteVerified} onChange={e => set('creditNoteVerified', e.target.value as any)}>
                    <option value="Y">Y - Verified by Finance</option>
                    <option value="N">N - Pending</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">Inventory Adjusted (Gate 3)</span>
                  <select value={c.inventoryAdjusted} onChange={e => set('inventoryAdjusted', e.target.value as any)}>
                    <option value="Y">Y - Internal Stock Adjusted</option>
                    <option value="N">N - Pending</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">Finance Receivable Cleared (Gate 4)</span>
                  <select value={c.financeReceivableCleared} onChange={e => set('financeReceivableCleared', e.target.value as any)}>
                    <option value="Y">Y - Cleared</option>
                    <option value="N">N - Pending</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">Local Expense Settled (Gate 4)</span>
                  <select value={c.localPurchaseExpenseSettled} onChange={e => set('localPurchaseExpenseSettled', e.target.value as any)}>
                    <option value="Y">Y - Expense Settled / Reversed</option>
                    <option value="N">N - Pending</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">OEM Credit Value (₹)</span>
                  <input type="number" value={c.oemCreditValue ?? ''} onChange={e => set('oemCreditValue', e.target.value ? Number(e.target.value) : null)} />
                </label>
              </div>
            </fieldset>
  );

  const renderCapaSection = () => (
            <fieldset className="enterprise-fieldset">
              <legend><HelpCircle size={16} /> 10. CAPA & ISO CLAUSE CONTROLS</legend>
              <div className="form-grid-3">
                <label className="form-field">
                  <span className="field-label">CAPA No.</span>
                  <input type="text" value={c.capaNo} onChange={e => set('capaNo', e.target.value)} placeholder="e.g. CAPA-001" />
                </label>
                <label className="form-field">
                  <span className="field-label">CAPA Status</span>
                  <select value={c.capaStatus} onChange={e => handleCapaStatusChange(e.target.value as any)}>
                    <option value="N/A">N/A</option>
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Closed">Closed</option>
                  </select>
                </label>
                <label className="form-field">
                  <span className="field-label">ISO Clause Ref.</span>
                  <input type="text" value={c.isoClauseRef} onChange={e => set('isoClauseRef', e.target.value)} placeholder="e.g. Cl. 8.7 / 10.2" />
                </label>
                {c.capaStatus !== 'N/A' && (
                  <label className="form-field span-3 dynamic-remark-field" data-testid="capa-status-remark-box">
                    <span className="field-label dynamic-remark-label">
                      <span>
                        {c.capaStatus === 'Closed'
                          ? 'CAPA Closure & Verification Remark'
                          : c.capaStatus === 'In Progress'
                          ? 'CAPA Progress Remark'
                          : 'CAPA Open / Action Remark'}
                      </span>
                      <span
                        className={`dynamic-remark-badge ${
                          c.capaStatus === 'Closed'
                            ? 'badge-ok'
                            : c.capaStatus === 'Open'
                            ? 'badge-bad'
                            : 'badge-w'
                        }`}
                      >
                        {c.capaStatus}
                      </span>
                    </span>
                    <textarea
                      rows={2}
                      value={c.capaRemark ?? c.capaRemarks?.[c.capaStatus] ?? ''}
                      onChange={e => handleCapaRemarkChange(e.target.value)}
                      placeholder={
                        c.capaStatus === 'Closed'
                          ? 'Record CAPA closure confirmation and effectiveness verification details...'
                          : c.capaStatus === 'In Progress'
                          ? 'Record corrective action progress and interim containment notes...'
                          : 'Explain nonconformity trigger and required corrective action...'
                      }
                    />
                  </label>
                )}
              </div>
            </fieldset>
  );

  const renderVaultSection = () => (
            <div className="drawer-section-group">
              <DocumentVault 
                claim={c} 
                documents={documents} 
                onAddDocument={handleAddVaultDocument} 
              />
            </div>
  );

  const renderAuditSection = () => (
            <div className="audit-trail-container">
              <div className="section-title-bar">
                <History size={16} />
                <h4>12. SYSTEM AUDIT TRAIL LOGS</h4>
              </div>
              <p className="audit-disclaimer">
                System field-level change history. Business milestones and official documents are tracked in the Complete Claim Ledger.
              </p>
              <div className="audit-table-wrapper">
                <table className="audit-table">
                  <thead>
                    <tr>
                      <th>Date / Time</th>
                      <th>User</th>
                      <th>Action</th>
                      <th>Previous State</th>
                      <th>New Value / Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(c.auditLogs && c.auditLogs.length > 0) ? (
                      c.auditLogs.map(log => (
                        <tr key={log.id}>
                          <td><span className="audit-time">{log.timestamp}</span></td>
                          <td><strong>{log.user}</strong></td>
                          <td><span className="audit-action">{log.action}</span></td>
                          <td><span className="audit-prev">{log.previousValue || '—'}</span></td>
                          <td><span className="audit-new">{log.newValue || '—'}</span></td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="empty-table-msg">Initial registration. System records subsequent updates.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
  );


  return (
    <div className="overlay">
      <aside className="enterprise-drawer">
        {/* DRAWER HEADER */}
        <header className="drawer-header">
          <div className="header-meta">
            <div className="title-row">
              <span className="qms-tag">CONTROLLED CLAIM RECORD</span>
              <StatusBadge status={c.source || 'MANUAL_PILOT'} type="info" />
              <StatusBadge
                status={d.finalStatusAuto}
                type={
                  d.finalStatusAuto.includes('Rejected')
                    ? 'bad'
                    : d.finalStatusAuto.includes('Completed') || d.final === 'Closed'
                    ? 'ok'
                    : 'w'
                }
              />
              <StatusBadge
                status={effectiveApproval.currentStage}
                type={
                  effectiveApproval.currentStage.includes('Rejected')
                    ? 'bad'
                    : effectiveApproval.isFullyApproved
                    ? 'ok'
                    : 'w'
                }
              />
            </div>
            <h2 className="claim-heading">{c.claimNo || 'New Claim Filing'}</h2>
            <p className="claim-sub">
              {c.customerName ? `${c.customerName} · Call No: ${c.callNo || 'N/A'}` : 'Fill in call & component details below.'}
            </p>
          </div>
          <div className="header-actions">
            <button 
              type="button" 
              className="secondary-btn" 
              onClick={() => {
                const res = generateMilestonePdf('CLAIM_NOTE', c);
                viewPdf(res.dataUrl);
              }}
              title="Preview Claims Application Sheet PDF"
            >
              <FileText size={16} />
              <span>Claims Sheet</span>
            </button>
            <button type="button" className="secondary-btn" onClick={onClose}>Cancel</button>
            <button type="button" className="primary-btn" onClick={save}>
              <Save size={16} />
              <span>Save Changes</span>
            </button>
            <button type="button" className="drawer-close-x" onClick={onClose}>×</button>
          </div>
        </header>

        {/* TEAM PERMISSIONS WORKFLOW BANNER (CLAIM WORKFLOW SPEC) */}
        <div className="drawer-team-banner">
          <div className="drawer-team-banner-left">
            <span>User: <strong>{currentUser.name}</strong></span>
            <span>•</span>
            <span>Workflow Team:</span>
            <span className={`team-badge team-badge-${userTeam.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}>
              {userTeam}
            </span>
          </div>
          <div className="drawer-team-banner-right">
            <span className={`team-indicator-tag ${canEditService ? 'team-badge-service' : 'readonly'}`} title="Section 1: Claim Information & Defect Details">
              Sec 1: {canEditService ? '✓ Service (Edit)' : '🔒 Read-Only'}
            </span>
            <span className={`team-indicator-tag ${canEditInput ? 'team-badge-input' : 'readonly'}`} title="Section 2: Commercial & Invoice Numbers">
              Sec 2: {canEditInput ? '✓ Input (Edit)' : '🔒 Read-Only'}
            </span>
            <span className={`team-indicator-tag ${canEditStore ? 'team-badge-store' : 'readonly'}`} title="Section 3: Stores, GRN & Movement">
              Sec 3: {canEditStore ? '✓ Store (Edit)' : '🔒 Read-Only'}
            </span>
            <span className="team-indicator-tag team-badge-auto" title="Section 4: Auto-Generated Fields">
              Sec 4: ⚡ Auto
            </span>
          </div>
        </div>

        {/* SECTION QUICK FILTER TABS */}
        <div className="drawer-nav-bar">
          <button 
            type="button"
            className={`drawer-nav-tab ${activeTabSection === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTabSection('all')}
          >
            All Sections
          </button>
          {sections.map(s => {
            const Icon = s.icon;
            return (
              <button
                type="button"
                key={s.id}
                className={`drawer-nav-tab ${activeTabSection === s.id ? 'active' : ''}`}
                onClick={() => setActiveTabSection(s.id)}
              >
                <Icon size={14} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* DRAWER MAIN CONTENT */}
        {/* DRAWER MAIN CONTENT */}
        <main className="drawer-body">
          {activeTabSection === "all" ? (
            <div className="erp-layout-container">
              {/* TIER 1: TOP SECTION — MAIN DOCUMENT & CLAIM INFORMATION (ERP TOP PANEL) */}
              <section className="erp-main-info-section" aria-label="Claim Document Information">
                <div className="erp-main-info-col-left">
                  {renderClaimInfoSection()}
                </div>
                <div className="erp-main-info-col-right">
                  {renderCustomerProductSection()}
                  {renderCommercialInvoiceSection()}
                </div>
              </section>

              {/* TIER 2: MIDDLE SECTION — ITEMIZED DEFECT AUDIT TABLE */}
              <section className="erp-products-section" aria-label="Itemized Defect Audit">
                {renderPartManagerSection()}
              </section>

              {/* TIER 3: BOTTOM SECTION — SUPPORTING WORKFLOW SECTIONS (ERP SIDE-BY-SIDE PANELS) */}
              <section className="erp-supporting-grid" aria-label="Workflow and Supporting Sections">
                <div className="erp-supporting-col-left">
                  {renderApprovalWorkflowSection()}
                  {renderOemSection()}
                  {renderInterimSection()}
                  {renderMovementSection()}
                  {renderFinanceSection()}
                  {renderCapaSection()}
                </div>
                <div className="erp-supporting-col-right">
                  {renderClosureSection()}
                  {renderAutoFieldsSection()}
                  {renderLedgerSection()}
                  {renderVaultSection()}
                  {renderAuditSection()}
                </div>
              </section>
            </div>
          ) : (
            <div className="single-section-view">
              {activeTabSection === "info" && renderClaimInfoSection()}
              {activeTabSection === "customer" && (
                <>
                  {renderCustomerProductSection()}
                  {renderPartManagerSection()}
                </>
              )}
              {activeTabSection === "commercial" && renderCommercialInvoiceSection()}
              {activeTabSection === "approval" && renderApprovalWorkflowSection()}
              {activeTabSection === "oem" && renderOemSection()}
              {activeTabSection === "interim" && renderInterimSection()}
              {activeTabSection === "movement" && (
                <>
                  {renderMovementSection()}
                  {renderAutoFieldsSection()}
                </>
              )}
              {activeTabSection === "auto" && renderAutoFieldsSection()}
              {activeTabSection === "finance" && renderFinanceSection()}
              {activeTabSection === "capa" && renderCapaSection()}
              {activeTabSection === "closure" && renderClosureSection()}
              {activeTabSection === "ledger" && renderLedgerSection()}
              {activeTabSection === "vault" && renderVaultSection()}
              {activeTabSection === "audit" && renderAuditSection()}
            </div>
          )}
        </main>

        {/* DRAWER FOOTER */}
        <footer className="drawer-footer">
          <div className="footer-meta">
            <span>Claim ID: <code>{c.id}</code></span>
            <span>Created: {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : 'N/A'}</span>
            {c.closingNoteNo && (
              <span className="footer-closed-stamp">✓ Formally Closed ({c.closingNoteNo})</span>
            )}
          </div>
          <div className="footer-buttons">
            <button type="button" className="secondary-btn" onClick={onClose}>Cancel</button>
            <button type="button" className="primary-btn" onClick={save}>
              <Save size={16} />
              <span>Save & Validate Claim</span>
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
