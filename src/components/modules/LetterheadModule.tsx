import React, { useEffect, useState } from 'react';
import {
  FileCheck2,
  FilePlus2,
  Mail,
  MapPin,
  Phone,
  Printer,
  Save,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { LOGO_ASSET_PATH, type OfficialLetter } from '../../types/school';

interface LetterFormState {
  refNo: string;
  letterDate: string;
  recipient: string;
  subject: string;
  body: string;
  headerTitleOm: string;
  headerTitleEn: string;
  tagline: string;
  addressLine: string;
  contactLine: string;
  signatoryName: string;
  signatoryTitle: string;
  accentStyle: 'emerald' | 'classic' | 'gold';
  showLogo: boolean;
  showStampBox: boolean;
}

const TEMPLATES: Record<
  'blank' | 'enrollment' | 'parent_notice' | 'recommendation',
  {
    labelEn: string;
    labelOm: string;
    subjectEn: string;
    subjectOm: string;
    recipientEn: string;
    recipientOm: string;
    bodyEn: string;
    bodyOm: string;
  }
> = {
  blank: {
    labelEn: 'Blank Official Letter',
    labelOm: 'Xalayaa Qullaa',
    subjectEn: 'Official Communication from School Administration',
    subjectOm: 'Ergaa Waajjira Bulchiinsa Mana Barumsaa',
    recipientEn: 'To Whom It May Concern',
    recipientOm: 'Qaama Dhimmi Ilaallatu Hundaaf',
    bodyEn:
      'Dear Sir / Madam,\n\nWe write on behalf of Gefersa Academy Primary School regarding the subject stated above.\n\n[Write your official message here.]\n\nThank you for your continued cooperation.',
    bodyOm:
      'Kabajamoo / Kabajamtuu,\n\nMaqaa Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamiitiin dhimma armaan olitti ibsame irratti xalayaa kana isiniif barreessina.\n\n[Ergaa keessan asitti barreessaa.]\n\nDeeggarsa keessaniif galatoomaa.',
  },
  enrollment: {
    labelEn: 'Student Enrollment Confirmation',
    labelOm: 'Mirkaneessa Galmee Barataa',
    subjectEn: 'Confirmation of Student Enrollment (KG-1 – Grade 8)',
    subjectOm: 'Mirkaneessa Barataa Galmaa’e',
    recipientEn: 'To Whom It May Concern / Transferring School',
    recipientOm: 'Mana Barumsaa Yookiin Qaama Dhimmi Ilaallatuuf',
    bodyEn:
      'This is to officially certify that the student named [Student Full Name] (Admission No: [GFA-XXXX]) is a registered student of Gefersa Academy Primary School in [Grade / Class] for the 2025–2026 academic session.\n\nDuring the period of study at our campus, the student has maintained good academic standing and exemplary conduct.\n\nThis letter is issued upon request for official academic records.',
    bodyOm:
      'Barataan/ttuun maqaan isaa/ishee [Maqaa Guutuu Barataa] (Lakk. Galmee: [GFA-XXXX]) ta’e/te bara barnootaa 2025–2026 keessatti Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii kutaa [Kutaa] keessatti seeraan galmaa’ee barachaa kan jiru/jirtu ta’uu ni mirkaneessina.\n\nYeroo barnootaa mana barumsaa keenya keessatti qabxii gaarii fi amala fakkeenya qabu agarsiiseera/teetti.\n\nXalayaan kun gaaffii maatiitiin tajaajila seeraatiif kan kenname dha.',
  },
  parent_notice: {
    labelEn: 'Parent Meeting & Fee Notice',
    labelOm: 'Waamicha Maatii fi Beeksisa Kaffaltii',
    subjectEn: 'Invitation to Parents & Guardians General Meeting',
    subjectOm: 'Waamicha Walgahii Maatii Barattootaa',
    recipientEn: 'All Parents & Guardians (KG-1 – Grade 8)',
    recipientOm: 'Maatii fi Guddistoota Barattootaa Hundaaf',
    bodyEn:
      'Dear Parents and Guardians,\n\nGefersa Academy Primary School warmly invites you to a campus parent-teacher consultation meeting scheduled for [Date & Time] in the main assembly hall.\n\nAgenda items include mid-semester student progress reports, reading material usage, and timely settlement of semester tuition via Telebirr or CBE Birr.\n\nYour punctual attendance is highly appreciated.',
    bodyOm:
      'Kabajamoo Maatii fi Guddistoota Barattootaa,\n\nMani Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii walgahii marii maatii fi barsiisotaa guyyaa [Guyyaa fi Sa’aatii] galma mana barumsaatti qophaa’e irratti akka argamtan kabajaan isin waama.\n\nAjandaan walgahichaa haala barnootaa barattootaa, fayyadama maatiriyaalii dubbisaa fi kaffaltii seemisteeraa Telebirr ykn CBE Birr dhaan xumuruu ilaallata.\n\nSa’aatii kabajuun akka argamtan isin gaafanna.',
  },
  recommendation: {
    labelEn: 'Staff / Teacher Recommendation',
    labelOm: 'Xalayaa Ragaa Hojjetaa / Barsiisaa',
    subjectEn: 'Official Letter of Recommendation & Service Verification',
    subjectOm: 'Xalayaa Ragaa Hojii fi Beekamtii',
    recipientEn: 'To Human Resources / Recruiting Institution',
    recipientOm: 'Waajjira Qacarii / Dhaabbata Dhimmi Ilaallatuuf',
    bodyEn:
      'This letter serves to verify that [Full Name] served at Gefersa Academy Primary School in the capacity of [Position / Subject Teacher] from [Start Date] to [End Date].\n\nThroughout their tenure, they demonstrated strong pedagogical dedication, punctuality, and care for primary learners across KG-1 through Grade 8.\n\nWe confidently recommend them for any relevant professional opportunity.',
    bodyOm:
      'Obbo / Aadde [Maqaa Guutuu] Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii keessatti gahee [Gahee Hojii] irratti bara [Jalqaba] hanga [Xumura] tti tajaajilaa turuu isaanii ni mirkaneessina.\n\nYeroo hojii isaanii keessatti ogummaa barsiisuu olaanaa, kabaja yeroo fi kunuunsa barattootaa agarsiisaniiru.\n\nCarraa hojii gara fuulduraatiif gammachuudhaan ni ragaa baanaaf.',
  },
};

export function LetterheadModule() {
  const { user, userProfile, settings, language } = useAuth();
  const [savedLetters, setSavedLetters] = useState<OfficialLetter[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<'fit' | '75' | '100'>('fit');
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const buildDefaultForm = (): LetterFormState => ({
    refNo: `GFA/ADM/${new Date().getFullYear()}/001`,
    letterDate: new Date().toISOString().slice(0, 10),
    recipient:
      language === 'om' ? TEMPLATES.blank.recipientOm : TEMPLATES.blank.recipientEn,
    subject:
      language === 'om' ? TEMPLATES.blank.subjectOm : TEMPLATES.blank.subjectEn,
    body: language === 'om' ? TEMPLATES.blank.bodyOm : TEMPLATES.blank.bodyEn,
    headerTitleOm: 'Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii',
    headerTitleEn: settings?.schoolName || 'Gefersa Academy Primary School',
    tagline:
      settings?.motto ||
      'Beekumsaa fi Amala Gaarii — KG-1 to Grade 8 Excellence',
    addressLine: settings?.address || 'Gefersa Campus, Burayu / Oromia, Ethiopia',
    contactLine: `Tel: ${settings?.phone || '+251 11 264 4800'}  |  Email: ${
      settings?.email || 'info@gefersaacademy.edu.et'
    }`,
    signatoryName: userProfile?.displayName || 'School Administrator',
    signatoryTitle:
      language === 'om'
        ? 'Itti Gaafatamaa Mana Barumsaa (Principal)'
        : 'School Director / Principal',
    accentStyle: 'emerald',
    showLogo: true,
    showStampBox: true,
  });

  const [form, setForm] = useState<LetterFormState>(buildDefaultForm);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      query(collection(db, 'admin_letters'), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OfficialLetter, 'id'>),
        }));
        list.sort(
          (a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0)
        );
        setSavedLetters(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admin_letters')
    );
    return () => unsub();
  }, [user]);

  const applyTemplate = (key: keyof typeof TEMPLATES) => {
    const tpl = TEMPLATES[key];
    setForm((prev) => ({
      ...prev,
      recipient: language === 'om' ? tpl.recipientOm : tpl.recipientEn,
      subject: language === 'om' ? tpl.subjectOm : tpl.subjectEn,
      body: language === 'om' ? tpl.bodyOm : tpl.bodyEn,
    }));
  };

  const handleLoadLetter = (letter: OfficialLetter) => {
    setEditingId(letter.id);
    setBanner(null);
    setForm({
      refNo: letter.refNo,
      letterDate: letter.letterDate,
      recipient: letter.recipient || '',
      subject: letter.subject,
      body: letter.body,
      headerTitleOm:
        letter.headerTitleOm || 'Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii',
      headerTitleEn:
        letter.headerTitleEn || settings?.schoolName || 'Gefersa Academy Primary School',
      tagline:
        letter.tagline ||
        settings?.motto ||
        'Beekumsaa fi Amala Gaarii — KG-1 to Grade 8 Excellence',
      addressLine: letter.addressLine || settings?.address || 'Burayu / Oromia',
      contactLine: letter.contactLine || '',
      signatoryName: letter.signatoryName || userProfile?.displayName || 'Administrator',
      signatoryTitle: letter.signatoryTitle || 'School Director / Principal',
      accentStyle: letter.accentStyle || 'emerald',
      showLogo: letter.showLogo ?? true,
      showStampBox: letter.showStampBox ?? true,
    });
  };

  const handleNewDraft = () => {
    setEditingId(null);
    setBanner(null);
    setForm(buildDefaultForm());
  };

  const handleSaveLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !form.refNo.trim() || !form.subject.trim() || !form.body.trim()) return;
    setSaving(true);
    setBanner(null);

    const payload = {
      refNo: form.refNo.trim().slice(0, 60),
      letterDate: form.letterDate.trim().slice(0, 30),
      recipient: form.recipient.trim().slice(0, 240),
      subject: form.subject.trim().slice(0, 200),
      body: form.body.trim().slice(0, 12000),
      headerTitleOm: form.headerTitleOm.trim().slice(0, 160),
      headerTitleEn: form.headerTitleEn.trim().slice(0, 160),
      tagline: form.tagline.trim().slice(0, 200),
      addressLine: form.addressLine.trim().slice(0, 220),
      contactLine: form.contactLine.trim().slice(0, 220),
      signatoryName: form.signatoryName.trim().slice(0, 120),
      signatoryTitle: form.signatoryTitle.trim().slice(0, 120),
      accentStyle: form.accentStyle,
      showLogo: form.showLogo,
      showStampBox: form.showStampBox,
    };

    try {
      if (editingId) {
        await updateDoc(doc(db, 'admin_letters', editingId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        setBanner(
          language === 'om'
            ? 'Xalayaan A4 haaromfamee olkaa’ameera.'
            : 'Official A4 letter updated in Cloud Firestore.'
        );
      } else {
        const newId = generateDocId('ltr');
        await setDoc(doc(db, 'admin_letters', newId), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setEditingId(newId);
        setBanner(
          language === 'om'
            ? 'Xalayaan A4 haaraan gara kuusaa Adimiiniitti olkaa’ameera.'
            : 'Official A4 letter saved to Admin archive.'
        );
      }
    } catch (err) {
      handleFirestoreError(
        err,
        editingId ? OperationType.UPDATE : OperationType.CREATE,
        editingId ? `admin_letters/${editingId}` : 'admin_letters'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLetter = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'admin_letters', id));
      if (editingId === id) {
        setEditingId(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admin_letters/${id}`);
    }
  };

  const accentBorderClass =
    form.accentStyle === 'gold'
      ? 'border-[#d97706]'
      : form.accentStyle === 'classic'
        ? 'border-slate-800'
        : 'border-[#0b3936]';

  const accentTextClass =
    form.accentStyle === 'gold'
      ? 'text-[#b45309]'
      : form.accentStyle === 'classic'
        ? 'text-slate-900'
        : 'text-[#0b3936]';

  const accentBandBg =
    form.accentStyle === 'gold'
      ? 'bg-[#d97706]'
      : form.accentStyle === 'classic'
        ? 'bg-slate-800'
        : 'bg-[#0b3936]';

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <section className="bg-white border border-[#dce4e0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0b3936] text-amber-300 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0b3936] font-heading">
              {language === 'om'
                ? 'Xalayaa Waajjiraa (Letter Heading — Size A4)'
                : 'Official School Letterhead (A4 · 210mm × 297mm)'}
            </h2>
            <p className="text-xs text-slate-500">
              {language === 'om'
                ? 'Xalayaa seeraa mata-duree mana barumsaa waliin qopheessii, olkaa’ii, waraqaa A4 irratti maxxansi.'
                : 'Draft, save, and print official Gefersa Academy letters formatted accurately for A4 paper.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNewDraft}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#dce4e0] text-[#0b3936] text-xs font-semibold rounded-lg hover:bg-[#f4f9f6] cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            {language === 'om' ? 'Haaraa Jalqabi' : 'New Draft'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0b3936] text-white text-xs font-semibold rounded-lg hover:bg-[#0d7c66] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {language === 'om' ? 'Waraqaa A4 Maxxansi / PDF' : 'Print A4 / Save PDF'}
          </button>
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

      {/* Split Editor + Live A4 Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Controls & Saved Archive */}
        <div className="xl:col-span-5 space-y-4 no-print">
          {/* Quick Templates */}
          <div className="bg-white border border-[#dce4e0] rounded-xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-[#0b3936]">
              {language === 'om' ? 'Moodeela Xalayaa Saffisaa' : 'Quick Letter Templates'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(TEMPLATES) as Array<keyof typeof TEMPLATES>).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyTemplate(key)}
                  className="px-2.5 py-2 text-left text-xs font-medium text-[#0b3936] bg-[#f4f9f6] border border-[#d8e6df] rounded-lg hover:bg-[#e8f5f1] transition-colors cursor-pointer truncate"
                >
                  {language === 'om' ? TEMPLATES[key].labelOm : TEMPLATES[key].labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* Letterhead & Content Form */}
          <form
            onSubmit={handleSaveLetter}
            className="bg-white border border-[#dce4e0] rounded-xl p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-xs font-bold text-[#0b3936]">
                {language === 'om'
                  ? 'Mata-duree fi Qabiyyee Xalayaa'
                  : 'Letterhead & Content'}
              </span>
              <div className="flex items-center gap-1">
                {(['emerald', 'gold', 'classic'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, accentStyle: style }))}
                    className={`px-2 py-1 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                      form.accentStyle === style
                        ? 'bg-[#0b3936] text-white'
                        : 'bg-[#f4f9f6] text-slate-600 hover:bg-[#e2f0e9]'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Maqaa (Afaan Oromoo)' : 'Header Line (Afaan Oromoo)'}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.headerTitleOm}
                  onChange={(e) => setForm({ ...form, headerTitleOm: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Maqaa (English)' : 'Header Line (English)'}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.headerTitleEn}
                  onChange={(e) => setForm({ ...form, headerTitleEn: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {language === 'om' ? 'Motto / Ibsa' : 'Tagline / Motto'}
              </label>
              <input
                type="text"
                maxLength={200}
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Teessoo' : 'Campus Address'}
                </label>
                <input
                  type="text"
                  maxLength={220}
                  value={form.addressLine}
                  onChange={(e) => setForm({ ...form, addressLine: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Bilbila fi Imeelii' : 'Phone & Email Line'}
                </label>
                <input
                  type="text"
                  maxLength={220}
                  value={form.contactLine}
                  onChange={(e) => setForm({ ...form, contactLine: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Lakk. Xalayaa (Ref No) *' : 'Ref No *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={form.refNo}
                  onChange={(e) => setForm({ ...form, refNo: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-[#dce4e0] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Guyyaa (Date) *' : 'Date *'}
                </label>
                <input
                  type="date"
                  required
                  value={form.letterDate}
                  onChange={(e) => setForm({ ...form, letterDate: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {language === 'om' ? 'Gara (To / Recipient)' : 'To / Recipient'}
              </label>
              <input
                type="text"
                maxLength={240}
                value={form.recipient}
                onChange={(e) => setForm({ ...form, recipient: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {language === 'om' ? 'Dhimma (Subject) *' : 'Subject *'}
              </label>
              <input
                type="text"
                required
                maxLength={200}
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {language === 'om' ? 'Qabiyyee Xalayaa *' : 'Letter Body *'}
              </label>
              <textarea
                rows={7}
                required
                maxLength={12000}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                className="w-full px-3 py-2 text-xs leading-relaxed border border-[#dce4e0] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Maqaa Mallatteessaa' : 'Signatory Name'}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.signatoryName}
                  onChange={(e) => setForm({ ...form, signatoryName: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {language === 'om' ? 'Gahee Hojii' : 'Signatory Title'}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.signatoryTitle}
                  onChange={(e) => setForm({ ...form, signatoryTitle: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-[#dce4e0] rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showLogo}
                  onChange={(e) => setForm({ ...form, showLogo: e.target.checked })}
                  className="rounded border-[#dce4e0] text-[#0d7c66]"
                />
                <span>{language === 'om' ? 'Asxaa (Logo) agarsiisi' : 'Show School Logo'}</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showStampBox}
                  onChange={(e) => setForm({ ...form, showStampBox: e.target.checked })}
                  className="rounded border-[#dce4e0] text-[#0d7c66]"
                />
                <span>{language === 'om' ? 'Bakka Chaappaa' : 'Official Stamp Box'}</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d7c66] text-white text-xs font-semibold rounded-lg hover:bg-[#0a6351] disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving
                  ? 'Saving...'
                  : editingId
                    ? language === 'om'
                      ? 'Xalayaa Haaromsi'
                      : 'Update Saved Letter'
                    : language === 'om'
                      ? 'Kuusaa Adimiiniitti Olkaa’i'
                      : 'Save to Admin Archive'}
              </button>
            </div>
          </form>

          {/* Saved Admin Letters Archive */}
          <div className="bg-white border border-[#dce4e0] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0b3936]">
                {language === 'om'
                  ? `Xalayaawwan Olkaa’aman (${savedLetters.length})`
                  : `Saved A4 Letters (${savedLetters.length})`}
              </span>
            </div>

            {savedLetters.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                {language === 'om'
                  ? 'Xalayaan olkaa’ame hin jiru. Xalayaa barreessee "Olkaa’i" cuqaasi.'
                  : 'No saved letters yet. Save any drafted letter to keep it in the Admin archive.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {savedLetters.map((ltr) => (
                  <div
                    key={ltr.id}
                    className={`py-2 flex items-center justify-between gap-2 ${
                      editingId === ltr.id ? 'bg-[#f4f9f6] px-2 rounded-md' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadLetter(ltr)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[#0b3936] truncate">
                        {ltr.subject}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums truncate">
                        {ltr.refNo} · {ltr.letterDate}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLetter(ltr.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer shrink-0"
                      title="Delete letter"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Live A4 Sheet Preview (210mm x 297mm) */}
        <div className="xl:col-span-7 space-y-3">
          <div className="bg-white border border-[#dce4e0] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0b3936] tabular-nums">
              <ZoomIn className="w-4 h-4 text-[#0d7c66]" />
              <span>A4 Paper Preview (210mm × 297mm)</span>
            </div>
            <div className="flex items-center gap-1 bg-[#f4f9f6] p-1 rounded-lg border border-[#d8e6df]">
              {(['fit', '75', '100'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoom(z)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    zoom === z ? 'bg-[#0b3936] text-white' : 'text-slate-600 hover:text-[#0b3936]'
                  }`}
                >
                  {z === 'fit' ? 'Fit' : `${z}%`}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#e8eeeb] border border-[#d2ddd8] rounded-xl p-3 sm:p-6 overflow-x-auto flex justify-center print-reset">
            <div
              className="origin-top transition-transform print-reset"
              style={
                zoom === '75'
                  ? { transform: 'scale(0.75)', marginBottom: '-24%' }
                  : zoom === 'fit'
                    ? { maxWidth: '100%' }
                    : undefined
              }
            >
              {/* Exact A4 Sheet */}
              <article
                className="a4-sheet bg-white text-slate-900 shadow-md border border-slate-200 flex flex-col justify-between"
                style={{
                  width: '210mm',
                  minHeight: '297mm',
                  padding: '18mm 20mm',
                }}
              >
                <div>
                  {/* Top Accent Strip */}
                  <div className={`h-1.5 w-full ${accentBandBg} mb-4 rounded-xs`} />

                  {/* Official Letter Heading Header */}
                  <header className={`pb-4 border-b-2 ${accentBorderClass} flex items-center justify-between gap-5`}>
                    {form.showLogo && (
                      <div className="w-36 h-[70px] px-1.5 py-1 rounded-xl border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                        <img
                          src={LOGO_ASSET_PATH}
                          alt="Gefersa Academy Crest"
                          className="w-full h-full object-contain object-center"
                        />
                      </div>
                    )}

                    <div className="flex-1 text-center space-y-1">
                      {form.headerTitleOm && (
                        <div className={`text-sm font-bold tracking-tight ${accentTextClass}`}>
                          {form.headerTitleOm}
                        </div>
                      )}
                      <h1 className={`text-xl font-extrabold font-heading uppercase tracking-tight ${accentTextClass}`}>
                        {form.headerTitleEn}
                      </h1>
                      {form.tagline && (
                        <div className="text-xs italic text-slate-600">{form.tagline}</div>
                      )}
                      <div className="pt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                        {form.addressLine && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#0d7c66]" />
                            {form.addressLine}
                          </span>
                        )}
                        {form.contactLine && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="w-3 h-3 text-[#0d7c66]" />
                            <Mail className="w-3 h-3 text-[#0d7c66] hidden" />
                            {form.contactLine}
                          </span>
                        )}
                      </div>
                    </div>

                    {form.showLogo && (
                      <div className="w-20 shrink-0 text-right hidden sm:block">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          KG-1 – Grade 8
                        </div>
                        <div className="text-[11px] font-bold text-[#0b3936] mt-0.5">
                          Official Office
                        </div>
                      </div>
                    )}
                  </header>

                  {/* Thin secondary gold accent hairline */}
                  <div className="h-[1px] w-full bg-[#d97706]/60 mt-0.5 mb-6" />

                  {/* Reference Number & Date Row */}
                  <div className="flex flex-wrap items-center justify-between gap-4 text-xs mb-7 tabular-nums">
                    <div>
                      <span className="font-semibold text-slate-500">
                        Lakk. / Ref. No:{' '}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {form.refNo || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500">
                        Guyyaa / Date:{' '}
                      </span>
                      <span className="font-bold text-slate-900">
                        {form.letterDate || '—'}
                      </span>
                    </div>
                  </div>

                  {/* Recipient */}
                  {form.recipient && (
                    <div className="mb-5 text-sm">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                        Gara / To:
                      </div>
                      <div className="font-bold text-slate-900 whitespace-pre-wrap">
                        {form.recipient}
                      </div>
                    </div>
                  )}

                  {/* Subject */}
                  <div className="mb-6">
                    <div className="text-sm font-bold text-slate-900 underline underline-offset-4 decoration-slate-400">
                      Dhimma / Subject: {form.subject}
                    </div>
                  </div>

                  {/* Body */}
                  <div className="text-[13.5px] leading-[1.75] text-slate-800 whitespace-pre-wrap min-h-[115mm]">
                    {form.body}
                  </div>
                </div>

                {/* Signatory, Stamp & Footer */}
                <footer className="pt-8 mt-8 space-y-8">
                  <div className="flex items-end justify-between gap-8">
                    <div>
                      <div className="text-xs text-slate-500 mb-10">
                        Nagaa Wajjin / Sincerely,
                      </div>
                      <div className="w-56 border-t border-slate-400 pt-1.5">
                        <div className="text-sm font-bold text-slate-900">
                          {form.signatoryName || 'School Administrator'}
                        </div>
                        <div className="text-xs text-slate-600">
                          {form.signatoryTitle}
                        </div>
                      </div>
                    </div>

                    {form.showStampBox && (
                      <div className="w-36 h-24 border border-dashed border-slate-400 rounded-lg flex flex-col items-center justify-center text-center p-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Official Stamp
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Chaappaa Mana Barumsaa
                        </div>
                      </div>
                    )}
                  </div>

                  <div className={`pt-2.5 border-t ${accentBorderClass} flex items-center justify-between text-[10px] text-slate-500 tabular-nums`}>
                    <span>
                      {form.headerTitleEn} · KG-1 – Grade 8
                    </span>
                    <span>
                      {form.addressLine}
                    </span>
                  </div>
                </footer>
              </article>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
