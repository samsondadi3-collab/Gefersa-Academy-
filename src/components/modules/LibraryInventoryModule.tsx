import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Package,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, generateDocId, handleFirestoreError, OperationType } from '../../lib/firebase';
import { downloadExcelWorkbook } from '../../lib/excelTemplates';
import { useAuth } from '../../context/AuthContext';
import { useSchoolData } from '../../context/SchoolDataContext';

const LIB_PREFIX = '[LIB] ';
const INV_PREFIX = '[INV] ';

interface LibraryPayload {
  kind: 'book';
  author: string;
  isbn: string;
  totalCopies: number;
  borrowedCopies: number;
  borrowerNote: string;
  dueDate: string;
}

interface InventoryPayload {
  kind: 'asset';
  category: string;
  location: string;
  quantity: number;
  condition: 'Good' | 'Fair' | 'Needs Repair';
  unitValueEtb: number;
  purchaseDate: string;
}

function safeParseJson<T>(raw?: string): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function LibraryInventoryModule({ globalSearch }: { globalSearch: string }) {
  const { user, userProfile, effectiveRole, language } = useAuth();
  const { documents, classes } = useSchoolData();
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'teacher';

  const [tab, setTab] = useState<'library' | 'inventory'>('library');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [bookForm, setBookForm] = useState({
    title: '',
    author: '',
    isbn: '',
    classId: '',
    subjectName: '',
    totalCopies: '10',
    borrowedCopies: '0',
    borrowerNote: '',
    dueDate: '',
  });

  const [assetForm, setAssetForm] = useState({
    name: '',
    category: 'Furniture',
    location: 'Main Building',
    quantity: '10',
    condition: 'Good' as 'Good' | 'Fair' | 'Needs Repair',
    unitValueEtb: '0',
    purchaseDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const q = globalSearch.trim().toLowerCase();

  const books = useMemo(() => {
    return documents
      .filter((d) => d.title.startsWith(LIB_PREFIX))
      .map((d) => {
        const meta = safeParseJson<LibraryPayload>(d.contentBody);
        return {
          id: d.id,
          title: d.title.slice(LIB_PREFIX.length),
          classId: d.classId || '',
          className: d.className || '',
          subjectName: d.subjectName || '',
          author: meta?.author || '',
          isbn: meta?.isbn || '',
          totalCopies: Number(meta?.totalCopies) || 0,
          borrowedCopies: Number(meta?.borrowedCopies) || 0,
          borrowerNote: meta?.borrowerNote || '',
          dueDate: meta?.dueDate || '',
        };
      })
      .filter(
        (b) =>
          !q ||
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.className.toLowerCase().includes(q)
      );
  }, [documents, q]);

  const assets = useMemo(() => {
    return documents
      .filter((d) => d.title.startsWith(INV_PREFIX))
      .map((d) => {
        const meta = safeParseJson<InventoryPayload>(d.contentBody);
        return {
          id: d.id,
          name: d.title.slice(INV_PREFIX.length),
          category: meta?.category || 'General',
          location: meta?.location || '',
          quantity: Number(meta?.quantity) || 0,
          condition: meta?.condition || 'Good',
          unitValueEtb: Number(meta?.unitValueEtb) || 0,
          purchaseDate: meta?.purchaseDate || '',
          notes: d.description || '',
        };
      })
      .filter(
        (a) =>
          !q ||
          a.name.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.location.toLowerCase().includes(q)
      );
  }, [documents, q]);

  const stats = useMemo(() => {
    const totalCopies = books.reduce((s, b) => s + b.totalCopies, 0);
    const borrowedCopies = books.reduce((s, b) => s + b.borrowedCopies, 0);
    const availableCopies = Math.max(0, totalCopies - borrowedCopies);
    const assetUnits = assets.reduce((s, a) => s + a.quantity, 0);
    const assetValue = assets.reduce((s, a) => s + a.quantity * a.unitValueEtb, 0);
    return { totalCopies, borrowedCopies, availableCopies, assetUnits, assetValue };
  }, [books, assets]);

  const openAdd = () => {
    setEditingId(null);
    if (tab === 'library') {
      setBookForm({
        title: '',
        author: '',
        isbn: '',
        classId: classes[0]?.id || '',
        subjectName: '',
        totalCopies: '10',
        borrowedCopies: '0',
        borrowerNote: '',
        dueDate: '',
      });
    } else {
      setAssetForm({
        name: '',
        category: 'Furniture',
        location: 'Main Building',
        quantity: '10',
        condition: 'Good',
        unitValueEtb: '0',
        purchaseDate: new Date().toISOString().slice(0, 10),
        notes: '',
      });
    }
    setModalOpen(true);
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const cls = classes.find((c) => c.id === bookForm.classId);
      const total = Math.max(0, Number(bookForm.totalCopies) || 0);
      const borrowed = Math.max(0, Math.min(total, Number(bookForm.borrowedCopies) || 0));
      const payload: LibraryPayload = {
        kind: 'book',
        author: bookForm.author.trim().slice(0, 120),
        isbn: bookForm.isbn.trim().slice(0, 60),
        totalCopies: total,
        borrowedCopies: borrowed,
        borrowerNote: bookForm.borrowerNote.trim().slice(0, 300),
        dueDate: bookForm.dueDate,
      };
      const docData = {
        title: `${LIB_PREFIX}${bookForm.title.trim()}`.slice(0, 140),
        category: 'Form' as const,
        classId: cls?.id || '',
        className: cls?.name || '',
        subjectName: bookForm.subjectName.trim().slice(0, 100),
        description: `${payload.author ? payload.author + ' · ' : ''}${total - borrowed}/${total} available`,
        contentBody: JSON.stringify(payload),
        authorName: (userProfile?.displayName || 'Gefersa Staff').slice(0, 120),
      };
      if (editingId) {
        await updateDoc(doc(db, 'documents', editingId), {
          ...docData,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'documents', generateDocId('lib')), {
          ...docData,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
      setBanner(language === 'om' ? 'Galmeen kitaabaa olkaa’ameera.' : 'Library book record saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'documents');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const qty = Math.max(0, Number(assetForm.quantity) || 0);
      const val = Math.max(0, Number(assetForm.unitValueEtb) || 0);
      const payload: InventoryPayload = {
        kind: 'asset',
        category: assetForm.category,
        location: assetForm.location.trim().slice(0, 100),
        quantity: qty,
        condition: assetForm.condition,
        unitValueEtb: val,
        purchaseDate: assetForm.purchaseDate,
      };
      const docData = {
        title: `${INV_PREFIX}${assetForm.name.trim()}`.slice(0, 140),
        category: 'Form' as const,
        classId: '',
        className: '',
        subjectName: assetForm.category,
        description: assetForm.notes.trim().slice(0, 600),
        contentBody: JSON.stringify(payload),
        authorName: (userProfile?.displayName || 'Gefersa Staff').slice(0, 120),
      };
      if (editingId) {
        await updateDoc(doc(db, 'documents', editingId), {
          ...docData,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'documents', generateDocId('inv')), {
          ...docData,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
      setBanner(language === 'om' ? 'Galmeen qabeenyaa olkaa’ameera.' : 'Inventory asset saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'documents');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'documents', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `documents/${id}`);
    }
  };

  const handleQuickBorrowAdjust = async (book: (typeof books)[number], delta: number) => {
    const nextBorrowed = Math.max(0, Math.min(book.totalCopies, book.borrowedCopies + delta));
    const payload: LibraryPayload = {
      kind: 'book',
      author: book.author,
      isbn: book.isbn,
      totalCopies: book.totalCopies,
      borrowedCopies: nextBorrowed,
      borrowerNote: book.borrowerNote,
      dueDate: book.dueDate,
    };
    try {
      await updateDoc(doc(db, 'documents', book.id), {
        description: `${book.author ? book.author + ' · ' : ''}${book.totalCopies - nextBorrowed}/${book.totalCopies} available`,
        contentBody: JSON.stringify(payload),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `documents/${book.id}`);
    }
  };

  const handleExportExcel = () => {
    if (tab === 'library') {
      downloadExcelWorkbook({
        filename: `Gefersa_Library_${new Date().toISOString().slice(0, 10)}.xls`,
        sheetName: 'Library Books',
        title: 'Gefersa Academy — Library Books Register',
        headers: ['Title', 'Author', 'Grade', 'Subject', 'Total Copies', 'Borrowed', 'Available', 'Borrower Note', 'Due Date'],
        rows: books.map((b) => [
          b.title,
          b.author,
          b.className,
          b.subjectName,
          b.totalCopies,
          b.borrowedCopies,
          Math.max(0, b.totalCopies - b.borrowedCopies),
          b.borrowerNote,
          b.dueDate,
        ]),
      });
    } else {
      downloadExcelWorkbook({
        filename: `Gefersa_Inventory_${new Date().toISOString().slice(0, 10)}.xls`,
        sheetName: 'School Inventory',
        title: 'Gefersa Academy — Assets & Inventory Register',
        headers: ['Item', 'Category', 'Location', 'Qty', 'Condition', 'Unit Value (ETB)', 'Total Value (ETB)', 'Purchase Date'],
        rows: assets.map((a) => [
          a.name,
          a.category,
          a.location,
          a.quantity,
          a.condition,
          a.unitValueEtb,
          a.quantity * a.unitValueEtb,
          a.purchaseDate,
        ]),
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {language === 'om' ? 'Kitaabota (Copies)' : 'Total Book Copies'}
          </div>
          <div className="text-2xl font-bold text-[#0b3936] tabular-nums mt-1">
            {stats.totalCopies}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {books.length} {language === 'om' ? 'gosa kitaabaa' : 'titles'}
          </div>
        </div>
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {language === 'om' ? 'Kan Argaman / Ergaman' : 'Available / Borrowed'}
          </div>
          <div className="text-2xl font-bold text-[#0d7c66] tabular-nums mt-1">
            {stats.availableCopies}{' '}
            <span className="text-sm font-semibold text-amber-700">/ {stats.borrowedCopies}</span>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {language === 'om' ? 'Hordoffii ergisa kitaabaa' : 'Active textbook checkout'}
          </div>
        </div>
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {language === 'om' ? 'Qabeenya Waliigalaa' : 'Asset Units'}
          </div>
          <div className="text-2xl font-bold text-[#0b3936] tabular-nums mt-1">
            {stats.assetUnits}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {assets.length} {language === 'om' ? 'gosa meeshaa' : 'item types'}
          </div>
        </div>
        <div className="bg-white border border-[#e2e8e5] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">
            {language === 'om' ? 'Tilmaama Gatii (ETB)' : 'Total Asset Value'}
          </div>
          <div className="text-2xl font-bold text-[#0b3936] tabular-nums mt-1">
            {stats.assetValue.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">ETB</div>
        </div>
      </div>

      {/* Mode Switcher & Actions */}
      <div className="bg-white border border-[#e2e8e5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex items-center p-1 bg-[#f6f8f7] border border-[#dce4e0] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('library')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
              tab === 'library' ? 'bg-[#0b3936] text-white' : 'text-slate-600'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            {language === 'om' ? `Kitaabota (${books.length})` : `Library Books (${books.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('inventory')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
              tab === 'inventory' ? 'bg-[#0b3936] text-white' : 'text-slate-600'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            {language === 'om' ? `Qabeenya (${assets.length})` : `Assets & Inventory (${assets.length})`}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#f6f8f7]"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#dce4e0] text-[#0b3936] rounded-lg hover:bg-[#f6f8f7]"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0d7c66] text-white rounded-lg hover:bg-[#0a6351]"
            >
              <Plus className="w-3.5 h-3.5" />
              {tab === 'library'
                ? language === 'om'
                  ? 'Kitaaba Dabali'
                  : 'Add Book'
                : language === 'om'
                  ? 'Qabeenya Dabali'
                  : 'Add Asset'}
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-[#e8f5f1] border border-[#b9ddd2] text-xs text-[#0b5546] flex items-center justify-between no-print">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold">
            ×
          </button>
        </div>
      )}

      {/* Library Table */}
      {tab === 'library' && (
        <div className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden print-reset">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-[#e2e8e5] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">{language === 'om' ? 'Mata-duree & Barreessaa' : 'Title & Author'}</th>
                  <th className="py-3 px-4">{language === 'om' ? 'Kutaa / Gosa' : 'Grade / Subject'}</th>
                  <th className="py-3 px-4 text-right">{language === 'om' ? 'Waliigala' : 'Total'}</th>
                  <th className="py-3 px-4 text-right">{language === 'om' ? 'Ergifame' : 'Borrowed'}</th>
                  <th className="py-3 px-4 text-right">{language === 'om' ? 'Kan Hafe' : 'Available'}</th>
                  {canEdit && <th className="py-3 px-4 text-right no-print">{language === 'om' ? 'Gocha' : 'Actions'}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {books.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 6 : 5} className="py-10 text-center text-slate-500 text-xs">
                      {language === 'om'
                        ? 'Kitaabni kanaan dura galmaa’e hin jiru.'
                        : 'No library books recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  books.map((b) => {
                    const avail = Math.max(0, b.totalCopies - b.borrowedCopies);
                    return (
                      <tr key={b.id} className="hover:bg-[#f6f8f7]">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0f2422]">{b.title}</div>
                          <div className="text-xs text-slate-500">
                            {b.author || '—'} {b.isbn ? `· ISBN: ${b.isbn}` : ''}
                          </div>
                          {b.borrowerNote && (
                            <div className="text-[11px] text-amber-800 mt-0.5">{b.borrowerNote}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {b.className || 'All Grades'} {b.subjectName ? `· ${b.subjectName}` : ''}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-semibold">
                          {b.totalCopies}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-amber-700 font-semibold">
                          {b.borrowedCopies}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-bold">
                          {avail}
                        </td>
                        {canEdit && (
                          <td className="py-3 px-4 text-right no-print">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleQuickBorrowAdjust(b, 1)}
                                disabled={avail === 0}
                                className="px-2 py-1 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded hover:bg-amber-100 disabled:opacity-40"
                                title="Checkout 1 copy"
                              >
                                +1 Out
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickBorrowAdjust(b, -1)}
                                disabled={b.borrowedCopies === 0}
                                className="p-1 text-emerald-700 hover:bg-emerald-50 rounded disabled:opacity-40"
                                title="Return 1 copy"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(b.id);
                                  setBookForm({
                                    title: b.title,
                                    author: b.author,
                                    isbn: b.isbn,
                                    classId: b.classId,
                                    subjectName: b.subjectName,
                                    totalCopies: String(b.totalCopies),
                                    borrowedCopies: String(b.borrowedCopies),
                                    borrowerNote: b.borrowerNote,
                                    dueDate: b.dueDate,
                                  });
                                  setModalOpen(true);
                                }}
                                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(b.id)}
                                className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inventory Table */}
      {tab === 'inventory' && (
        <div className="bg-white border border-[#e2e8e5] rounded-xl overflow-hidden print-reset">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-[#e2e8e5] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">{language === 'om' ? 'Meeshaa / Qabeenya' : 'Asset Name'}</th>
                  <th className="py-3 px-4">{language === 'om' ? 'Garee & Bakka' : 'Category & Location'}</th>
                  <th className="py-3 px-4 text-right">{language === 'om' ? 'Baay’ina' : 'Qty'}</th>
                  <th className="py-3 px-4">{language === 'om' ? 'Haala' : 'Condition'}</th>
                  <th className="py-3 px-4 text-right">{language === 'om' ? 'Gatii (ETB)' : 'Total Value'}</th>
                  {canEdit && <th className="py-3 px-4 text-right no-print">{language === 'om' ? 'Gocha' : 'Actions'}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assets.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 6 : 5} className="py-10 text-center text-slate-500 text-xs">
                      {language === 'om'
                        ? 'Qabeenyi kanaan dura galmaa’e hin jiru.'
                        : 'No school assets recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  assets.map((a) => (
                    <tr key={a.id} className="hover:bg-[#f6f8f7]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0f2422]">{a.name}</div>
                        {a.notes && <div className="text-xs text-slate-500">{a.notes}</div>}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {a.category} · {a.location || '—'}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold">
                        {a.quantity}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            a.condition === 'Good'
                              ? 'text-emerald-700'
                              : a.condition === 'Fair'
                                ? 'text-amber-700'
                                : 'text-rose-600'
                          }
                        >
                          {a.condition}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold text-[#0b3936]">
                        {(a.quantity * a.unitValueEtb).toLocaleString()}
                      </td>
                      {canEdit && (
                        <td className="py-3 px-4 text-right no-print">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(a.id);
                                setAssetForm({
                                  name: a.name,
                                  category: a.category,
                                  location: a.location,
                                  quantity: String(a.quantity),
                                  condition: a.condition,
                                  unitValueEtb: String(a.unitValueEtb),
                                  purchaseDate: a.purchaseDate,
                                  notes: a.notes,
                                });
                                setModalOpen(true);
                              }}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(a.id)}
                              className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-[#e2e8e5] rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0b3936] font-heading">
                {tab === 'library'
                  ? editingId
                    ? language === 'om'
                      ? 'Kitaaba Gulaali'
                      : 'Edit Library Book'
                    : language === 'om'
                      ? 'Kitaaba Haaraa Dabali'
                      : 'Add Library Book'
                  : editingId
                    ? language === 'om'
                      ? 'Qabeenya Gulaali'
                      : 'Edit School Asset'
                    : language === 'om'
                      ? 'Qabeenya Haaraa Dabali'
                      : 'Add School Asset'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            {tab === 'library' ? (
              <form onSubmit={handleSaveBook} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Maqaa Kitaabaa *' : 'Book Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={bookForm.title}
                    onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Barreessaa' : 'Author'}
                    </label>
                    <input
                      type="text"
                      value={bookForm.author}
                      onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ISBN</label>
                    <input
                      type="text"
                      value={bookForm.isbn}
                      onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Kutaa' : 'Grade'}
                    </label>
                    <select
                      value={bookForm.classId}
                      onChange={(e) => setBookForm({ ...bookForm, classId: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                    >
                      <option value="">All Grades</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Gosa Barnootaa' : 'Subject'}
                    </label>
                    <input
                      type="text"
                      value={bookForm.subjectName}
                      onChange={(e) => setBookForm({ ...bookForm, subjectName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Baay’ina Waliigalaa' : 'Total Copies'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bookForm.totalCopies}
                      onChange={(e) => setBookForm({ ...bookForm, totalCopies: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Kan Ergifame' : 'Borrowed Copies'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bookForm.borrowedCopies}
                      onChange={(e) => setBookForm({ ...bookForm, borrowedCopies: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Yaada Ergisaa' : 'Borrower Note'}
                    </label>
                    <input
                      type="text"
                      value={bookForm.borrowerNote}
                      onChange={(e) => setBookForm({ ...bookForm, borrowerNote: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Guyyaa Deebisuu' : 'Due Date'}
                    </label>
                    <input
                      type="date"
                      value={bookForm.dueDate}
                      onChange={(e) => setBookForm({ ...bookForm, dueDate: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {language === 'om' ? 'Haqi' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-sm font-semibold bg-[#0d7c66] text-white rounded-lg"
                  >
                    {saving ? '...' : language === 'om' ? 'Olkaa’i' : 'Save Book'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSaveAsset} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'om' ? 'Maqaa Meeshaa *' : 'Asset Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={assetForm.name}
                    onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Garee' : 'Category'}
                    </label>
                    <select
                      value={assetForm.category}
                      onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                    >
                      <option value="Furniture">Furniture (Desks/Chairs)</option>
                      <option value="Electronics">Electronics / ICT</option>
                      <option value="Laboratory">Science Lab</option>
                      <option value="Sports">Sports Equipment</option>
                      <option value="Office">Office Supplies</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Bakka / Kutaa' : 'Room / Location'}
                    </label>
                    <input
                      type="text"
                      value={assetForm.location}
                      onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Baay’ina' : 'Qty'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={assetForm.quantity}
                      onChange={(e) => setAssetForm({ ...assetForm, quantity: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Gatii Tokkoo' : 'Unit ETB'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={assetForm.unitValueEtb}
                      onChange={(e) => setAssetForm({ ...assetForm, unitValueEtb: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Haala' : 'Condition'}
                    </label>
                    <select
                      value={assetForm.condition}
                      onChange={(e) =>
                        setAssetForm({
                          ...assetForm,
                          condition: e.target.value as 'Good' | 'Fair' | 'Needs Repair',
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg bg-white"
                    >
                      <option value="Good">Good</option>
                      <option value="Fair">Fair</option>
                      <option value="Needs Repair">Needs Repair</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Guyyaa Bitame' : 'Purchase Date'}
                    </label>
                    <input
                      type="date"
                      value={assetForm.purchaseDate}
                      onChange={(e) => setAssetForm({ ...assetForm, purchaseDate: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {language === 'om' ? 'Ibsa Dabalataa' : 'Notes'}
                    </label>
                    <input
                      type="text"
                      value={assetForm.notes}
                      onChange={(e) => setAssetForm({ ...assetForm, notes: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#dce4e0] rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {language === 'om' ? 'Haqi' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-sm font-semibold bg-[#0d7c66] text-white rounded-lg"
                  >
                    {saving ? '...' : language === 'om' ? 'Olkaa’i' : 'Save Asset'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
