import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { timestampToDate } from '../lib/formatters';
import { makeEntityId } from '../lib/media';
import { sanitizeText } from '../lib/validation';
import type { Report, ReportReasonType, ReportStatus, ReportTargetType } from '../types/domain';
import { recordAuditLog } from './storeService';

export async function submitReport(params: {
  reporterUid: string;
  reporterEmail?: string;
  reporterName?: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reasonType: ReportReasonType;
  description: string;
}): Promise<string> {
  const reportId = makeEntityId('rep');
  try {
    const payload: Record<string, unknown> = {
      id: reportId,
      reporterUid: params.reporterUid,
      targetType: params.targetType,
      targetId: params.targetId,
      targetLabel: sanitizeText(params.targetLabel, 160),
      reasonType: params.reasonType,
      description: sanitizeText(params.description, 600),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.reporterEmail) payload.reporterEmail = sanitizeText(params.reporterEmail, 160);
    if (params.reporterName) payload.reporterName = sanitizeText(params.reporterName, 120);

    await setDoc(doc(db, 'reports', reportId), payload);

    await recordAuditLog({
      entityType: 'report',
      entityId: reportId,
      action: 'denuncia_submetida',
      status: 'pending',
      newStatus: 'pending',
      actorUid: params.reporterUid,
      actorRole: 'consumer',
      actorEmail: params.reporterEmail,
      changesSummary: `${params.targetType}: ${params.targetLabel} (${params.reasonType})`,
    });

    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function listAllReportsAdmin(): Promise<Report[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reports'), limit(100)));
    return snap.docs
      .map((d) => d.data() as Report)
      .sort(
        (a, b) =>
          (timestampToDate(b.updatedAt)?.getTime() || 0) -
          (timestampToDate(a.updatedAt)?.getTime() || 0)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function listMyReports(uid: string): Promise<Report[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'reports'), where('reporterUid', '==', uid), limit(30))
    );
    return snap.docs
      .map((d) => d.data() as Report)
      .sort(
        (a, b) =>
          (timestampToDate(b.createdAt)?.getTime() || 0) -
          (timestampToDate(a.createdAt)?.getTime() || 0)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function resolveReportAdmin(params: {
  report: Report;
  status: ReportStatus;
  resolutionNote: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const { report, status, resolutionNote, adminUid, adminEmail } = params;
  try {
    const previousStatus = report.status;
    await updateDoc(doc(db, 'reports', report.id), {
      status,
      resolutionNote: sanitizeText(resolutionNote, 500),
      resolvedByUid: adminUid,
      resolvedByEmail: sanitizeText(adminEmail, 160),
      resolvedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await recordAuditLog({
      entityType: 'report',
      entityId: report.id,
      action: `denuncia_${status}`,
      status,
      previousStatus,
      newStatus: status,
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      reason: resolutionNote || undefined,
      changesSummary: `${report.targetLabel} (${report.reasonType})`,
    });

    // Notify reporter of resolution
    const notifId = makeEntityId('ntf');
    try {
      await setDoc(doc(db, 'users', report.reporterUid, 'notifications', notifId), {
        userId: report.reporterUid,
        title: `Denúncia atualizada: ${sanitizeText(report.targetLabel, 80)}`,
        body:
          resolutionNote ||
          `A sua denúncia passou para o estado "${status === 'resolved' ? 'Resolvida' : status === 'dismissed' ? 'Arquivada' : 'Em análise'}".`,
        type: 'admin_notice',
        read: false,
        relatedId: report.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking notification
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${report.id}`);
  }
}
