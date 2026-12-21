import { Claim, CAPA, Config, DEFAULT_CONFIG, ClaimEvent, ClaimDocument, ClaimPartImage, commitClaimSequence, computeAutoFields, validateTeamFieldChanges, buildAutomatedStatusHistoryEntry, getEffectiveApprovalState, computeClaimPdfSnapshotHash } from './domain';
import { AppUser, generateInitialUsers, DEFAULT_ADMIN_USER } from './auth';

export interface Repository {
  claims(): Promise<Claim[]>;
  saveClaim(c: Claim, currentUser?: AppUser): Promise<void>;
  capas(): Promise<CAPA[]>;
  saveCAPA(c: CAPA): Promise<void>;
  config(): Promise<Config>;
  saveConfig(c: Config): Promise<void>;
  reset(): Promise<void>;

  // User & Identity Management
  getUsers(): Promise<AppUser[]>;
  getUserById(id: string): Promise<AppUser | null>;
  saveUser(user: AppUser): Promise<void>;
  deleteUser(id: string): Promise<void>;
  getCurrentUser(): Promise<AppUser>;
  setCurrentUser(user: AppUser): Promise<void>;

  // Claim Ledger & Documents Extensions
  getClaimEvents(claimId: string): Promise<ClaimEvent[]>;
  addClaimEvent(event: ClaimEvent): Promise<void>;
  getClaimDocuments(claimId: string): Promise<ClaimDocument[]>;
  addClaimDocument(doc: ClaimDocument): Promise<void>;
  getClaimDocument(documentId: string): Promise<ClaimDocument | null>;

  // Part-wise Image Attachments
  getClaimPartImages(claimId: string, partId?: string): Promise<ClaimPartImage[]>;
  addClaimPartImage(image: ClaimPartImage): Promise<void>;
  deleteClaimPartImage(imageId: string): Promise<void>;
  deleteClaimPartImagesByPart(claimId: string, partId: string): Promise<void>;
}

const get = <T>(k: string, d: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null') ?? d;
  } catch {
    return d;
  }
};

export class MockRepository implements Repository {
  async claims(): Promise<Claim[]> {
    const x = get<Claim[]>('tsc.claims', []);
    if (!x.length) {
      return [];
    }
    // Ensure part images from tsc.claim_part_images are populated in parts
    const partImages = await this.getClaimPartImages('');
    return x.map(c => {
      if (c.parts && c.parts.length > 0) {
        const claimImages = partImages.filter(img => img.claimId === c.id);
        const updatedParts = c.parts.map(p => {
          const imgsForPart = claimImages.filter(img => img.partId === p.id);
          if (imgsForPart.length > 0 && (!p.images || p.images.length === 0)) {
            return { ...p, images: imgsForPart };
          }
          return p;
        });
        return { ...c, parts: updatedParts };
      }
      return c;
    });
  }

  async saveClaim(c: Claim, currentUser?: AppUser): Promise<void> {
    // Keep scalar qty summed from parts; keep Customer/Product partNo independent from Itemized Defect Audit (Change 2)
    if (c.parts && c.parts.length > 0) {
      c.description = c.parts[0]?.description || c.description;
      c.qty = c.parts.reduce((sum, p) => sum + (Number(p.qty) || 0), 0);
    }

    const a = await this.claims();
    const i = a.findIndex(x => x.id === c.id);
    const existing = i >= 0 ? a[i] : null;

    let claimToSave = c;
    if (currentUser) {
      const validation = validateTeamFieldChanges(c, existing, currentUser);
      if (!validation.allowed) {
        throw new Error(`Team Permission Violation: ${validation.violations.join('; ')}`);
      }
      claimToSave = validation.sanitized;
    } else {
      const effective = getEffectiveApprovalState(claimToSave);
      if (!effective.canProceedToLevel2 && claimToSave.importExportApproval?.status && claimToSave.importExportApproval.status !== 'Pending') {
        throw new Error('Sequential Approval Violation: Level 1 (Service In-charge) approval is mandatory before Import & Export In-charge approval.');
      }
      if (existing?.finalSubmission?.status === 'Submitted' && claimToSave.finalSubmission?.status === 'Submitted' && existing.finalSubmission.submittedAt !== claimToSave.finalSubmission.submittedAt) {
        throw new Error('Duplicate Submission Blocked: This claim has already been finalized and submitted.');
      }
      if (claimToSave.finalSubmission?.status === 'Submitted' && existing?.finalSubmission?.status !== 'Submitted') {
        const expectedHash = computeClaimPdfSnapshotHash(claimToSave);
        if (!effective.isFullyApproved) {
          throw new Error('Sequential Workflow Violation: Level 1 and Level 2 approvals must be completed before final submission.');
        }
        if (!claimToSave.pdfReview?.reviewed || claimToSave.pdfReview.snapshotHash !== expectedHash) {
          throw new Error('PDF Review Required: Claims Sheet PDF must be generated and reviewed for the latest claim details before submission.');
        }
      }
      if (claimToSave.principalNewPartInwardIn === 'Head Office') {
        claimToSave = { ...claimToSave, principalNewPartInwardBranch: '' };
      }
      if (claimToSave.category !== 'Other') {
        claimToSave = { ...claimToSave, categoryOtherRemark: '' };
      }
      const auto = computeAutoFields(claimToSave);
      claimToSave = {
        ...claimToSave,
        ...auto
      };
    }

    const statusHistoryLog = buildAutomatedStatusHistoryEntry(existing, claimToSave, currentUser);
    if (statusHistoryLog) {
      claimToSave = {
        ...claimToSave,
        auditLogs: [statusHistoryLog, ...(claimToSave.auditLogs || [])]
      };
    }

    if (i < 0) {
      a.push(claimToSave);
    } else {
      a[i] = claimToSave;
    }
    localStorage.setItem('tsc.claims', JSON.stringify(a));
    if (claimToSave.claimNo) {
      commitClaimSequence(claimToSave.claimNo);
    }

    // Also persist any images from claimToSave.parts
    if (claimToSave.parts) {
      for (const part of claimToSave.parts) {
        if (part.images && part.images.length > 0) {
          for (const img of part.images) {
            await this.addClaimPartImage(img);
          }
        }
      }
    }
  }

  async capas(): Promise<CAPA[]> {
    return get<CAPA[]>('tsc.capa', []);
  }

  async saveCAPA(c: CAPA): Promise<void> {
    const a = await this.capas();
    const i = a.findIndex(x => x.id === c.id);
    if (i < 0) {
      a.push(c);
    } else {
      a[i] = c;
    }
    localStorage.setItem('tsc.capa', JSON.stringify(a));
  }

  async config(): Promise<Config> {
    return get<Config>('tsc.config', DEFAULT_CONFIG);
  }

  async saveConfig(c: Config): Promise<void> {
    localStorage.setItem('tsc.config', JSON.stringify(c));
  }

  async reset(): Promise<void> {
    [
      'tsc.claims',
      'tsc.capa',
      'tsc.config',
      'tsc.claim_events',
      'tsc.claim_documents',
      'tsc.claim_part_images',
      'tsc.users',
      'tsc.current_user',
      'tsc.claim_sequence_registry'
    ].forEach(k => {
      localStorage.removeItem(k);
    });
  }

  // User & Identity Methods
  async getUsers(): Promise<AppUser[]> {
    const users = get<AppUser[]>('tsc.users', []);
    if (!users.length) {
      const initial = generateInitialUsers();
      localStorage.setItem('tsc.users', JSON.stringify(initial));
      return initial;
    }
    return users;
  }

  async getUserById(id: string): Promise<AppUser | null> {
    const users = await this.getUsers();
    const query = id.toLowerCase().trim();
    return users.find(u => 
      u.id.toLowerCase() === query || 
      u.employeeId.toLowerCase() === query || 
      u.username.toLowerCase() === query ||
      u.email.toLowerCase() === query
    ) || null;
  }

  async saveUser(user: AppUser): Promise<void> {
    const users = await this.getUsers();
    const idx = users.findIndex(u => u.id === user.id);
    if (idx < 0) {
      users.push(user);
    } else {
      users[idx] = user;
    }
    localStorage.setItem('tsc.users', JSON.stringify(users));

    // If current logged-in user was updated, keep session in sync
    const current = get<AppUser | null>('tsc.current_user', null);
    if (current && current.id === user.id) {
      localStorage.setItem('tsc.current_user', JSON.stringify(user));
    }
  }

  async deleteUser(id: string): Promise<void> {
    const users = await this.getUsers();
    const filtered = users.filter(u => u.id !== id);
    localStorage.setItem('tsc.users', JSON.stringify(filtered));
  }

  async getCurrentUser(): Promise<AppUser> {
    const user = get<AppUser | null>('tsc.current_user', null);
    if (user) return user;
    const all = await this.getUsers();
    const admin = all[0] || DEFAULT_ADMIN_USER;
    localStorage.setItem('tsc.current_user', JSON.stringify(admin));
    return admin;
  }

  async setCurrentUser(user: AppUser): Promise<void> {
    localStorage.setItem('tsc.current_user', JSON.stringify(user));
  }

  async getClaimEvents(claimId: string): Promise<ClaimEvent[]> {
    const all = get<ClaimEvent[]>('tsc.claim_events', []);
    return all.filter(e => e.claimId === claimId);
  }

  async addClaimEvent(event: ClaimEvent): Promise<void> {
    const list = get<ClaimEvent[]>('tsc.claim_events', []);
    const idx = list.findIndex(e => e.id === event.id);
    if (idx < 0) {
      list.push(event);
    } else {
      list[idx] = event;
    }
    localStorage.setItem('tsc.claim_events', JSON.stringify(list));
  }

  async getClaimDocuments(claimId: string): Promise<ClaimDocument[]> {
    const all = get<ClaimDocument[]>('tsc.claim_documents', []);
    return all.filter(d => d.claimId === claimId);
  }

  async addClaimDocument(doc: ClaimDocument): Promise<void> {
    const list = get<ClaimDocument[]>('tsc.claim_documents', []);
    const idx = list.findIndex(d => d.id === doc.id);
    if (idx < 0) {
      list.push(doc);
    } else {
      list[idx] = doc;
    }
    localStorage.setItem('tsc.claim_documents', JSON.stringify(list));
  }

  async getClaimDocument(documentId: string): Promise<ClaimDocument | null> {
    const list = get<ClaimDocument[]>('tsc.claim_documents', []);
    return list.find(d => d.id === documentId) || null;
  }

  // Part-wise Image Attachment Repository Methods
  async getClaimPartImages(claimId: string, partId?: string): Promise<ClaimPartImage[]> {
    const list = get<ClaimPartImage[]>('tsc.claim_part_images', []);
    if (!claimId) return list;
    return list.filter(img => img.claimId === claimId && (!partId || img.partId === partId));
  }

  async addClaimPartImage(image: ClaimPartImage): Promise<void> {
    const list = get<ClaimPartImage[]>('tsc.claim_part_images', []);
    const idx = list.findIndex(img => img.id === image.id);
    if (idx < 0) {
      list.push(image);
    } else {
      list[idx] = image;
    }
    localStorage.setItem('tsc.claim_part_images', JSON.stringify(list));

    // Also record in claim documents as a PART_IMAGE document item
    const docItem: ClaimDocument = {
      id: image.id,
      claimId: image.claimId,
      partId: image.partId,
      srNo: image.srNo,
      partNo: image.partNo,
      documentType: 'PART_IMAGE',
      documentNo: `IMG-P${image.srNo}-${image.partNo || 'PART'}`,
      documentDate: image.uploadedAt.substring(0, 10),
      fileName: image.fileName,
      fileUrl: image.fileUrl,
      uploadedBy: image.uploadedBy,
      uploadedAt: image.uploadedAt,
      fileSize: image.fileSize || '120 KB',
      remarks: image.remarks
    };
    await this.addClaimDocument(docItem);

    // Update in-memory / storage claims if present
    const claimsList = get<Claim[]>('tsc.claims', []);
    if (claimsList.length > 0) {
      const claim = claimsList.find(c => c.id === image.claimId);
      if (claim && claim.parts) {
        const part = claim.parts.find(p => p.id === image.partId);
        if (part) {
          if (!part.images) part.images = [];
          const imgIdx = part.images.findIndex(i => i.id === image.id);
          if (imgIdx < 0) {
            part.images.push(image);
          } else {
            part.images[imgIdx] = image;
          }
          localStorage.setItem('tsc.claims', JSON.stringify(claimsList));
        }
      }
    }
  }

  async deleteClaimPartImage(imageId: string): Promise<void> {
    const list = get<ClaimPartImage[]>('tsc.claim_part_images', []);
    const filtered = list.filter(img => img.id !== imageId);
    localStorage.setItem('tsc.claim_part_images', JSON.stringify(filtered));

    // Remove from claim documents
    const docs = get<ClaimDocument[]>('tsc.claim_documents', []);
    if (docs.length > 0) {
      const filteredDocs = docs.filter(d => d.id !== imageId);
      localStorage.setItem('tsc.claim_documents', JSON.stringify(filteredDocs));
    }

    // Remove from claim parts
    const claimsList = get<Claim[]>('tsc.claims', []);
    if (claimsList.length > 0) {
      let changed = false;
      claimsList.forEach(c => {
        if (c.parts) {
          c.parts.forEach(p => {
            if (p.images) {
              const prevLen = p.images.length;
              p.images = p.images.filter(i => i.id !== imageId);
              if (p.images.length !== prevLen) changed = true;
            }
          });
        }
      });
      if (changed) {
        localStorage.setItem('tsc.claims', JSON.stringify(claimsList));
      }
    }
  }

  async deleteClaimPartImagesByPart(claimId: string, partId: string): Promise<void> {
    const list = get<ClaimPartImage[]>('tsc.claim_part_images', []);
    const filtered = list.filter(img => !(img.claimId === claimId && img.partId === partId));
    localStorage.setItem('tsc.claim_part_images', JSON.stringify(filtered));

    // Remove from claim documents
    const docs = get<ClaimDocument[]>('tsc.claim_documents', []);
    if (docs.length > 0) {
      const filteredDocs = docs.filter(d => !(d.claimId === claimId && d.partId === partId));
      localStorage.setItem('tsc.claim_documents', JSON.stringify(filteredDocs));
    }
  }
}

