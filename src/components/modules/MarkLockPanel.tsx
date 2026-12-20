import React, { useMemo, useState } from 'react';
import { History, Lock, Unlock } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

export const MARK_LOCK_PREFIX = '[MLK] ';
export const MARK_AUDIT_PREFIX = '[AUD] ';

export function buildMarkLockKey(classId: string, examId: string, subjectId: string): string {
  return `${classId}__${examId}__${subjectId}`;
}

export async function logMarkAuditEvent(params: {
  actorUid: string;
  actorName: string;
  actorRole: string;
  classId: string;
  className: string;
  examName: string;
  subjectName: string;
  action: 'SAVE' | 'LOCK' | 'UNLOCK' | 'OVERRIDE';
  count: number;
}) {
  const docId = generateDocId('aud');
  const timestampIso = new Date().toISOString();
  await setDoc(doc(db, 'documents', docId), {
    title: `${MARK_AUDIT_PREFIX}${params.action} · ${params.className} · ${params.subjectName}`.slice(0, 140),
    category: 'Policy',
    classId: params.classId,
    className: params.className.slice(0, 80),
    subjectName: params.subjectName.slice(0, 100),
    description: `${params.action} (${params.count} records) by ${params.actorName} (${params.actorRole})`.slice(0, 600),
    contentBody: JSON.stringify({
      action: params.action,
      examName: params.examName,
      subjectName: params.subjectName,
      count: params.count,
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      at: timestampIso,
    }),
    authorName: params.actorName.slice(0, 120),
    createdBy: params.actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export function MarkLockBar({
  classId,
  className,
  examId,
  examName,
  subjectId,
  subjectName,
  isLocked,
  lockDocId,
}: {
  classId: string;
  className: string;
  examId: string;
  examName: string;
  subjectId: string;
  subjectName: string;
  isLocked: boolean;
  lockDocId?: string;
}) {
  const { user, userProfile, effectiveRole, language } = useAuth();
  const isAdminRole = effectiveRole === 'admin';
  const isOm = language === 'om';
  const [busy, setBusy] = useState(false);

  if (!classId || !examId || !subjectId) return null;

  const handleToggleLock = async () => {
    if (!user || !isAdminRole) return;
    setBusy(true);
    const lockKey = buildMarkLockKey(classId, examId, subjectId);
    try {
      if (isLocked && lockDocId) {
        await deleteDoc(doc(db, 'documents', lockDocId));
        await logMarkAuditEvent({
          actorUid: user.uid,
          actorName: userProfile?.displayName || 'Admin',
          actorRole: 'admin',
          classId,
          className,
          examName,
          subjectName,
          action: 'UNLOCK',
          count: 0,
        });
      } else {
        await setDoc(doc(db, 'documents', generateDocId('mlk')), {
          title: `${MARK_LOCK_PREFIX}${lockKey}`.slice(0, 140),
          category: 'Policy',
          classId,
          className: className.slice(0, 80),
          subjectName: subjectName.slice(0, 100),
          description: `Locked by ${userProfile?.displayName || 'Admin'} (${examName})`.slice(0, 600),
          contentBody: JSON.stringify({
            lockKey,
            examId,
            examName,
            subjectId,
            subjectName,
            lockedAt: new Date().toISOString(),
            lockedBy: user.uid,
          }),
          authorName: (userProfile?.displayName || 'Admin').slice(0, 120),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logMarkAuditEvent({
          actorUid: user.uid,
          actorName: userProfile?.displayName || 'Admin',
          actorRole: 'admin',
          classId,
          className,
          examName,
          subjectName,
          action: 'LOCK',
          count: 0,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'documents/mark_lock');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
        isLocked
          ? 'bg-amber-50 border-amber-200 text-amber-950'
          : 'bg-[#f4f9f6] border-[#d8e6df] text-[#0b3936]'
      }`}
    >
      <div className="flex items-center gap-2 text-xs font-medium">
        {isLocked ? (
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
        ) : (
          <Unlock className="w-4 h-4 text-[#0d7c66] shrink-0" />
        )}
        <span>
          {isLocked
            ? isOm
              ? 'Qabxiin kun Adimiiniin cufameera — barsiisaan jijjiiruu hin danda’u.'
              : 'Marks are locked by Admin. Teachers cannot modify locked scores.'
            : isOm
              ? 'Qabxiin banaadha — jijjiiramni hundi Audit Log irratti galmaa’a.'
              : 'Marks are unlocked for editing. Every save is recorded in the Audit Log.'}
        </span>
      </div>
      {isAdminRole && (
        <button
          type="button"
          disabled={busy}
          onClick={handleToggleLock}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
            isLocked
              ? 'bg-white border border-amber-300 text-amber-900 hover:bg-amber-100'
              : 'bg-[#0b3936] text-white hover:bg-[#082c29]'
          }`}
        >
          {isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          <span>
            {busy
              ? '...'
              : isLocked
                ? isOm ? 'Qabxii Bani' : 'Unlock Marks'
                : isOm ? 'Qabxii Cufi' : 'Lock Marks'}
          </span>
        </button>
      )}
    </div>
  );
}

export function MarkAuditLogPanel() {
  const { language } = useAuth();
  const { documents } = useSchoolData();
  const isOm = language === 'om';

  const logs = useMemo(() => {
    return documents
      .filter((d) => d.title.startsWith(MARK_AUDIT_PREFIX))
      .map((d) => {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = d.contentBody ? JSON.parse(d.contentBody) : {};
        } catch {
          parsed = {};
        }
        return {
          id: d.id,
          action: String(parsed.action || 'SAVE'),
          examName: String(parsed.examName || ''),
          subjectName: String(parsed.subjectName || d.subjectName || ''),
          className: d.className || '',
          count: Number(parsed.count) || 0,
          actorName: String(parsed.actorName || d.authorName || 'Staff'),
          actorRole: String(parsed.actorRole || ''),
          at: String(parsed.at || ''),
        };
      })
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 30);
  }, [documents]);

  return (
    <div className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-3">
      <div className="flex items-center gap-2">
        <History className="w-4 h-4 text-[#0d7c66]" />
        <h4 className="text-sm font-bold text-[#0f2422] font-heading">
          {isOm ? 'Galmee Jijjiirama Qabxii (Audit Log)' : 'Mark Lock & Edit Audit Log'}
        </h4>
      </div>
      {logs.length === 0 ? (
        <p className="text-xs text-slate-500">
          {isOm ? 'Galmeen jijjiirama qabxii ammaaf hin jiru.' : 'No mark edits or lock events logged yet.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3">{isOm ? 'Gocha' : 'Action'}</th>
                <th className="py-2 pr-3">{isOm ? 'Kutaa & Gosa' : 'Class & Subject'}</th>
                <th className="py-2 pr-3">{isOm ? 'Qormaata' : 'Exam'}</th>
                <th className="py-2 pr-3">{isOm ? 'Eenyutu' : 'Actor'}</th>
                <th className="py-2">{isOm ? 'Yoom' : 'Time'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {logs.map((row) => (
                <tr key={row.id}>
                  <td className="py-2 pr-3 font-semibold text-[#0b3936]">
                    {row.action}
                    {row.count > 0 ? ` (${row.count})` : ''}
                  </td>
                  <td className="py-2 pr-3 text-slate-700">
                    {row.className} · {row.subjectName}
                  </td>
                  <td className="py-2 pr-3 text-slate-600">{row.examName || '—'}</td>
                  <td className="py-2 pr-3 text-slate-700">
                    {row.actorName} {row.actorRole ? `(${row.actorRole})` : ''}
                  </td>
                  <td className="py-2 text-slate-500 tabular-nums">
                    {row.at ? row.at.slice(0, 16).replace('T', ' ') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
