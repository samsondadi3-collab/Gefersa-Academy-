import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_GRADING_SCALE, type SchoolClass } from '../types/school';

export const PRIMARY_CLASSES = [
  {
    id: 'cls_kg1',
    name: 'KG-1 — Kindergarten 1',
    code: 'KG1',
    capacity: 30,
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_kg2',
    name: 'KG-2 — Kindergarten 2',
    code: 'KG2',
    capacity: 30,
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_kg3',
    name: 'KG-3 — Kindergarten 3',
    code: 'KG3',
    capacity: 32,
    teacherId: 'tch_sara',
    teacherName: 'Sara Mohammed Hassan',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_grade1',
    name: 'Grade 1 — Kutaa 1',
    code: 'G1',
    capacity: 36,
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_grade2',
    name: 'Grade 2 — Kutaa 2',
    code: 'G2',
    capacity: 36,
    teacherId: 'tch_abebe',
    teacherName: 'Abebe Tadesse Bikila',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_grade3',
    name: 'Grade 3 — Kutaa 3',
    code: 'G3',
    capacity: 38,
    teacherId: 'tch_sara',
    teacherName: 'Sara Mohammed Hassan',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_grade4',
    name: 'Grade 4 — Kutaa 4',
    code: 'G4',
    capacity: 38,
    teacherId: 'tch_dawit',
    teacherName: 'Dawit Tesfaye Bekele',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_grade5',
    name: 'Grade 5 — Kutaa 5',
    code: 'G5',
    capacity: 40,
    teacherId: 'tch_abebe',
    teacherName: 'Abebe Tadesse Bikila',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_grade6',
    name: 'Grade 6 — Kutaa 6',
    code: 'G6',
    capacity: 40,
    teacherId: 'tch_sara',
    teacherName: 'Sara Mohammed Hassan',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_grade7',
    name: 'Grade 7 — Kutaa 7',
    code: 'G7',
    capacity: 40,
    teacherId: 'tch_dawit',
    teacherName: 'Dawit Tesfaye Bekele',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
  {
    id: 'cls_grade8',
    name: 'Grade 8 — Kutaa 8',
    code: 'G8',
    capacity: 42,
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    startDate: '2025-09-12',
    endDate: '2026-06-25',
    feeType: 'paid' as const,
  },
];

export const PRIMARY_CLASS_FALLBACKS: SchoolClass[] = PRIMARY_CLASSES.map((c) => ({ ...c }));

export async function ensurePrimaryClassInFirestore(classId: string): Promise<void> {
  const preset = PRIMARY_CLASSES.find((c) => c.id === classId);
  if (!preset) return;
  const ref = doc(db, 'classes', classId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const { id: _id, ...classData } = preset;
      await setDoc(ref, {
        ...classData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `classes/${classId}`);
  }
}

const PRIMARY_SUBJECTS = [
  {
    id: 'sub_kg1_qubee',
    classId: 'cls_kg1',
    className: 'KG-1 — Kindergarten 1',
    name: 'Qubee & Early Literacy',
    code: 'KG1-LIT',
    bookName: 'Qubee Jalqabaa KG-1',
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    markFields: ['Oral Phonics (40)', 'Picture Tracing (30)', 'Activity (30)'],
  },
  {
    id: 'sub_kg1_num',
    classId: 'cls_kg1',
    className: 'KG-1 — Kindergarten 1',
    name: 'Numbers & Shapes',
    code: 'KG1-NUM',
    bookName: 'Lakkoofsa Jalqabaa KG-1',
    teacherId: 'tch_abebe',
    teacherName: 'Abebe Tadesse Bikila',
    markFields: ['Counting (50)', 'Shapes & Colors (50)'],
  },
  {
    id: 'sub_kg2_eng',
    classId: 'cls_kg2',
    className: 'KG-2 — Kindergarten 2',
    name: 'English Phonics & Reading',
    code: 'KG2-ENG',
    bookName: 'First Phonics Reader KG-2',
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    markFields: ['Reading (40)', 'Writing (30)', 'Class Work (30)'],
  },
  {
    id: 'sub_kg3_math',
    classId: 'cls_kg3',
    className: 'KG-3 — Kindergarten 3',
    name: 'Primary Readiness Math',
    code: 'KG3-MTH',
    bookName: 'Herrega Qophaa’inaa KG-3',
    teacherId: 'tch_abebe',
    teacherName: 'Abebe Tadesse Bikila',
    markFields: ['Continuous Assessment (40)', 'Final Assessment (60)'],
  },
  {
    id: 'sub_g1_ao',
    classId: 'cls_grade1',
    className: 'Grade 1 — Kutaa 1',
    name: 'Afaan Oromoo',
    code: 'ORO-101',
    bookName: 'Barnoota Afaan Oromoo Kutaa 1',
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    markFields: ['Continuous Assessment (40)', 'Midterm (20)', 'Final Exam (40)'],
  },
  {
    id: 'sub_g1_math',
    classId: 'cls_grade1',
    className: 'Grade 1 — Kutaa 1',
    name: 'Mathematics (Herrega)',
    code: 'MTH-102',
    bookName: 'Herrega Kutaa 1',
    teacherId: 'tch_abebe',
    teacherName: 'Abebe Tadesse Bikila',
    markFields: ['Quiz (20)', 'Midterm (30)', 'Final Exam (50)'],
  },
  {
    id: 'sub_g4_env',
    classId: 'cls_grade4',
    className: 'Grade 4 — Kutaa 4',
    name: 'Environmental Science',
    code: 'ENV-401',
    bookName: 'Saayinsii Naannoo Kutaa 4',
    teacherId: 'tch_sara',
    teacherName: 'Sara Mohammed Hassan',
    markFields: ['Project (25)', 'Midterm (25)', 'Final Exam (50)'],
  },
  {
    id: 'sub_g6_eng',
    classId: 'cls_grade6',
    className: 'Grade 6 — Kutaa 6',
    name: 'English Language',
    code: 'ENG-601',
    bookName: 'Primary English Grade 6',
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    markFields: ['Reading & Writing (30)', 'Midterm (20)', 'Final Exam (50)'],
  },
  {
    id: 'sub_g7_sci',
    classId: 'cls_grade7',
    className: 'Grade 7 — Kutaa 7',
    name: 'General Science',
    code: 'SCI-701',
    bookName: 'Saayinsii Waliigalaa Kutaa 7',
    teacherId: 'tch_dawit',
    teacherName: 'Dawit Tesfaye Bekele',
    markFields: ['Lab & Assignment (20)', 'Midterm (30)', 'Final Exam (50)'],
  },
  {
    id: 'sub_g8_ao',
    classId: 'cls_grade8',
    className: 'Grade 8 — Kutaa 8',
    name: 'Afaan Oromoo',
    code: 'ORO-801',
    bookName: 'Barnoota Afaan Oromoo Kutaa 8',
    teacherId: 'tch_chaltu',
    teacherName: 'Chaltu Gemechu Megersa',
    markFields: ['Midterm (30)', 'Continuous Assessment (20)', 'Final Exam (50)'],
  },
  {
    id: 'sub_g8_math',
    classId: 'cls_grade8',
    className: 'Grade 8 — Kutaa 8',
    name: 'Mathematics (Herrega)',
    code: 'MTH-802',
    bookName: 'Herrega Kutaa 8',
    teacherId: 'tch_abebe',
    teacherName: 'Abebe Tadesse Bikila',
    markFields: ['Quiz (20)', 'Midterm (30)', 'Final Exam (50)'],
  },
  {
    id: 'sub_g8_sci',
    classId: 'cls_grade8',
    className: 'Grade 8 — Kutaa 8',
    name: 'General Science',
    code: 'SCI-803',
    bookName: 'Saayinsii Waliigalaa Kutaa 8',
    teacherId: 'tch_sara',
    teacherName: 'Sara Mohammed Hassan',
    markFields: ['Lab Work (25)', 'Midterm (25)', 'Final Exam (50)'],
  },
];

const PRIMARY_MATERIALS = [
  {
    id: 'doc_kg1_qubee_lesson',
    title: 'Qubee Afaan Oromoo: A – G Dubbisa Jalqabaa',
    category: 'Reading Lesson',
    classId: 'cls_kg1',
    className: 'KG-1 — Kindergarten 1',
    subjectName: 'Qubee & Early Literacy',
    description: 'Barattoonni KG-1 mana taa’anii maatii waliin sagalee qubee A hanga G akka shaakalan qophaa’e.',
    contentBody:
      'Boqonnaa 1: Qubee Dubbachuu fi Barreessuu (KG-1)\n\n' +
      '1. A / a — Arba, Abbaa, Aannan\n' +
      '2. B / b — Barataa, Bishaan, Buna\n' +
      '3. C / c — Caffee, Cilee\n' +
      '4. D / d — Damma, Deemsa\n' +
      '5. E / e — Eebba, Eeboo\n' +
      '6. F / f — Farda, Fira\n' +
      '7. G / g — Gafarsa, Gaara\n\n' +
      'Shaakala Manaa: Maatii waliin qubeewwan armaan olii sagalee ol kaasii yeroo 3 dubbisi.',
    resourceUrl: '',
    authorName: 'Chaltu Gemechu Megersa',
  },
  {
    id: 'doc_g1_math_lesson',
    title: 'Herrega Kutaa 1: Ida’uu fi Hir’isuu Lakkoofsa 1–20',
    category: 'Reading Lesson',
    classId: 'cls_grade1',
    className: 'Grade 1 — Kutaa 1',
    subjectName: 'Mathematics (Herrega)',
    description: 'Shaakala ida’uu fi hir’isuu salphaa barattoota Kutaa 1 tiif qophaa’e.',
    contentBody:
      'Kutaa 1 — Boqonnaa 2: Ida’uu fi Hir’isuu (Addition & Subtraction)\n\n' +
      'Fakkeenya 1: 7 + 5 = 12\n' +
      'Fakkeenya 2: 14 - 6 = 8\n\n' +
      'Gilgaala Manaa:\n' +
      'a) 8 + 4 = ___\n' +
      'b) 11 + 6 = ___\n' +
      'c) 15 - 7 = ___\n' +
      'd) 19 - 8 = ___\n\n' +
      'Barattoonni deebii keessan dabtara keessan irratti barreessaa.',
    resourceUrl: '',
    authorName: 'Abebe Tadesse Bikila',
  },
  {
    id: 'doc_g4_env_guide',
    title: 'Saayinsii Naannoo Kutaa 4: Qulqullina Naannoo fi Biqiloota',
    category: 'Study Guide',
    classId: 'cls_grade4',
    className: 'Grade 4 — Kutaa 4',
    subjectName: 'Environmental Science',
    description: 'Faayidaa biqilootaa, kunuunsa bishaanii fi qulqullina naannoo mana barumsaa.',
    contentBody:
      'Kutaa 4 — Saayinsii Naannoo\n\n' +
      'Faayidaa Biqilootaa:\n' +
      '1. Qilleensa qulqulluu (Oksijiinii) nuuf kennu.\n' +
      '2. Biyyoon akka hin dhiqamne eegu.\n' +
      '3. Nyaataa fi gaaddisa namootaa fi bineensotaaf ta’u.\n\n' +
      'Gaaffii Marii: Mana keessan naannootti biqiltuu meeqa dhaabdan?',
    resourceUrl: '',
    authorName: 'Sara Mohammed Hassan',
  },
  {
    id: 'doc_g8_prep_guide',
    title: 'Grade 8 Ministry Exam Preparation — Mathematics & Science',
    category: 'Study Guide',
    classId: 'cls_grade8',
    className: 'Grade 8 — Kutaa 8',
    subjectName: 'Mathematics & Science',
    description: 'Qormaata Naannoo Kutaa 8 (Grade 8 Regional Exam) qophii fi foormulaawwan gurguddoo.',
    contentBody:
      'Grade 8 Regional Examination Study Notes\n\n' +
      '1. Linear Equations: Solve 3x + 7 = 22 -> 3x = 15 -> x = 5.\n' +
      '2. Area of Triangle: A = (1/2) * base * height.\n' +
      '3. Photosynthesis Equation: 6CO2 + 6H2O + Sunlight -> C6H12O6 + 6O2.\n\n' +
      'Barattoonni Kutaa 8 boqonnaa kana sirriitti dubbisaatii gilgaalawwan xumuraa hojjedhaa.',
    resourceUrl: '',
    authorName: 'Abebe Tadesse Bikila',
  },
  {
    id: 'doc_form_admission',
    title: 'Unka Galmee Barataa (KG-1 – Grade 8 Admission Form)',
    category: 'Form',
    classId: '',
    className: 'All Grades (KG-1 – Grade 8)',
    subjectName: 'Admissions & Registrar',
    description: 'Unka galmee barattoota haaraa (KG-1 – Kutaa 8) odeeffannoo barataa, maatii fi bilbila waliin.',
    contentBody:
      'GEFERSA ACADEMY PRIMARY SCHOOL — STUDENT ADMISSION FORM\n' +
      'Mana Barumsaa Sadarkaa 1ffaa Gafarsaa Akkaadaamii\n\n' +
      '1. Maqaa Guutuu Barataa (Student Full Name): ____________________________\n' +
      '2. Kutaa (Grade Applying For KG-1 – Grade 8): _________________________\n' +
      '3. Guyyaa Dhalootaa (DOB) & Saala (Gender): ___________________________\n' +
      '4. Gosa Dhiigaa (Blood Group): ________________________________________\n' +
      '5. Maqaa Maatii / Guddistuu (Parent/Guardian): _______________________\n' +
      '6. Bilbila Hatattamaa (Emergency Phone): ______________________________\n' +
      '7. Teessoo Manaa (Address): ___________________________________________\n\n' +
      'Hubachiisa: Unka guutuu waraqaa A4 irratti maxxansuuf kutaa "Unkaalee Mana Barumsaa (School Forms)" banaa.',
    resourceUrl: '',
    authorName: 'Gefersa Registrar Office',
  },
  {
    id: 'doc_form_fee_bank',
    title: 'Unka Kaffaltii Manaa & Baankii (Home Fee & Bank Voucher)',
    category: 'Form',
    classId: '',
    className: 'All Grades (KG-1 – Grade 8)',
    subjectName: 'Finance & Tuition',
    description: 'Unka kaffaltii manaa Telebirr, CBE Birr ykn Baankiidhaan ergamuuf qophaa’e.',
    contentBody:
      'PAY SCHOOL FEES FROM HOME (KAFFALTII MANAA) VOUCHER\n\n' +
      '• Maqaa Barataa (Student Name): _____________________________________\n' +
      '• ID Barataa (Roll / ID No): _________________________________________\n' +
      '• Kutaa (Grade / Class): _____________________________________________\n' +
      '• Maqaa Maatii (Parent Name): ________________________________________\n' +
      '• Ji’a / Seemisteera / Bara (Month / Semester / Year): _______________\n' +
      '• Baankii Adimiinii Filatame (Bank & Account No): ____________________\n' +
      '• Hanga Maallaqaa (Amount ETB): ______________________________________\n' +
      '• Lakk. Nagahee (Transaction Ref No): ________________________________\n\n' +
      'Nagahee suuraa kaasaatii kutaa "Kaffaltii Manaa & Nagahee (Pay Fees)" keessatti upload godhaa.',
    resourceUrl: '',
    authorName: 'Gefersa Finance Office',
  },
  {
    id: 'doc_form_id_card',
    title: 'Unka Gaaffii ID Barataa (2-Sided Student ID Application)',
    category: 'Form',
    classId: '',
    className: 'All Grades (KG-1 – Grade 8)',
    subjectName: 'Registrar & Student ID',
    description: 'Unka odeeffannoo Fuula Duraa fi Duubaa kaardii ID barataa Reejistraaraaf dhiyaatu.',
    contentBody:
      'STUDENT TWO-SIDED ID APPLICATION FORM\n\n' +
      '[FUULA DURAA / FRONT SIDE]\n' +
      '• Maqaa Barataa: _____________________  • Lakk. ID: _________________\n' +
      '• Kutaa: _____________________________  • Gosa Dhiigaa: _____________\n' +
      '• Bara Barnootaa: ____________________\n\n' +
      '[FUULA DUUBAA / BACK SIDE]\n' +
      '• Maqaa Maatii / Guddistuu: __________________________________________\n' +
      '• Bilbila Hatattamaa: ________________________________________________\n' +
      '• Teessoo Manaa: _____________________________________________________\n\n' +
      'Unka kana online guutuu fi fuula duraa/duubaa maxxansuuf kutaa "ID Barataa (2-Sided)" banaa.',
    resourceUrl: '',
    authorName: 'Gefersa Registrar Office',
  },
  {
    id: 'doc_form_parent_consent',
    title: 'Unka Hayyama Maatii & Sababa Hafinsaa (Parent Consent & Excuse)',
    category: 'Form',
    classId: '',
    className: 'All Grades (KG-1 – Grade 8)',
    subjectName: 'Student Welfare & Attendance',
    description: 'Unka maatii barattootaa sababa hafinsaa, imala barnootaa ykn hayyama yaalaa ibsu.',
    contentBody:
      'PARENT / GUARDIAN CONSENT & ABSENCE EXCUSE FORM\n\n' +
      '• Maqaa Barataa fi Kutaa: ___________________________________________\n' +
      '• Maqaa Maatii fi Bilbila: ___________________________________________\n' +
      '• Guyyaa / Turtii (Date(s)): _________________________________________\n' +
      '• Sababa Hafinsaa / Hayyamaa (Reason): _______________________________\n\n' +
      'Mallattoo Maatii: ___________________   Guyyaa: ______________________',
    resourceUrl: '',
    authorName: 'Gefersa Administration',
  },
];

export async function syncPrimaryClassesAndMaterials(adminUid: string): Promise<number> {
  try {
    const batch1 = writeBatch(db);
    let addedCount = 0;

    for (const cls of PRIMARY_CLASSES) {
      const ref = doc(db, 'classes', cls.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const { id: _id, ...classData } = cls;
        batch1.set(ref, {
          ...classData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addedCount++;
      }
    }

    await batch1.commit();

    const batch2 = writeBatch(db);
    for (const sub of PRIMARY_SUBJECTS) {
      const ref = doc(db, 'subjects', sub.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const { id: _id, ...subData } = sub;
        batch2.set(ref, {
          ...subData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addedCount++;
      }
    }

    for (const mat of PRIMARY_MATERIALS) {
      const ref = doc(db, 'documents', mat.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const { id: _id, ...matData } = mat;
        batch2.set(ref, {
          ...matData,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addedCount++;
      }
    }

    await batch2.commit();
    return addedCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sync_primary_kg1_g8');
  }
}

export async function loadStarterSchoolData(adminUid: string): Promise<boolean> {
  const settingsRef = doc(db, 'settings', 'school');
  try {
    const existingSettings = await getDoc(settingsRef);
    if (existingSettings.exists() && existingSettings.data()?.seeded === true) {
      return false;
    }

    const batch1 = writeBatch(db);

    batch1.set(settingsRef, {
      schoolName: 'Gefersa Academy Primary School',
      academicYear: '2025–2026',
      motto: 'Beekumsaa fi Amala Gaarii — KG-1 to Grade 8 Primary Excellence',
      address: 'Gefersa Campus, Burayu / Oromia',
      phone: '+251 11 264 4800',
      email: 'info@gefersaacademy.edu.et',
      workingHoursStart: '08:00',
      workingHoursEnd: '15:30',
      dateFormat: 'YYYY-MM-DD',
      gradingScaleJson: JSON.stringify(DEFAULT_GRADING_SCALE),
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    const teachers = [
      {
        id: 'tch_abebe',
        firstName: 'Abebe',
        middleName: 'Tadesse',
        lastName: 'Bikila',
        fullName: 'Abebe Tadesse Bikila',
        email: 'abebe.bikila@gefersaacademy.edu.et',
        phone: '+251911245678',
        gender: 'Male',
        qualification: 'B.Ed. Primary Mathematics',
        position: 'Mathematics Teacher (Grades 2–8)',
        workingHours: '08:00 - 15:30',
        doj: '2021-09-01',
        address: 'Gefersa Nono, Kebele 02',
      },
      {
        id: 'tch_chaltu',
        firstName: 'Chaltu',
        middleName: 'Gemechu',
        lastName: 'Megersa',
        fullName: 'Chaltu Gemechu Megersa',
        email: 'chaltu.megersa@gefersaacademy.edu.et',
        phone: '+251912348901',
        gender: 'Female',
        qualification: 'B.A. Afaan Oromoo & KG Pedagogy',
        position: 'KG & Languages Lead',
        workingHours: '08:00 - 15:30',
        doj: '2020-09-05',
        address: 'Burayu Kella, Zone 4',
      },
      {
        id: 'tch_dawit',
        firstName: 'Dawit',
        middleName: 'Tesfaye',
        lastName: 'Bekele',
        fullName: 'Dawit Tesfaye Bekele',
        email: 'dawit.bekele@gefersaacademy.edu.et',
        phone: '+251913567812',
        gender: 'Male',
        qualification: 'B.Sc. General Science',
        position: 'Upper Primary Science Coordinator',
        workingHours: '08:00 - 15:30',
        doj: '2022-09-10',
        address: 'Addis Ketema, Block 12',
      },
      {
        id: 'tch_sara',
        firstName: 'Sara',
        middleName: 'Mohammed',
        lastName: 'Hassan',
        fullName: 'Sara Mohammed Hassan',
        email: 'sara.hassan@gefersaacademy.edu.et',
        phone: '+251914789023',
        gender: 'Female',
        qualification: 'B.Ed. Environmental & Natural Science',
        position: 'KG-3 & Grade 4–8 Science Teacher',
        workingHours: '08:00 - 15:30',
        doj: '2021-02-14',
        address: 'Gefersa Guje, Street 8',
      },
    ];

    for (const { id, ...teacherData } of teachers) {
      batch1.set(doc(db, 'teachers', id), {
        ...teacherData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const { id, ...classData } of PRIMARY_CLASSES) {
      batch1.set(doc(db, 'classes', id), {
        ...classData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch1.commit();

    const batch2 = writeBatch(db);

    for (const { id, ...subjectData } of PRIMARY_SUBJECTS) {
      batch2.set(doc(db, 'subjects', id), {
        ...subjectData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const students = [
      {
        id: 'stu_meti',
        rollNo: 'GA-KG1-01',
        firstName: 'Meti',
        middleName: 'Dabala',
        lastName: 'Tulu',
        fullName: 'Meti Dabala Tulu',
        email: 'meti.tulu@student.gefersa.edu.et',
        phone: '+251920112233',
        gender: 'Female',
        dob: '2021-03-14',
        doj: '2025-09-10',
        bloodGroup: 'O+',
        classId: 'cls_kg1',
        className: 'KG-1 — Kindergarten 1',
        address: 'Gefersa Nono, Zone 1',
        permanentAddress: 'Gefersa Nono, Zone 1',
        zipcode: '1000',
        parentName: 'Dabala Tulu Benti',
        parentEmail: 'dabala.tulu@parent.gefersa.edu.et',
        parentPhone: '+251911223300',
      },
      {
        id: 'stu_robSan',
        rollNo: 'GA-G1-01',
        firstName: 'Robsan',
        middleName: 'Bekele',
        lastName: 'Gemeda',
        fullName: 'Robsan Bekele Gemeda',
        email: 'robsan.gemeda@student.gefersa.edu.et',
        phone: '+251921334455',
        gender: 'Male',
        dob: '2018-07-22',
        doj: '2025-09-10',
        bloodGroup: 'A+',
        classId: 'cls_grade1',
        className: 'Grade 1 — Kutaa 1',
        address: 'Burayu Mariam, Block 3',
        permanentAddress: 'Burayu Mariam, Block 3',
        zipcode: '1000',
        parentName: 'Bekele Gemeda Oda',
        parentEmail: 'bekele.gemeda@parent.gefersa.edu.et',
        parentPhone: '+251911445566',
      },
      {
        id: 'stu_sena',
        rollNo: 'GA-G4-01',
        firstName: 'Sena',
        middleName: 'Tamiru',
        lastName: 'Birhanu',
        fullName: 'Sena Tamiru Birhanu',
        email: 'sena.birhanu@student.gefersa.edu.et',
        phone: '+251922556677',
        gender: 'Female',
        dob: '2015-05-11',
        doj: '2022-09-10',
        bloodGroup: 'B+',
        classId: 'cls_grade4',
        className: 'Grade 4 — Kutaa 4',
        address: 'Gefersa Guje, Street 2',
        permanentAddress: 'Gefersa Guje, Street 2',
        zipcode: '1000',
        parentName: 'Tamiru Birhanu Dadi',
        parentEmail: 'tamiru.birhanu@parent.gefersa.edu.et',
        parentPhone: '+251912556677',
      },
      {
        id: 'stu_bonsa',
        rollNo: 'GA-801',
        firstName: 'Bonsa',
        middleName: 'Tolosa',
        lastName: 'Feyisa',
        fullName: 'Bonsa Tolosa Feyisa',
        email: 'bonsa.feyisa@student.gefersa.edu.et',
        phone: '+251921112233',
        gender: 'Male',
        dob: '2011-04-18',
        doj: '2020-09-10',
        bloodGroup: 'O+',
        classId: 'cls_grade8',
        className: 'Grade 8 — Kutaa 8',
        address: 'Gefersa Nono, Zone 2',
        permanentAddress: 'Gefersa Nono, Zone 2',
        zipcode: '1000',
        parentName: 'Tolosa Feyisa Dadi',
        parentEmail: 'tolosa.feyisa@parent.gefersa.edu.et',
        parentPhone: '+251911889900',
      },
      {
        id: 'stu_lensa',
        rollNo: 'GA-802',
        firstName: 'Lensa',
        middleName: 'Girma',
        lastName: 'Kebede',
        fullName: 'Lensa Girma Kebede',
        email: 'lensa.kebede@student.gefersa.edu.et',
        phone: '+251922334455',
        gender: 'Female',
        dob: '2011-08-09',
        doj: '2020-09-10',
        bloodGroup: 'A+',
        classId: 'cls_grade8',
        className: 'Grade 8 — Kutaa 8',
        address: 'Burayu Mariam, Block 5',
        permanentAddress: 'Burayu Mariam, Block 5',
        zipcode: '1000',
        parentName: 'Girma Kebede Tura',
        parentEmail: 'girma.kebede@parent.gefersa.edu.et',
        parentPhone: '+251911776655',
      },
      {
        id: 'stu_hawi',
        rollNo: 'GA-803',
        firstName: 'Hawi',
        middleName: 'Dereje',
        lastName: 'Mekonnen',
        fullName: 'Hawi Dereje Mekonnen',
        email: 'hawi.mekonnen@student.gefersa.edu.et',
        phone: '+251923445566',
        gender: 'Female',
        dob: '2011-11-22',
        doj: '2020-09-11',
        bloodGroup: 'B+',
        classId: 'cls_grade8',
        className: 'Grade 8 — Kutaa 8',
        address: 'Gefersa Guje, Street 4',
        permanentAddress: 'Gefersa Guje, Street 4',
        zipcode: '1000',
        parentName: 'Dereje Mekonnen Alemu',
        parentEmail: 'dereje.mekonnen@parent.gefersa.edu.et',
        parentPhone: '+251911665544',
      },
    ];

    for (const { id, ...studentData } of students) {
      batch2.set(doc(db, 'students', id), {
        ...studentData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch2.set(doc(db, 'exams', 'exm_g8_mid'), {
      classId: 'cls_grade8',
      className: 'Grade 8 — Kutaa 8',
      name: 'Semester I Primary Final Exam',
      startDate: '2026-01-19',
      endDate: '2026-01-26',
      subjectIds: ['sub_g8_ao', 'sub_g8_math', 'sub_g8_sci'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch2.set(doc(db, 'exams', 'exm_g1_mid'), {
      classId: 'cls_grade1',
      className: 'Grade 1 — Kutaa 1',
      name: 'Semester I Assessment',
      startDate: '2026-01-19',
      endDate: '2026-01-23',
      subjectIds: ['sub_g1_ao', 'sub_g1_math'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const sampleMarks = [
      { id: 'mrk_1', classId: 'cls_grade8', examId: 'exm_g8_mid', subjectId: 'sub_g8_ao', studentId: 'stu_bonsa', studentName: 'Bonsa Tolosa Feyisa', rollNo: 'GA-801', score: '92', maxScore: 100, grade: 'A+', remarks: 'Strong essay composition' },
      { id: 'mrk_2', classId: 'cls_grade8', examId: 'exm_g8_mid', subjectId: 'sub_g8_ao', studentId: 'stu_lensa', studentName: 'Lensa Girma Kebede', rollNo: 'GA-802', score: '95', maxScore: 100, grade: 'A+', remarks: 'Top performer' },
      { id: 'mrk_3', classId: 'cls_grade8', examId: 'exm_g8_mid', subjectId: 'sub_g8_ao', studentId: 'stu_hawi', studentName: 'Hawi Dereje Mekonnen', rollNo: 'GA-803', score: '84', maxScore: 100, grade: 'A', remarks: 'Consistent class participation' },
      { id: 'mrk_4', classId: 'cls_grade8', examId: 'exm_g8_mid', subjectId: 'sub_g8_math', studentId: 'stu_bonsa', studentName: 'Bonsa Tolosa Feyisa', rollNo: 'GA-801', score: '88', maxScore: 100, grade: 'A', remarks: 'Accurate math steps' },
      { id: 'mrk_5', classId: 'cls_grade8', examId: 'exm_g8_mid', subjectId: 'sub_g8_math', studentId: 'stu_lensa', studentName: 'Lensa Girma Kebede', rollNo: 'GA-802', score: '91', maxScore: 100, grade: 'A+', remarks: 'Excellent problem solving' },
      { id: 'mrk_6', classId: 'cls_grade1', examId: 'exm_g1_mid', subjectId: 'sub_g1_ao', studentId: 'stu_robSan', studentName: 'Robsan Bekele Gemeda', rollNo: 'GA-G1-01', score: '90', maxScore: 100, grade: 'A+', remarks: 'Reads fluently' },
    ];

    for (const { id, ...markData } of sampleMarks) {
      batch2.set(doc(db, 'marks', id), {
        ...markData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const timetableSlots = [
      { id: 'tt_g8_mon_0', classId: 'cls_grade8', day: 'Monday', sessionIndex: 0, sessionLabel: '08:00 - 08:45', subjectId: 'sub_g8_ao', subjectName: 'Afaan Oromoo', teacherId: 'tch_chaltu', teacherName: 'Chaltu Gemechu Megersa', isBreak: false },
      { id: 'tt_g8_mon_1', classId: 'cls_grade8', day: 'Monday', sessionIndex: 1, sessionLabel: '08:50 - 09:35', subjectId: 'sub_g8_math', subjectName: 'Mathematics (Herrega)', teacherId: 'tch_abebe', teacherName: 'Abebe Tadesse Bikila', isBreak: false },
      { id: 'tt_g8_mon_2', classId: 'cls_grade8', day: 'Monday', sessionIndex: 2, sessionLabel: '09:35 - 10:00', subjectName: 'Morning Break', isBreak: true },
      { id: 'tt_g8_mon_3', classId: 'cls_grade8', day: 'Monday', sessionIndex: 3, sessionLabel: '10:00 - 10:45', subjectId: 'sub_g8_sci', subjectName: 'General Science', teacherId: 'tch_sara', teacherName: 'Sara Mohammed Hassan', isBreak: false },
    ];

    for (const { id, ...slotData } of timetableSlots) {
      batch2.set(doc(db, 'timetable', id), {
        ...slotData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    batch2.set(doc(db, 'attendance', `stu_cls_grade8_${todayStr}`), {
      type: 'student',
      classId: 'cls_grade8',
      date: todayStr,
      absentIds: ['stu_hawi'],
      reasons: { stu_hawi: 'Medical checkup reported by parent' },
      recordedBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch2.set(doc(db, 'teacher_submissions', 'subm_g8_marks_sample'), {
      submissionType: 'combined',
      classId: 'cls_grade8',
      className: 'Grade 8 — Kutaa 8',
      studentCount: 3,
      presentCount: 2,
      examId: 'exm_g8_mid',
      examName: 'Semester I Primary Final Exam',
      subjectId: 'sub_g8_ao',
      subjectName: 'Afaan Oromoo',
      marksCount: 3,
      averageScore: 90.3,
      notes: 'All 3 Grade 8 Afaan Oromoo marks verified and submitted to Principal.',
      status: 'submitted',
      submittedBy: adminUid,
      submittedByName: 'Chaltu Gemechu Megersa',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const events = [
      {
        id: 'evt_science_fair',
        title: 'Gefersa Primary Science & Reading Day',
        description: 'KG-1 to Grade 8 student showcase in the Main Assembly Hall.',
        startDate: todayStr,
        endDate: todayStr,
        startTime: '09:00',
        endTime: '14:00',
        color: '#0D7C66',
        createdBy: adminUid,
      },
      {
        id: 'evt_parents_day',
        title: 'Parent-Teacher Academic Review',
        description: 'Mid-semester academic progress consultations for KG-1 through Grade 8.',
        startDate: '2026-02-07',
        endDate: '2026-02-07',
        startTime: '08:30',
        endTime: '13:00',
        color: '#D97706',
        createdBy: adminUid,
      },
    ];

    for (const { id, ...eventData } of events) {
      batch2.set(doc(db, 'events', id), {
        ...eventData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const notices = [
      {
        id: 'ntf_welcome',
        subject: 'Baga Nagaan Gara Gafarsaa Akkaadaamii Dhuftan (KG-1 – Kutaa 8)',
        message: 'Barattoonni mana taa’anii galmaa’uu, maatiriyaalii kutaa isaanii dubbisuu fi kaffaltii manaa kaffaluu danda’u.',
        receiverType: 'all',
        type: 'notice',
        senderName: 'Principal Office — Gefersa Academy',
        createdBy: adminUid,
      },
      {
        id: 'ntf_transport',
        subject: 'Updated Morning Pickup Schedule — Route B',
        message: 'School Bus GA-02 serving Ashawa Meda & Kella will depart 10 minutes earlier starting Monday.',
        receiverType: 'parent',
        type: 'notice',
        senderName: 'Transport Coordinator',
        createdBy: adminUid,
      },
    ];

    for (const { id, ...noticeData } of notices) {
      batch2.set(doc(db, 'notifications', id), {
        ...noticeData,
        createdAt: serverTimestamp(),
      });
    }

    const routes = [
      {
        id: 'trn_route_a',
        vehicleNumber: 'OR-3-48210',
        busNumber: 'GA-01',
        routeName: 'Gefersa Nono — Guje — Main Campus',
        driverName: 'Bekele Tulu',
        driverPhone: '+251911223344',
        routeFees: '1,200 ETB / mo',
        notes: 'Morning pickup 07:10 AM, afternoon drop-off 15:45 PM',
      },
      {
        id: 'trn_route_b',
        vehicleNumber: 'OR-3-51904',
        busNumber: 'GA-02',
        routeName: 'Ashawa Meda — Burayu Kella — Main Campus',
        driverName: 'Tadesse Gemeda',
        driverPhone: '+251912998877',
        routeFees: '1,350 ETB / mo',
        notes: 'Morning pickup 07:00 AM, afternoon drop-off 15:45 PM',
      },
    ];

    for (const { id, ...routeData } of routes) {
      batch2.set(doc(db, 'transport', id), {
        ...routeData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch2.set(doc(db, 'leaves', 'lv_semester_break'), {
      classId: 'cls_grade8',
      className: 'Grade 8 — Kutaa 8',
      fromDate: '2026-01-29',
      toDate: '2026-02-02',
      reason: 'Semester Intermission Break',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const payments = [
      {
        id: 'pay_bonsa_sem2',
        studentId: 'stu_bonsa',
        studentName: 'Bonsa Tolosa Feyisa',
        rollNo: 'GA-801',
        classId: 'cls_grade8',
        className: 'Grade 8 — Kutaa 8',
        title: 'Semester II Tuition Fee',
        amount: 3200,
        currency: 'ETB',
        status: 'paid',
        paymentMethod: 'Telebirr',
        paidDate: todayStr,
        referenceNo: 'TB-904821',
        notes: 'Verified by Finance Head',
        verifiedByName: 'Finance Office',
        createdBy: adminUid,
      },
      {
        id: 'pay_lensa_sem2',
        studentId: 'stu_lensa',
        studentName: 'Lensa Girma Kebede',
        rollNo: 'GA-802',
        classId: 'cls_grade8',
        className: 'Grade 8 — Kutaa 8',
        title: 'Semester II Tuition Fee',
        amount: 3200,
        currency: 'ETB',
        status: 'pending_verification',
        paymentMethod: 'CBE Birr',
        paidDate: todayStr,
        referenceNo: 'CBE-7721904',
        notes: 'Paid from home via CBE Birr mobile transfer',
        createdBy: adminUid,
      },
      {
        id: 'pay_meti_sem2',
        studentId: 'stu_meti',
        studentName: 'Meti Dabala Tulu',
        rollNo: 'GA-KG1-01',
        classId: 'cls_kg1',
        className: 'KG-1 — Kindergarten 1',
        title: 'Semester II KG Tuition & Activity Fee',
        amount: 2600,
        currency: 'ETB',
        status: 'unpaid',
        paidDate: '',
        referenceNo: '',
        notes: 'Payable online via Telebirr or CBE Birr',
        createdBy: adminUid,
      },
    ];

    for (const { id, ...paymentData } of payments) {
      batch2.set(doc(db, 'payments', id), {
        ...paymentData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const { id, ...docData } of PRIMARY_MATERIALS) {
      batch2.set(doc(db, 'documents', id), {
        ...docData,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch2.set(doc(db, 'posts', 'pst_reading_club'), {
      title: 'KG-1 to Grade 8 Reading Challenge & Science Fair',
      content: 'All primary students are encouraged to read the weekly grade-level lessons in the Learning Materials library and share book summaries with their homeroom teachers.',
      category: 'Academic',
      authorUid: adminUid,
      authorName: 'Gefersa Academy Administration',
      authorRole: 'admin',
      reported: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const workingHours = [
      { id: 'wh_01', hourName: 'Period 1', beginTime: '08:00', endTime: '08:45', type: 'teaching' },
      { id: 'wh_02', hourName: 'Period 2', beginTime: '08:50', endTime: '09:35', type: 'teaching' },
      { id: 'wh_03', hourName: 'Morning Break', beginTime: '09:35', endTime: '10:00', type: 'break' },
      { id: 'wh_04', hourName: 'Period 3', beginTime: '10:00', endTime: '10:45', type: 'teaching' },
      { id: 'wh_05', hourName: 'Period 4', beginTime: '10:50', endTime: '11:35', type: 'teaching' },
      { id: 'wh_06', hourName: 'Period 5', beginTime: '11:40', endTime: '12:25', type: 'teaching' },
      { id: 'wh_07', hourName: 'Period 6', beginTime: '13:30', endTime: '14:15', type: 'teaching' },
      { id: 'wh_08', hourName: 'Period 7', beginTime: '14:20', endTime: '15:05', type: 'teaching' },
    ];

    for (const { id, ...hourData } of workingHours) {
      batch2.set(doc(db, 'working_hours', id), {
        ...hourData,
        createdAt: serverTimestamp(),
      });
    }

    await batch2.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_starter_school_data');
  }
}
