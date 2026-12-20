import React, { useMemo, useState } from 'react';
import { BookOpen, FileCheck2, Plus, Printer, ShieldCheck, Trash2, X } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';
import { VALIDATION_LIMITS } from '../../types/school';
import { CORE_SCHOOL_POLICIES } from '../PolicyModal';
import { UserManualPanel } from './UserManualPanel';

export function PolicyModule() {
  const { user, userProfile, effectiveRole, language } = useAuth();
  const { documents } = useSchoolData();

  const isOm = language === 'om';
  const isAdminView = effectiveRole === 'admin';
  const canPublish = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const [pageMode, setPageMode] = useState<'policy' | 'manual'>('policy');
  const [filterTopic, setFilterTopic] = useState<
    'all' | 'privacy' | 'academic' | 'finance' | 'conduct'
  >('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    contentBody: '',
  });

  const publishedPolicies = useMemo(
    () => documents.filter((d) => d.category === 'Policy'),
    [documents]
  );

  const visibleCoreSections = useMemo(() => {
    if (filterTopic === 'all') return CORE_SCHOOL_POLICIES;
    return CORE_SCHOOL_POLICIES.filter((s) => s.id === filterTopic);
  }, [filterTopic]);

  const handlePublishPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canPublish || !form.title.trim()) return;
    setSaving(true);
    setBanner(null);
    try {
      await setDoc(doc(db, 'documents', generateDocId('pol')), {
        title: form.title.trim().slice(0, VALIDATION_LIMITS.docTitleMax),
        category: 'Policy',
        description: form.description.trim().slice(0, VALIDATION_LIMITS.docDescMax),
        contentBody: form.contentBody.trim().slice(0, 15000),
        authorName: (userProfile?.displayName || 'School Administration').slice(0, 120),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setForm({ title: '', description: '', contentBody: '' });
      setModalOpen(false);
      setBanner(
        isOm
          ? 'Imaammanni haaraan gara kuusaatti olkaa’amee hawaasa mana barumsaatiif maxxanfameera.'
          : 'New official school policy published to Cloud Firestore for all active members.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'documents');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePolicy = async (id: string) => {
    if (!canPublish) return;
    try {
      await deleteDoc(doc(db, 'documents', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `documents/${id}`);
    }
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div className="inline-flex bg-white border border-[#dce4e0] rounded-xl p-1 gap-1 no-print">
        <button
          type="button"
          onClick={() => setPageMode('policy')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            pageMode === 'policy'
              ? 'bg-[#0b3936] text-white'
              : 'text-slate-600 hover:bg-[#f6f8f7]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {isOm ? 'Seera & Imaammata' : 'School Policy & Privacy'}
        </button>
        <button
          type="button"
          onClick={() => setPageMode('manual')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            pageMode === 'manual'
              ? 'bg-[#0b3936] text-white'
              : 'text-slate-600 hover:bg-[#f6f8f7]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          {isOm ? 'Qajeelfama Fayyadamaa (Manual)' : 'User & Admin Manual'}
        </button>
      </div>

      {pageMode === 'manual' ? (
        <UserManualPanel />
      ) : (
        <>
      {/* Header differentiated by Admin vs Campus User */}
      <section
        className={`rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border ${
          isAdminView
            ? 'bg-[#0b3936] text-white border-[#082c29]'
            : 'bg-white text-[#0f2422] border-[#dce4e0]'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <ShieldCheck
            className={`w-6 h-6 shrink-0 mt-0.5 ${
              isAdminView ? 'text-amber-300' : 'text-[#0d7c66]'
            }`}
          />
          <div className="min-w-0">
            <div
              className={`text-xs font-semibold ${
                isAdminView ? 'text-emerald-200' : 'text-[#0d7c66]'
              }`}
            >
              {isOm
                ? 'Gefersa Academy · KG-1 – Kutaa 8'
                : 'Gefersa Academy · KG-1 to Grade 8'}
            </div>
            <h2
              className={`text-lg font-bold font-heading mt-0.5 ${
                isAdminView ? 'text-white' : 'text-[#0b3936]'
              }`}
            >
              {isOm
                ? 'Seera Mana Barumsaa fi Imaammata Iccitii (School Policy)'
                : 'School Policy, Privacy & Governance Guidelines'}
            </h2>
            <p
              className={`text-xs mt-1 leading-relaxed max-w-2xl ${
                isAdminView ? 'text-emerald-100/85' : 'text-slate-600'
              }`}
            >
              {isOm
                ? 'Qajeelfamni kun kuusaa ragaalee (Cloud Firestore), mirkaneessa kaffaltii, hordoffii barattootaa fi naamusa hawaasa mana barumsaa ibsa.'
                : 'Official rules covering Cloud Firestore data protection, KG-1 to Grade 8 academics, online admissions & tuition verification, and campus safety.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              isAdminView
                ? 'bg-white/10 text-white border border-white/20 hover:bg-white/20'
                : 'bg-[#f6f8f7] text-[#0f2422] border border-[#dce4e0] hover:bg-[#eef3f1]'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isOm ? 'Maxxansi' : 'Print Policy'}</span>
          </button>

          {canPublish && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d7c66] text-white text-xs font-semibold hover:bg-[#0f8c73] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isOm ? 'Seera Haaraa Dabali' : 'Publish Policy'}</span>
            </button>
          )}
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

      {/* Filter Tabs */}
      <div className="bg-white border border-[#dce4e0] rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto no-print">
        {(
          [
            { id: 'all', labelEn: 'All Policies', labelOm: 'Hunda' },
            { id: 'privacy', labelEn: 'Privacy & Storage', labelOm: 'Iccitii & Kuusaa' },
            { id: 'academic', labelEn: 'Academics (KG-1 – 8)', labelOm: 'Barnoota (KG-1 – 8)' },
            { id: 'finance', labelEn: 'Tuition & Admissions', labelOm: 'Kaffaltii & Galmee' },
            { id: 'conduct', labelEn: 'Safety & Conduct', labelOm: 'Naamusa & Nageenya' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTopic(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              filterTopic === tab.id
                ? isAdminView
                  ? 'bg-[#0b3936] text-white'
                  : 'bg-[#0d7c66] text-white'
                : 'text-slate-600 hover:bg-[#f6f8f7]'
            }`}
          >
            {isOm ? tab.labelOm : tab.labelEn}
          </button>
        ))}
      </div>

      {/* Core Policy Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 print-reset">
        {visibleCoreSections.map((sec) => {
          const Icon = sec.icon;
          const points = isOm ? sec.pointsOm : sec.pointsEn;
          return (
            <section
              key={sec.id}
              className="bg-white border border-[#dce4e0] rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#e8f5f1] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#0d7c66]" />
                </div>
                <h3 className="text-sm font-bold text-[#0b3936] font-heading">
                  {isOm ? sec.titleOm : sec.titleEn}
                </h3>
              </div>
              <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                {points.map((pt, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-[#0d7c66] font-bold shrink-0">•</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {/* Admin-Published Custom School Policies */}
      <section className="bg-white border border-[#dce4e0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e2e8e5] bg-[#f8faf9] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#0d7c66]" />
            <h3 className="text-sm font-bold text-[#0b3936] font-heading">
              {isOm
                ? 'Imaammataawwan Dabalataa Bulchiinsaan Maxxanfaman'
                : 'Additional Policies Published by Administration'}
            </h3>
          </div>
          <span className="text-xs font-semibold text-[#0d7c66] tabular-nums">
            {publishedPolicies.length} {isOm ? 'galmaa’e' : 'published'}
          </span>
        </div>

        <div className="divide-y divide-[#eef3f1] p-5">
          {publishedPolicies.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isOm
                ? 'Imaammanni dabalataa ammaaf hin maxxanfamne. Bulchiinsi yeroo barbaadetti dabaluu danda’a.'
                : 'No custom policy memos have been added yet. Core Gefersa Academy policies above apply across all portals.'}
            </p>
          ) : (
            publishedPolicies.map((pol) => (
              <article key={pol.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#0f2422]">{pol.title}</h4>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {pol.authorName || 'Administration'} · Policy
                    </div>
                  </div>
                  {canPublish && (
                    <button
                      type="button"
                      onClick={() => handleDeletePolicy(pol.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg no-print"
                      title={isOm ? 'Balleessi' : 'Delete policy'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {pol.description && (
                  <p className="text-xs font-medium text-slate-700">{pol.description}</p>
                )}
                {pol.contentBody && (
                  <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                    {pol.contentBody}
                  </p>
                )}
              </article>
            ))
          )}
        </div>
      </section>

      {/* Publish New Policy Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#dce4e0] rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0b3936] font-heading">
                {isOm ? 'Seera / Imaammata Haaraa Maxxansi' : 'Publish Official School Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePublishPolicy} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Mata Duree Imaammataa *' : 'Policy Title *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.docTitleMax}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={
                    isOm
                      ? 'Fkn: Seera Uffannaa fi Sa’aatii Barattootaa'
                      : 'e.g. School Uniform & Gate Timing Policy'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Cuunfaa Gabaabaa' : 'Short Summary'}
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.docDescMax}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder={
                    isOm
                      ? 'Kutaawwan hundaaf kan hojjetu'
                      : 'Applies to all KG-1 – Grade 8 students and guardians'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isOm ? 'Qabiyyee Guutuu Seeraa *' : 'Full Policy Rules *'}
                </label>
                <textarea
                  rows={5}
                  required
                  maxLength={15000}
                  value={form.contentBody}
                  onChange={(e) => setForm({ ...form, contentBody: e.target.value })}
                  placeholder={
                    isOm
                      ? 'Seerootaa fi qajeelfamoota barattootaa fi maatiif asitti barreessi...'
                      : 'Write the official policy rules and guidelines...'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-[#dce4e0] rounded-lg"
                >
                  {isOm ? 'Haqi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0b3936] rounded-lg hover:bg-[#0d7c66] disabled:opacity-50"
                >
                  {saving
                    ? isOm
                      ? 'Maxxansaa jira...'
                      : 'Publishing...'
                    : isOm
                      ? 'Imaammata Maxxansi'
                      : 'Publish Policy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
