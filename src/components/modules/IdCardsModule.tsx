import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  CheckCircle2,
  CreditCard,
  Eye,
  IdCard,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatEthiopianDate, toEthiopianDate } from '../../lib/ethiopianCalendar';
import { compressImageToDataUrl, isSafeImageDataUrl } from '../../lib/imageUtils';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { VALIDATION_LIMITS, type NavSection, type Student, type StudentIdCardRequest } from '../../types/school';
import { BrandLogo } from '../BrandLogo';

function generateBarcodeBars(seed: string): number[] {
  const clean = (seed || 'GEF001').padEnd(10, '0');
  const bars: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    bars.push((code % 3) + 1);
    bars.push(((code >> 2) % 2) + 1);
    bars.push(((code >> 4) % 3) + 1);
  }
  return bars;
}

function StudentTwoSidedIdCard({
  card,
  schoolName,
  schoolAddress,
  schoolPhone,
  language,
}: {
  card: StudentIdCardRequest;
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  language: 'en' | 'om';
}) {
  const today = useMemo(() => new Date(), []);
  const ethToday = useMemo(() => toEthiopianDate(today), [today]);
  const issueEthLabel = useMemo(() => formatEthiopianDate(today, language, false), [today, language]);
  const issueGregLabel = useMemo(() => today.toISOString().slice(0, 10), [today]);
  const expiryEthLabel = `${ethToday.monthNameOm} ${ethToday.day}, ${ethToday.year + 1} ALH`;
  const barcodeWidths = useMemo(
    () => generateBarcodeBars(`${card.rollNo}-${card.studentId}`),
    [card.rollNo, card.studentId]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start justify-items-center print-id-grid">
        {/* FRONT SIDE (FUULA DURA) */}
        <div className="w-full max-w-[410px] rounded-2xl overflow-hidden border-2 border-[#0b3936] bg-white shadow-md">
          <div className="bg-[#0b3936] text-white px-4 py-3 flex items-center justify-between gap-2 border-b-4 border-[#f59e0b]">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo size="sm" className="!h-10 !w-[84px] !p-1" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold tracking-wide uppercase truncate">
                  {schoolName || 'Gefersa Academy'}
                </div>
                <div className="text-[10px] text-amber-300 font-semibold uppercase tracking-wider truncate">
                  {language === 'om'
                    ? 'Kaardii Eenyummaa Barataa (Fuula Dura)'
                    : 'Student Identity Card · Front'}
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] font-bold text-emerald-200 uppercase">
                {language === 'om' ? 'Bara' : 'Session'}
              </div>
              <div className="text-[11px] font-bold tabular-nums text-white">{card.academicYear}</div>
            </div>
          </div>

          <div className="p-4 flex gap-4 bg-[linear-gradient(135deg,#ffffff_0%,#f4f9f6_100%)]">
            <div className="w-24 shrink-0 flex flex-col items-center gap-1.5">
              <div className="w-24 h-28 rounded-xl border-2 border-[#0d7c66] bg-white overflow-hidden flex items-center justify-center">
                {isSafeImageDataUrl(card.photoDataUrl) ? (
                  <img
                    src={card.photoDataUrl}
                    alt={card.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 text-[10px] text-center p-2">
                    <IdCard className="w-7 h-7 mb-1 text-[#0d7c66]/60" />
                    <span>{language === 'om' ? 'Suuraa' : 'Photo'}</span>
                  </div>
                )}
              </div>
              <div className="w-full text-center py-0.5 px-1.5 rounded bg-[#0b3936] text-white text-[10px] font-mono font-bold tabular-nums truncate">
                ID: {card.rollNo}
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  {language === 'om' ? 'Maqaa Guutuu' : 'Student Full Name'}
                </div>
                <div className="text-sm font-extrabold text-[#0b3936] font-heading leading-tight break-words">
                  {card.fullName}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 pt-1">
                <div>
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">
                    {language === 'om' ? 'Kutaa' : 'Grade / Class'}
                  </div>
                  <div className="font-bold text-[#0d7c66] truncate">
                    {card.className || card.classId}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">
                    {language === 'om' ? 'Saala' : 'Gender'}
                  </div>
                  <div className="font-semibold text-slate-800">{card.gender || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">
                    {language === 'om' ? 'Guyyaa Dhalootaa' : 'Date of Birth'}
                  </div>
                  <div className="font-semibold text-slate-800 tabular-nums">{card.dob || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">
                    {language === 'om' ? 'Gosa Dhiigaa' : 'Blood Group'}
                  </div>
                  <div className="font-bold text-rose-700">{card.bloodGroup || '—'}</div>
                </div>
              </div>

              <div className="pt-1.5 border-t border-[#d8e6df] flex items-center justify-between gap-2 text-[10px]">
                <span className="text-slate-500 tabular-nums">
                  {language === 'om' ? 'Guyyaa Bahe' : 'Issued'}: {issueEthLabel}
                </span>
                <span
                  className={`font-bold uppercase ${
                    card.status === 'approved'
                      ? 'text-emerald-700'
                      : card.status === 'rejected'
                        ? 'text-rose-600'
                        : 'text-amber-700'
                  }`}
                >
                  {card.status === 'approved'
                    ? language === 'om'
                      ? 'MIRKANAA’E'
                      : 'VALID'
                    : card.status.toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[#0d7c66] text-white px-4 py-1.5 flex items-center justify-between text-[10px] font-medium">
            <span>Beekumsaa fi Amala Gaarii · KG-1 – Grade 8</span>
            <span className="tabular-nums">{issueGregLabel}</span>
          </div>
        </div>

        {/* BACK SIDE (FUULA DUUBAA) */}
        <div className="w-full max-w-[410px] rounded-2xl overflow-hidden border-2 border-[#0b3936] bg-white shadow-md">
          <div className="bg-[#0f2422] text-white px-4 py-2.5 flex items-center justify-between border-b-2 border-[#0d7c66]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              {language === 'om'
                ? 'Fuula Duubaa · Odeeffannoo Maatii & Reejistraara'
                : 'Identity Card · Back Side & Verification'}
            </span>
            <span className="text-[10px] font-mono text-emerald-200 tabular-nums">{card.rollNo}</span>
          </div>

          <div className="p-4 space-y-3 text-xs bg-white">
            <div className="grid grid-cols-2 gap-3 bg-[#f6f8f7] border border-[#dce4e0] rounded-xl p-3">
              <div>
                <div className="text-[10px] uppercase text-slate-400 font-semibold">
                  {language === 'om' ? 'Maqaa Maatii / Guddistuu' : 'Parent / Guardian'}
                </div>
                <div className="font-bold text-[#0b3936] truncate">
                  {card.parentName || 'Parent on file'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400 font-semibold">
                  {language === 'om' ? 'Bilbila Hatattamaa' : 'Emergency Phone'}
                </div>
                <div className="font-bold text-[#0b3936] tabular-nums">
                  {card.parentPhone || schoolPhone || '—'}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-[10px] uppercase text-slate-400 font-semibold">
                  {language === 'om' ? 'Teessoo Mana Barataa' : 'Home Address'}
                </div>
                <div className="text-slate-700 truncate">
                  {card.address || schoolAddress || 'Gefersa / Burayu, Oromia'}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-600 leading-relaxed bg-[#fffdf6] border border-[#f3d9a4] rounded-lg px-2.5 py-2">
              {language === 'om'
                ? `Kaardiin kun qabeenya ${schoolName} ti. Yoo argame waajjira Reejistraara Mana Barumsaatti (${schoolPhone}) deebisaa.`
                : `This card remains the property of ${schoolName}. If found, please return to the School Registrar Office (${schoolPhone}).`}
            </div>

            <div className="flex items-end justify-between gap-3 pt-1">
              <div className="flex-1">
                <div className="flex items-end gap-[1.5px] h-8 px-1 py-1 border border-slate-200 rounded bg-white w-fit">
                  {barcodeWidths.map((w, idx) => (
                    <span
                      key={idx}
                      className={`inline-block h-full ${idx % 2 === 0 ? 'bg-[#0b3936]' : 'bg-transparent'}`}
                      style={{ width: `${w * 1.5}px` }}
                    />
                  ))}
                </div>
                <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                  {language === 'om' ? 'Turtiin Xumura' : 'Expires'}: {expiryEthLabel}
                </div>
              </div>

              <div className="text-right space-y-1 shrink-0">
                <div className="w-32 border-b border-dashed border-slate-400 pb-1 text-[10px] font-semibold text-[#0b3936] text-center">
                  {card.approvedByName || (language === 'om' ? 'Reejistraara / Admin' : 'Registrar & Admin')}
                </div>
                <div className="text-[10px] text-slate-500">
                  {language === 'om' ? 'Mallattoo & Chaappaa' : 'Authorized Signature & Seal'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StudentIdCardsModule({
  onNavigate,
}: {
  onNavigate?: (section: NavSection) => void;
}) {
  const { user, userProfile, effectiveRole, language, settings } = useAuth();
  const { classes, students, idCardRequests } = useSchoolData();

  const isStaff = effectiveRole === 'admin' || effectiveRole === 'teacher';
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [previewCard, setPreviewCard] = useState<StudentIdCardRequest | null>(null);
  const [reviewingCard, setReviewingCard] = useState<StudentIdCardRequest | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewRollNo, setReviewRollNo] = useState('');
  const [editingRequest, setEditingRequest] = useState<StudentIdCardRequest | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const todayEth = useMemo(() => toEthiopianDate(new Date()), []);
  const defaultAcademicYear = settings?.academicYear || `2025–2026 / ${todayEth.year} ALH`;

  const [form, setForm] = useState({
    studentId: '',
    rollNo: '',
    fullName: '',
    classId: '',
    className: '',
    dob: '',
    bloodGroup: 'O+',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    parentName: '',
    parentPhone: '',
    address: '',
    academicYear: defaultAcademicYear,
    photoDataUrl: '',
  });

  const applyStudentToForm = (st: Student) => {
    const cls = classes.find((c) => c.id === st.classId);
    setForm((prev) => ({
      ...prev,
      studentId: st.id,
      rollNo: st.rollNo || '',
      fullName: st.fullName || `${st.firstName} ${st.lastName}`.trim(),
      classId: st.classId,
      className: st.className || cls?.name || st.classId,
      dob: st.dob || '',
      bloodGroup: st.bloodGroup || prev.bloodGroup || 'O+',
      gender: st.gender || 'Male',
      parentName: st.parentName || userProfile?.displayName || '',
      parentPhone: st.parentPhone || st.phone || userProfile?.phone || '',
      address: st.address || userProfile?.address || 'Gefersa / Burayu',
      academicYear: prev.academicYear || defaultAcademicYear,
      photoDataUrl: st.photoDataUrl || prev.photoDataUrl || '',
    }));
  };

  useEffect(() => {
    if (!form.studentId && students.length > 0 && !editingRequest) {
      applyStudentToForm(students[0]);
    } else if (!form.classId && classes.length > 0) {
      setForm((prev) => ({
        ...prev,
        classId: classes[0].id,
        className: classes[0].name,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, classes]);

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

  const handleSubmitRequest = async (e: React.FormEvent, directApprove = false) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    setBanner(null);

    const resolvedClassId = form.classId || classes[0]?.id || 'cls_grade1';
    const resolvedStudentId = form.studentId || (isStaff ? generateDocId('stu_id') : '');

    if (!resolvedStudentId || !resolvedClassId || !form.fullName.trim() || !form.rollNo.trim()) {
      setErrorMsg(
        language === 'om'
          ? 'Maaloo barataa, lakkoofsa ID fi kutaa guutaa.'
          : 'Please select a student and fill out full name, ID/Roll No, and grade.'
      );
      return;
    }

    const cls = classes.find((c) => c.id === resolvedClassId);
    const shouldApprove = isStaff && directApprove;
    const payload = {
      studentId: resolvedStudentId,
      applicantUid: editingRequest?.applicantUid || user.uid,
      rollNo: form.rollNo.trim().slice(0, VALIDATION_LIMITS.rollNoMax),
      fullName: form.fullName.trim().slice(0, VALIDATION_LIMITS.fullNameMax),
      classId: resolvedClassId,
      className: (form.className || cls?.name || 'Grade 1 — Kutaa 1').slice(0, VALIDATION_LIMITS.classNameMax),
      dob: form.dob.trim().slice(0, 30),
      bloodGroup: form.bloodGroup.trim().slice(0, 15),
      gender: form.gender,
      parentName: form.parentName.trim().slice(0, 140),
      parentPhone: form.parentPhone.trim().slice(0, 30),
      address: form.address.trim().slice(0, 250),
      academicYear: form.academicYear.trim().slice(0, 40) || defaultAcademicYear,
      photoDataUrl: form.photoDataUrl || '',
      status: shouldApprove ? ('approved' as const) : ('pending' as const),
      ...(shouldApprove
        ? {
            approvedBy: user.uid,
            approvedByName: (userProfile?.displayName || 'Registrar / Admin').slice(0, 120),
          }
        : {}),
    };

    setSaving(true);
    try {
      if (editingRequest) {
        await updateDoc(doc(db, 'id_card_requests', editingRequest.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        setBanner(
          language === 'om'
            ? 'Unki ID barataa haaromfamee gara Admin & Reejistraaraatti ergameera.'
            : 'ID card application updated and submitted for Admin & Registrar approval.'
        );
        setEditingRequest(null);
      } else {
        const newId = generateDocId('idc');
        await setDoc(doc(db, 'id_card_requests', newId), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setBanner(
          shouldApprove
            ? language === 'om'
              ? `ID Barataa ${payload.fullName} mirkanaa’ee maxxansaaf qophaa’eera.`
              : `Student ID card for ${payload.fullName} issued and ready to print.`
            : language === 'om'
              ? `Gaaffiin ID ${payload.fullName} gara Adimiinii fi Reejistraaraatti ergameera.`
              : `ID card request for ${payload.fullName} sent to Admin & Registrar for approval.`
        );
      }
    } catch (err) {
      handleFirestoreError(
        err,
        editingRequest ? OperationType.UPDATE : OperationType.CREATE,
        editingRequest ? `id_card_requests/${editingRequest.id}` : 'id_card_requests'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickApprove = async (card: StudentIdCardRequest) => {
    if (!user || !isStaff) return;
    setBanner(null);
    try {
      await updateDoc(doc(db, 'id_card_requests', card.id), {
        status: 'approved',
        approvedBy: user.uid,
        approvedByName: (userProfile?.displayName || 'Registrar / Admin').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setBanner(
        language === 'om'
          ? `ID Barataa ${card.fullName} mirkanaa’eera — amma fuula duraa fi duubaan print godhamuu danda’a.`
          : `Approved Student ID for ${card.fullName}. Both Front & Back sides are now unlocked for printing.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `id_card_requests/${card.id}`);
    }
  };

  const handleDeleteRequest = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'id_card_requests', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `id_card_requests/${id}`);
    }
  };

  const filteredRequests = useMemo(() => {
    return idCardRequests.filter((r) => statusFilter === 'all' || r.status === statusFilter);
  }, [idCardRequests, statusFilter]);

  const pendingCount = useMemo(
    () => idCardRequests.filter((r) => r.status === 'pending').length,
    [idCardRequests]
  );

  const canPrintCard = (card: StudentIdCardRequest) => isStaff || card.status === 'approved';

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-[#0b3936] text-white rounded-2xl p-5 md:p-6 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <IdCard className="w-6 h-6 text-[#f59e0b] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold font-heading">
              {language === 'om'
                ? 'Unka Gaaffii fi Maxxansa ID Barataa (Fuula Duraa & Duubaa)'
                : 'Student Two-Sided ID Card Portal (Front & Back Print)'}
            </h2>
            <p className="text-xs text-emerald-100/90 mt-1 max-w-2xl">
              {language === 'om'
                ? 'Barataan galmeen isaa Adimiiniin mirkanaa’e unka ID guutuu (suuraa, gosa dhiigaa, teessoo fi bilbila maatii) guutee gara Admin & Reejistraaraatti erga; akkuma mirkanaa’een fuula duraa fi duubaan maxxansuu danda’a.'
                : 'Once registration is approved, students or parents complete the full two-sided ID application for Admin & Registrar approval, then print both Front & Back sides directly.'}
            </p>
          </div>
        </div>
        <div className="text-right text-xs tabular-nums shrink-0">
          <div className="text-amber-300 font-semibold">
            {pendingCount} {language === 'om' ? 'eeyyama eegaa' : 'pending approval'}
          </div>
          <div className="text-emerald-200/80">
            {idCardRequests.filter((r) => r.status === 'approved').length}{' '}
            {language === 'om' ? 'mirkanaa’e' : 'approved IDs'}
          </div>
        </div>
      </section>

      {banner && (
        <div className="p-3.5 rounded-xl bg-[#e8f5f1] border border-[#b9ddd2] text-xs text-[#0b5546] flex items-center justify-between no-print">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-semibold">
            ×
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between no-print">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold">
            ×
          </button>
        </div>
      )}

      {/* Application Form */}
      <section className="bg-white border border-[#e2e8e5] rounded-2xl p-5 md:p-6 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8e5] pb-3">
          <div>
            <h3 className="text-base font-bold text-[#0b3936] font-heading">
              {editingRequest
                ? language === 'om'
                  ? 'Unka Gaaffii ID Gulaali'
                  : 'Edit ID Card Application'
                : isStaff
                  ? language === 'om'
                    ? 'ID Barataa Qopheessi / Galmeessi'
                    : 'Create or Issue Student ID Card'
                  : language === 'om'
                    ? 'Unka Gaaffii ID Barataa Guutuu'
                    : 'Complete Student ID Card Application'}
            </h3>
            <p className="text-xs text-slate-500">
              {language === 'om'
                ? 'Odeeffannoo Fuula Duraa (Suuraa, ID, Kutaa, Gosa Dhiigaa) fi Fuula Duubaa (Maatii, Bilbila, Teessoo) guutaa.'
                : 'Fill both Front-side identity info and Back-side guardian emergency contact details.'}
            </p>
          </div>
          {editingRequest && (
            <button
              type="button"
              onClick={() => setEditingRequest(null)}
              className="text-xs font-semibold text-slate-600 hover:underline"
            >
              {language === 'om' ? 'Haaraa Jalqabi' : 'Cancel Edit'}
            </button>
          )}
        </div>

        {students.length === 0 && !isStaff ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                {language === 'om'
                  ? 'Galmeen barataa keessanii akkuma Adimiiniin mirkanaa’ee profile barataatti hidhameen gaaffiin ID kallattii banama. Hanga sanatti Unka ID waraqaa A4 irratti maxxansuuf qophaa’e fayyadamuu dandeessu.'
                  : 'Digital ID submission opens once Admin links your student profile. Meanwhile, you can fill & print the official 2-sided Student ID Form or message Administration.'}
              </div>
            </div>
            {onNavigate && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('school_forms')}
                  className="px-3 py-1.5 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] whitespace-nowrap cursor-pointer"
                >
                  {language === 'om' ? 'Unka ID Maxxansi (A4)' : 'Printable ID Form (A4)'}
                </button>
                {effectiveRole === 'parent' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('submit_report')}
                    className="px-3 py-1.5 bg-white border border-amber-300 text-amber-950 text-xs font-semibold rounded-lg hover:bg-amber-100 whitespace-nowrap cursor-pointer"
                  >
                    {language === 'om' ? 'Adimiiniif Ergi' : 'Message Admin'}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={(e) => handleSubmitRequest(e, false)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
              {/* Photo Upload Box */}
              <div className="md:col-span-1 flex flex-col items-center gap-2.5 p-4 rounded-xl bg-[#f6f8f7] border border-[#dce4e0]">
                <div className="w-24 h-28 rounded-xl border-2 border-dashed border-[#0d7c66]/50 bg-white overflow-hidden flex items-center justify-center">
                  {isSafeImageDataUrl(form.photoDataUrl) ? (
                    <img
                      src={form.photoDataUrl}
                      alt="ID preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-7 h-7 text-slate-300" />
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#dce4e0] rounded-lg text-xs font-semibold text-[#0b3936] cursor-pointer hover:bg-[#e8f5f1]">
                  <Camera className="w-3.5 h-3.5 text-[#0d7c66]" />
                  <span>
                    {photoBusy
                      ? language === 'om'
                        ? 'Fe’aa jira...'
                        : 'Processing...'
                      : language === 'om'
                        ? 'Suuraa Galchi'
                        : 'Upload ID Photo'}
                  </span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {form.photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, photoDataUrl: '' }))}
                    className="text-[11px] text-rose-600 hover:underline"
                  >
                    {language === 'om' ? 'Suuraa Haqi' : 'Remove Photo'}
                  </button>
                )}
              </div>

              {/* Fields */}
              <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Barataa Galmaa’e Filadhu' : 'Enrolled Student'}
                  </label>
                  {students.length > 0 ? (
                    <select
                      required
                      disabled={Boolean(editingRequest)}
                      value={form.studentId}
                      onChange={(e) => {
                        const st = students.find((s) => s.id === e.target.value);
                        if (st) applyStudentToForm(st);
                      }}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white disabled:bg-slate-50"
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.rollNo})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="px-3 py-2 text-xs text-slate-600 bg-[#f6f8f7] border border-[#dce4e0] rounded-lg">
                      {language === 'om'
                        ? 'Maqaa barataa kallattiin guutaa'
                        : 'Manual entry mode (fill fields)'}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Lakkoofsa ID / Roll No *' : 'Student ID / Roll No *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={form.rollNo}
                    onChange={(e) => setForm({ ...form, rollNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Maqaa Guutuu Barataa *' : 'Full Name on ID *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Kutaa (Grade) *' : 'Grade / Class *'}
                  </label>
                  <select
                    required
                    value={form.classId}
                    onChange={(e) => {
                      const cls = classes.find((c) => c.id === e.target.value);
                      setForm({
                        ...form,
                        classId: e.target.value,
                        className: cls?.name || e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Saala' : 'Gender'}
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) =>
                      setForm({ ...form, gender: e.target.value as 'Male' | 'Female' | 'Other' })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    <option value="Male">Male / Dhiira</option>
                    <option value="Female">Female / Dubara</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Guyyaa Dhalootaa (DOB)' : 'Date of Birth'}
                  </label>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Gosa Dhiigaa' : 'Blood Group'}
                  </label>
                  <select
                    value={form.bloodGroup}
                    onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Bara Barnootaa *' : 'Academic Year *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={form.academicYear}
                    onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Maqaa Maatii (Duubaaf)' : 'Parent / Guardian Name (Back)'}
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={form.parentName}
                    onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                    placeholder="e.g. Tolosa Bekele"
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Bilbila Hatattamaa (Duubaaf)' : 'Emergency Phone (Back)'}
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={form.parentPhone}
                    onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                    placeholder="+251 9..."
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Teessoo Manaa (Duubaaf)' : 'Home Address (Back)'}
                  </label>
                  <input
                    type="text"
                    maxLength={250}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Gefersa / Burayu, Sub-city, Kebele..."
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0b3936] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0d7c66] disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {saving
                  ? language === 'om'
                    ? 'Ergaa jira...'
                    : 'Submitting...'
                  : editingRequest
                    ? language === 'om'
                      ? 'Unka Haaromsii Ergi'
                      : 'Update & Resubmit Application'
                    : language === 'om'
                      ? 'Gara Admin & Reejistraaraatti Ergi'
                      : 'Submit ID Request to Admin & Registrar'}
              </button>

              {isStaff && !editingRequest && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => void handleSubmitRequest(e, true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-50"
                >
                  <BadgeCheck className="w-4 h-4" />
                  {language === 'om'
                    ? 'Kallattiin Mirkaneessi & Qopheessi'
                    : 'Issue Approved ID Immediately'}
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      {/* Requests Table & Approval Queue */}
      <section className="bg-white border border-[#e2e8e5] rounded-2xl overflow-hidden no-print">
        <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#f6f8f7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0b3936] font-heading">
              {isStaff
                ? language === 'om'
                  ? `Gaaffilee ID Barattootaa & Eeyyama Reejistraara (${filteredRequests.length})`
                  : `Student ID Card Queue & Issued Cards (${filteredRequests.length})`
                : language === 'om'
                  ? `Gaaffilee ID Koo (${filteredRequests.length})`
                  : `My ID Card Applications (${filteredRequests.length})`}
            </h3>
            <p className="text-xs text-slate-500">
              {language === 'om'
                ? 'Akkuma Admin & Reejistraaraan mirkanaa’een kaardii fuula duraa fi duubaa asirraa ilaaluu fi print gochuu dandeessu.'
                : 'Once approved by Admin & Registrar, click Preview & Print (2-Sided) to print your official card.'}
            </p>
          </div>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'pending' | 'approved' | 'rejected')
            }
            className="px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg bg-white"
          >
            <option value="all">{language === 'om' ? 'Hunda' : 'All Statuses'}</option>
            <option value="pending">{language === 'om' ? 'Eeyyama Eegaa' : 'Pending Approval'}</option>
            <option value="approved">{language === 'om' ? 'Mirkanaa’e' : 'Approved / Ready'}</option>
            <option value="rejected">{language === 'om' ? 'Deebi’e / Sirraa’uu Qaba' : 'Returned / Rejected'}</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e2e8e5] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">{language === 'om' ? 'Barataa' : 'Student'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Kutaa & ID' : 'Grade & ID'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Maatii & Bilbila' : 'Guardian Contact'}</th>
                <th className="py-3 px-4">{language === 'om' ? 'Haala' : 'Status'}</th>
                <th className="py-3 px-4 text-right">{language === 'om' ? 'Tarkaanfii' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    {language === 'om'
                      ? 'Hanga ammaatti gaaffiin ID barataa galmaa’e hin jiru.'
                      : 'No student ID card requests submitted yet.'}
                  </td>
                </tr>
              ) : (
                filteredRequests.map((card) => (
                  <tr key={card.id} className="hover:bg-[#f6f8f7]/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-11 rounded-lg border border-[#dce4e0] bg-[#f4f9f6] overflow-hidden flex items-center justify-center shrink-0">
                          {isSafeImageDataUrl(card.photoDataUrl) ? (
                            <img
                              src={card.photoDataUrl}
                              alt={card.fullName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <IdCard className="w-4 h-4 text-[#0d7c66]" />
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-[#0f2422]">{card.fullName}</div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {card.academicYear} · {card.bloodGroup || '—'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-[#0b3936]">{card.className || card.classId}</div>
                      <div className="font-mono text-slate-500 tabular-nums">{card.rollNo}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div className="font-medium text-slate-800">{card.parentName || '—'}</div>
                      <div className="tabular-nums">{card.parentPhone || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`font-semibold capitalize ${
                          card.status === 'approved'
                            ? 'text-emerald-700'
                            : card.status === 'rejected'
                              ? 'text-rose-600'
                              : 'text-amber-700'
                        }`}
                      >
                        {card.status === 'approved'
                          ? language === 'om'
                            ? 'Mirkanaa’e (Print Qophii)'
                            : 'Approved — Ready to Print'
                          : card.status === 'rejected'
                            ? language === 'om'
                              ? 'Deebi’e'
                              : 'Returned'
                            : language === 'om'
                              ? 'Eeyyama Admin & Reejistraara Eegaa'
                              : 'Pending Admin & Registrar'}
                      </span>
                      {card.approvedByName && card.status === 'approved' && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          By {card.approvedByName}
                        </div>
                      )}
                      {card.reviewNotes && (
                        <div className="text-[11px] text-amber-800 mt-0.5 font-medium">
                          {card.reviewNotes}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {isStaff && card.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleQuickApprove(card)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {language === 'om' ? 'Approve Godhi' : 'Approve ID'}
                          </button>
                        )}
                        {isStaff && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewingCard(card);
                              setReviewNotes(card.reviewNotes || '');
                              setReviewRollNo(card.rollNo);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#dce4e0] text-slate-700 text-xs font-medium rounded-lg hover:bg-[#f6f8f7] whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            {language === 'om' ? 'Madaali' : 'Review'}
                          </button>
                        )}
                        {!isStaff && card.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRequest(card);
                              setForm({
                                studentId: card.studentId,
                                rollNo: card.rollNo,
                                fullName: card.fullName,
                                classId: card.classId,
                                className: card.className || '',
                                dob: card.dob || '',
                                bloodGroup: card.bloodGroup || 'O+',
                                gender: card.gender || 'Male',
                                parentName: card.parentName || '',
                                parentPhone: card.parentPhone || '',
                                address: card.address || '',
                                academicYear: card.academicYear,
                                photoDataUrl: card.photoDataUrl || '',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#dce4e0] text-slate-700 text-xs font-medium rounded-lg hover:bg-[#f6f8f7]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {language === 'om' ? 'Gulaali' : 'Edit'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewCard(card)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap ${
                            canPrintCard(card)
                              ? 'bg-[#0b3936] text-white hover:bg-[#0d7c66]'
                              : 'border border-[#dce4e0] text-slate-700 hover:bg-[#f6f8f7]'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {canPrintCard(card)
                            ? language === 'om'
                              ? 'Ilaali & Print (2-Fuula)'
                              : 'Preview & Print'
                            : language === 'om'
                              ? 'Wixinee Ilaali'
                              : 'Preview Draft'}
                        </button>
                        {(effectiveRole === 'admin' || card.status === 'pending') && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRequest(card.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Sided Printable Card Preview Panel / Modal */}
      {previewCard && (
        <section className="bg-white border-2 border-[#0b3936] rounded-2xl p-5 md:p-6 space-y-5 print-reset">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8e5] pb-3 no-print">
            <div>
              <h3 className="text-base font-bold text-[#0b3936] font-heading">
                {language === 'om'
                  ? `Kaardii ID Barataa (Fuula Duraa & Duubaa) — ${previewCard.fullName}`
                  : `Two-Sided Student ID Card — ${previewCard.fullName}`}
              </h3>
              <p className="text-xs text-slate-500">
                {canPrintCard(previewCard)
                  ? language === 'om'
                    ? 'Kaardiin kun mirkanaa’eera. Fuula duraa fi duubaa wal-cinaatti maxxansi.'
                    : 'Approved by Admin & Registrar. Ready for double-sided or side-by-side laminated print.'
                  : language === 'om'
                    ? 'Eeyyama Admin & Reejistraara booda maxxansi (Print) banama.'
                    : 'Printing unlocks automatically once Admin & Registrar approves this ID request.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canPrintCard(previewCard) && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351]"
                >
                  <Printer className="w-4 h-4" />
                  {language === 'om' ? 'ID Fuula 2n Print Godhi' : 'Print Front & Back ID'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg border border-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <StudentTwoSidedIdCard
            card={previewCard}
            schoolName={settings?.schoolName || 'Gefersa Academy Primary School'}
            schoolAddress={settings?.address || 'Gefersa / Burayu, Oromia'}
            schoolPhone={settings?.phone || '+251 11 000 0000'}
            language={language}
          />
        </section>
      )}

      {/* Admin & Registrar Review Modal */}
      {reviewingCard && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-md w-full p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0b3936] font-heading">
                {language === 'om' ? 'Madaallii Admin & Reejistraara' : 'Admin & Registrar ID Review'}
              </h3>
              <button type="button" onClick={() => setReviewingCard(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#f6f8f7] border border-[#dce4e0] text-xs space-y-1">
              <div className="font-bold text-[#0b3936]">{reviewingCard.fullName}</div>
              <div className="text-slate-600">
                {reviewingCard.className || reviewingCard.classId} · {reviewingCard.academicYear}
              </div>
              <div className="text-slate-500">
                Guardian: {reviewingCard.parentName || '—'} ({reviewingCard.parentPhone || '—'})
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'om' ? 'Lakkoofsa ID Sirreessi / Mirkaneessi' : 'Official Student ID / Roll No'}
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={reviewRollNo}
                  onChange={(e) => setReviewRollNo(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {language === 'om' ? 'Yaada Reejistraara / Admin' : 'Registrar / Admin Review Notes'}
                </label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder={
                    language === 'om'
                      ? 'Fkn: Suuraan hin mul’atu, ykn Eeyyamameera...'
                      : 'Optional approval note or reason for returning...'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  if (!user || !reviewingCard) return;
                  try {
                    await updateDoc(doc(db, 'id_card_requests', reviewingCard.id), {
                      rollNo: reviewRollNo.trim().slice(0, 40) || reviewingCard.rollNo,
                      status: 'rejected',
                      reviewNotes: reviewNotes.trim().slice(0, 300) || 'Please update photo or details.',
                      approvedBy: user.uid,
                      approvedByName: (userProfile?.displayName || 'Registrar / Admin').slice(0, 120),
                      updatedAt: serverTimestamp(),
                    });
                    setBanner(
                      language === 'om'
                        ? `Gaaffiin ID ${reviewingCard.fullName} sirreeffamaaf deebi’eera.`
                        : `Returned ID request for ${reviewingCard.fullName} with notes.`
                    );
                    setReviewingCard(null);
                  } catch (err) {
                    handleFirestoreError(err, OperationType.UPDATE, `id_card_requests/${reviewingCard.id}`);
                  }
                }}
                className="inline-flex items-center gap-1 px-3.5 py-2 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700"
              >
                <XCircle className="w-3.5 h-3.5" />
                {language === 'om' ? 'Deebisi (Reject)' : 'Return for Edit'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!user || !reviewingCard) return;
                  try {
                    await updateDoc(doc(db, 'id_card_requests', reviewingCard.id), {
                      rollNo: reviewRollNo.trim().slice(0, 40) || reviewingCard.rollNo,
                      status: 'approved',
                      reviewNotes: reviewNotes.trim().slice(0, 300),
                      approvedBy: user.uid,
                      approvedByName: (userProfile?.displayName || 'Registrar / Admin').slice(0, 120),
                      updatedAt: serverTimestamp(),
                    });
                    setBanner(
                      language === 'om'
                        ? `ID Barataa ${reviewingCard.fullName} mirkanaa’eera!`
                        : `Approved Student ID for ${reviewingCard.fullName}.`
                    );
                    setReviewingCard(null);
                  } catch (err) {
                    handleFirestoreError(err, OperationType.UPDATE, `id_card_requests/${reviewingCard.id}`);
                  }
                }}
                className="inline-flex items-center gap-1 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351]"
              >
                <CreditCard className="w-3.5 h-3.5" />
                {language === 'om' ? 'Approve & ID Kenni' : 'Approve & Issue ID'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
