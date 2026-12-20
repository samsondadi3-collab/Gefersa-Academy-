import React, { useMemo, useState } from 'react';
import { Camera, Eye, EyeOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { compressImageToDataUrl, isSafeImageDataUrl } from '../../lib/imageUtils';
import { maskEmail, maskPhone } from '../../lib/privacyUtils';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { VALIDATION_LIMITS, type Teacher } from '../../types/school';

export function TeachersModule({ globalSearch }: { globalSearch: string }) {
  const { effectiveRole } = useAuth();
  const { teachers, classes, subjects, users } = useSchoolData();
  const isAdminRole = effectiveRole === 'admin';

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [viewing, setViewing] = useState<Teacher | null>(null);
  const [showPrivateContact, setShowPrivateContact] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    email: '',
    phone: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    qualification: '',
    position: '',
    workingHours: '08:00 - 15:30',
    doj: new Date().toISOString().slice(0, 10),
    address: '',
    photoDataUrl: '',
  });
  const [photoBusy, setPhotoBusy] = useState(false);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 480, 220000);
      setForm((prev) => ({ ...prev, photoDataUrl: dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const filteredTeachers = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.fullName.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        (t.qualification || '').toLowerCase().includes(q) ||
        (t.position || '').toLowerCase().includes(q)
    );
  }, [teachers, globalSearch]);

  const openAdd = () => {
    setEditing(null);
    setErrorMsg(null);
    setForm({
      firstName: '',
      middleName: '',
      lastName: '',
      email: '',
      phone: '',
      gender: 'Male',
      qualification: '',
      position: '',
      workingHours: '08:00 - 15:30',
      doj: new Date().toISOString().slice(0, 10),
      address: '',
      photoDataUrl: '',
    });
    setModalOpen(true);
  };

  const openEdit = (t: Teacher) => {
    setEditing(t);
    setErrorMsg(null);
    setForm({
      firstName: t.firstName,
      middleName: t.middleName || '',
      lastName: t.lastName,
      email: t.email,
      phone: t.phone || '',
      gender: t.gender || 'Male',
      qualification: t.qualification || '',
      position: t.position || '',
      workingHours: t.workingHours || '08:00 - 15:30',
      doj: t.doj || '',
      address: t.address || '',
      photoDataUrl: t.photoDataUrl || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const emailTrimmed = form.email.trim().toLowerCase();
    const phoneTrimmed = form.phone.trim();

    if (
      teachers.some(
        (t) => t.email.toLowerCase() === emailTrimmed && t.id !== editing?.id
      )
    ) {
      setErrorMsg('A teacher with this email address already exists.');
      return;
    }

    if (
      phoneTrimmed &&
      teachers.some(
        (t) => (t.phone || '').trim() === phoneTrimmed && t.id !== editing?.id
      )
    ) {
      setErrorMsg('This phone number is already registered with another teacher.');
      return;
    }

    const fullName = [form.firstName.trim(), form.middleName.trim(), form.lastName.trim()]
      .filter(Boolean)
      .join(' ')
      .slice(0, VALIDATION_LIMITS.fullNameMax);

    const matchedUser = users.find(
      (u) => u.email.toLowerCase() === form.email.trim().toLowerCase()
    );

    const payload = {
      firstName: form.firstName.trim().slice(0, VALIDATION_LIMITS.firstNameMax),
      middleName: form.middleName.trim().slice(0, VALIDATION_LIMITS.firstNameMax),
      lastName: form.lastName.trim().slice(0, VALIDATION_LIMITS.lastNameMax),
      fullName,
      email: form.email.trim().slice(0, VALIDATION_LIMITS.emailMax),
      phone: form.phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
      gender: form.gender,
      qualification: form.qualification.trim().slice(0, 120),
      position: form.position.trim().slice(0, 100),
      workingHours: form.workingHours.trim().slice(0, 40),
      doj: form.doj.trim().slice(0, 30),
      address: form.address.trim().slice(0, VALIDATION_LIMITS.addressMax),
      userUid: editing?.userUid || matchedUser?.uid || '',
      photoDataUrl: form.photoDataUrl || '',
    };

    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'teachers', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const newId = generateDocId('tch');
        await setDoc(doc(db, 'teachers', newId), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        editing ? `teachers/${editing.id}` : 'teachers'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'teachers', id));
      setSelectedIds((prev) => prev.filter((item) => item !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teachers/${id}`);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const id of selectedIds) {
        batch.delete(doc(db, 'teachers', id));
      }
      await batch.commit();
      setSelectedIds([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'teachers/bulk');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-600 tabular-nums">
            {filteredTeachers.length} faculty members
          </span>
          {isAdminRole && selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Selected ({selectedIds.length})
            </button>
          )}
        </div>

        {isAdminRole && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700"
          >
            <Plus className="w-4 h-4" />
            Add Teacher
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {isAdminRole && (
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        filteredTeachers.length > 0 &&
                        selectedIds.length === filteredTeachers.length
                      }
                      onChange={(e) =>
                        setSelectedIds(
                          e.target.checked ? filteredTeachers.map((t) => t.id) : []
                        )
                      }
                    />
                  </th>
                )}
                <th className="py-3 px-4">Teacher</th>
                <th className="py-3 px-4">Qualification & Position</th>
                <th className="py-3 px-4">Working Hours</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={isAdminRole ? 6 : 5} className="py-10 text-center text-slate-500">
                    No teachers found.
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60">
                    {isAdminRole && (
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(t.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, t.id]
                                : prev.filter((id) => id !== t.id)
                            )
                          }
                        />
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {isSafeImageDataUrl(t.photoDataUrl) ? (
                          <img
                            src={t.photoDataUrl}
                            alt={t.fullName}
                            className="w-9 h-9 rounded-full object-cover border border-[#dce4e0] shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#e8f5f1] text-[#0b5546] flex items-center justify-center text-xs font-bold shrink-0">
                            {t.firstName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-slate-900">{t.fullName}</div>
                          <div className="text-xs text-slate-500">{t.gender || 'Faculty'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{t.qualification || '—'}</div>
                      <div className="text-xs text-slate-500">{t.position || ''}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                      {t.workingHours || '08:00 - 15:30'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{isAdminRole ? maskEmail(t.email) : '••••••'}</div>
                      <div className="tabular-nums">{t.phone ? (isAdminRole ? maskPhone(t.phone) : '••••••') : ''}</div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowPrivateContact(false);
                            setViewing(t);
                          }}
                          className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg"
                          title="View profile"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {isAdminRole && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(t)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                              title="Edit teacher"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(t.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                              title="Delete teacher"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 my-8 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 font-heading">
                {editing ? 'Edit Teacher' : 'Add Teacher'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-4 p-3 rounded-xl bg-[#f6f8f7] border border-[#e2e8e5]">
                {isSafeImageDataUrl(form.photoDataUrl) ? (
                  <img
                    src={form.photoDataUrl}
                    alt="Faculty portrait preview"
                    className="w-14 h-14 rounded-full object-cover border border-[#dce4e0] shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#e8f5f1] text-[#0b5546] flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[#0b3936]">Teacher Portrait Photo</div>
                  <p className="text-[11px] text-slate-500">Optional staff photo displayed in directory &amp; profile.</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#dce4e0] rounded-lg text-xs font-medium text-[#0f2422] cursor-pointer hover:bg-slate-50">
                      <Camera className="w-3.5 h-3.5 text-[#0d7c66]" />
                      {photoBusy ? 'Processing...' : 'Upload Photo'}
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    {form.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, photoDataUrl: '' }))}
                        className="text-xs text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Middle Name</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.middleName}
                    onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    maxLength={200}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                  <select
                    value={form.gender}
                    onChange={(e) =>
                      setForm({ ...form, gender: e.target.value as 'Male' | 'Female' | 'Other' })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Qualification</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.qualification}
                    onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Position</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={form.position}
                    onChange={(e) => setForm({ ...form, position: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Working Hours</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.workingHours}
                    onChange={(e) => setForm({ ...form, workingHours: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Joining Date</label>
                  <input
                    type="date"
                    value={form.doj}
                    onChange={(e) => setForm({ ...form, doj: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  maxLength={250}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update Teacher' : 'Create Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-lg">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                {isSafeImageDataUrl(viewing.photoDataUrl) ? (
                  <img
                    src={viewing.photoDataUrl}
                    alt={viewing.fullName}
                    className="w-14 h-14 rounded-full object-cover border border-[#dce4e0] shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#e8f5f1] text-[#0b5546] flex items-center justify-center text-lg font-bold shrink-0">
                    {viewing.firstName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-xs font-medium text-[#0d7c66]">{viewing.position || 'Faculty'}</div>
                  <h3 className="text-xl font-bold text-slate-900 font-heading">{viewing.fullName}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-sm border-t border-slate-100 pt-4">
              <div>
                <dt className="text-xs text-slate-400">Qualification</dt>
                <dd className="font-medium text-slate-800">{viewing.qualification || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Working Hours</dt>
                <dd className="font-medium text-slate-800 tabular-nums">{viewing.workingHours || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Email</dt>
                <dd className="text-slate-800">{showPrivateContact && isAdminRole ? viewing.email : maskEmail(viewing.email)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Phone</dt>
                <dd className="text-slate-800 tabular-nums">{showPrivateContact && isAdminRole ? (viewing.phone || '—') : maskPhone(viewing.phone)}</dd>
              </div>
              {isAdminRole && (
                <div className="col-span-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowPrivateContact((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {showPrivateContact ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showPrivateContact ? 'Hide Contact' : 'Show Contact'}</span>
                  </button>
                </div>
              )}
              <div className="col-span-2">
                <dt className="text-xs text-slate-400">Assigned Homeroom Classes</dt>
                <dd className="text-slate-800">
                  {classes.filter((c) => c.teacherId === viewing.id).map((c) => c.name).join(', ') || 'None'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-400">Assigned Subjects</dt>
                <dd className="text-slate-800">
                  {subjects
                    .filter((s) => s.teacherId === viewing.id)
                    .map((s) => `${s.name} (${s.className || s.classId})`)
                    .join(', ') || 'None'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
