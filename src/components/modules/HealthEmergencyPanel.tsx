import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, HeartPulse, Plus, ShieldAlert, Trash2, X } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { maskPhone } from '../../lib/privacyUtils';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

interface HealthNote {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  bloodGroup?: string;
  allergies?: string;
  medicalNotes?: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  recordedBy: string;
}

export function HealthEmergencyPanel() {
  const { user, effectiveRole, language } = useAuth();
  const { students } = useSchoolData();
  const isOm = language === 'om';
  const canAccess = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const [notes, setNotes] = useState<HealthNote[]>([]);
  const [permissionBlocked, setPermissionBlocked] = useState(false);
  const [showPhones, setShowPhones] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    studentId: students[0]?.id || '',
    bloodGroup: '',
    allergies: '',
    medicalNotes: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
  });

  useEffect(() => {
    if (!canAccess) return;
    const q = query(collection(db, 'student_health_notes'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPermissionBlocked(false);
        setNotes(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HealthNote, 'id'>),
          }))
        );
      },
      (err) => {
        if ((err as { code?: string }).code === 'permission-denied') {
          setPermissionBlocked(true);
        } else {
          handleFirestoreError(err, OperationType.LIST, 'student_health_notes');
        }
      }
    );
    return unsub;
  }, [canAccess]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canAccess) return;
    const st = students.find((s) => s.id === form.studentId);
    if (!st || !form.emergencyContactName.trim() || !form.emergencyContactPhone.trim()) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'student_health_notes', generateDocId('hlt')), {
        studentId: st.id,
        studentName: st.fullName.slice(0, 180),
        classId: st.classId,
        className: (st.className || st.classId).slice(0, 80),
        bloodGroup: form.bloodGroup.trim().slice(0, 15),
        allergies: form.allergies.trim().slice(0, 300),
        medicalNotes: form.medicalNotes.trim().slice(0, 600),
        emergencyContactName: form.emergencyContactName.trim().slice(0, 120),
        emergencyContactPhone: form.emergencyContactPhone.trim().slice(0, 30),
        recordedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setForm({
        studentId: students[0]?.id || '',
        bloodGroup: '',
        allergies: '',
        medicalNotes: '',
        emergencyContactName: '',
        emergencyContactPhone: '',
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'permission-denied') {
        setPermissionBlocked(true);
      } else {
        handleFirestoreError(err, OperationType.CREATE, 'student_health_notes');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'student_health_notes', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `student_health_notes/${id}`);
    }
  };

  if (!canAccess) return null;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <HeartPulse className="w-4 h-4 text-rose-600" />
          <div>
            <div className="text-sm font-bold text-[#0f2422] font-heading">
              {isOm ? 'Odeeffannoo Fayyaa & Bilbila Balaa' : 'Student Health & Emergency Contacts'}
            </div>
            <div className="text-[11px] text-slate-500">
              {isOm
                ? 'Admin fi barsiisota qofaaf iccitiin eegama.'
                : 'Restricted strictly to Admin and Teachers.'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPhones((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dce4e0] text-xs font-semibold text-[#0b3936] hover:bg-[#f4f9f6] cursor-pointer"
          >
            {showPhones ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPhones ? (isOm ? 'Dhoksi' : 'Hide Phones') : (isOm ? 'Mul’isi' : 'Show Phones')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({ ...prev, studentId: prev.studentId || students[0]?.id || '' }));
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0b6855] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {isOm ? 'Odeeffannoo Dabali' : 'Add Health Note'}
          </button>
        </div>
      </div>

      {permissionBlocked && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-950">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            {isOm
              ? 'Galmeen fayyaa iccitii eeguuf collection haaraa `student_health_notes` fayyadama. Maaloo `firestore.rules` haaraa gara Firebase project keessanitti fe’aa (deploy).'
              : 'Private health records use the restricted `student_health_notes` collection. Deploy the updated `firestore.rules` to your Firebase project to enable reading/saving.'}
          </span>
        </div>
      )}

      <div className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#dce4e0] bg-[#f8fbf9] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">{isOm ? 'Barataa & Kutaa' : 'Student & Grade'}</th>
                <th className="py-3 px-4">{isOm ? 'Garee Dhiigaa' : 'Blood'}</th>
                <th className="py-3 px-4">{isOm ? 'Allergii / Gorsa Fayyaa' : 'Allergies & Medical Notes'}</th>
                <th className="py-3 px-4">{isOm ? 'Bilbila Yeroo Balaa' : 'Emergency Contact'}</th>
                <th className="py-3 px-4 text-right">{isOm ? 'Gocha' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    {isOm ? 'Galmeen fayyaa ammaaf hin jiru.' : 'No health or emergency records added yet.'}
                  </td>
                </tr>
              ) : (
                notes.map((n) => (
                  <tr key={n.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0f2422]">{n.studentName}</div>
                      <div className="text-[11px] text-slate-500">{n.className}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-rose-700">
                      {showPhones ? n.bloodGroup || '—' : n.bloodGroup ? '••' : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-xs">
                      {n.allergies && (
                        <div className="font-semibold text-amber-800">{n.allergies}</div>
                      )}
                      <div>{n.medicalNotes || (n.allergies ? '' : '—')}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{n.emergencyContactName}</div>
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        {showPhones ? n.emergencyContactPhone : maskPhone(n.emergencyContactPhone)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {effectiveRole === 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleDelete(n.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0f2422] font-heading">
                {isOm ? 'Galmee Fayyaa & Balaa' : 'Add Health & Emergency Note'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Barataa *' : 'Student *'}
                </label>
                <select
                  required
                  value={form.studentId}
                  onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.className || s.classId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isOm ? 'Garee Dhiigaa' : 'Blood Group'}
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="e.g. O+"
                    value={form.bloodGroup}
                    onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isOm ? 'Allergii' : 'Allergies'}
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    placeholder="e.g. Peanuts"
                    value={form.allergies}
                    onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Gorsa Fayyaa Dabalataa' : 'Medical Notes'}
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={form.medicalNotes}
                  onChange={(e) => setForm({ ...form, medicalNotes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isOm ? 'Maqaa Bilbila Balaa *' : 'Emergency Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.emergencyContactName}
                    onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {isOm ? 'Lakkoofsa Bilbilaa *' : 'Emergency Phone *'}
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={30}
                    value={form.emergencyContactPhone}
                    onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {isOm ? 'Dhiisi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0d7c66] rounded-lg hover:bg-[#0b6855] disabled:opacity-50"
                >
                  {saving ? '...' : isOm ? 'Olkaa’i' : 'Save Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
