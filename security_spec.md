# Gefersa Academy — Firestore Security Specification

## 1. Data Invariants
1. **Strict Identity & Role Assignment**: Users cannot self-assign `role: 'admin'` or `role: 'teacher'` during profile creation or update. Only the bootstrapped administrator (`samsondadi3@gmail.com` with `email_verified == true`) or existing `/admins/{uid}` members can approve role upgrades.
2. **PII Isolation**: Collections holding personal contact data (`users`, `students`, `teachers`, `registration_requests`) restrict `get` and `list` to the owning user (`userUid`/`parentUid`/`applicantUid`) or verified staff (`isAdmin()` / `isTeacher()`).
3. **Referential Integrity**: `subjects`, `exams`, `marks`, and `timetable` documents require a valid `classId` whose document exists in `/classes/{classId}` on creation.
4. **Immutable Ownership & Temporal Integrity**: `createdAt` is immutable after creation and must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and update.
5. **Terminal State Locking**: Once a `registration_requests` document transitions from `pending` to `approved` or `disapproved`, non-admins cannot alter it.
6. **Bounded Strings & Arrays**: Every string field enforces `.size() <= MAX`; every array enforces `.size() <= MAX` with element validation.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/students/stu_1` when `request.auth == null`.
2. **Self-Assigned Admin Role**: Write `/users/{uid}` with `{ role: 'admin', status: 'active' }` as a standard user.
3. **Privilege Escalation Update**: Update own `/users/{uid}` changing `role` from `'student'` to `'teacher'`.
4. **Shadow Field Injection**: Create `/classes/cls_x` with extra ghost key `isOfficial: true`.
5. **Email Spoofing**: Attempt admin action with `email == 'samsondadi3@gmail.com'` and `email_verified == false`.
6. **PII Blanket Read**: Student queries `/students` without `where('userUid', '==', uid)` filter.
7. **Cross-Student Marks Tampering**: Student attempts to create/update `/marks/m_1` to alter their score.
8. **Orphaned Subject Creation**: Admin creates `/subjects/sub_x` referencing non-existent `classId: 'missing_cls'`.
9. **ID Poisoning**: Create `/events/<1500_char_id>` or `/events/bad$id`.
10. **Client Timestamp Forgery**: Create `/events/ev_1` with `createdAt: Timestamp.fromDate(new Date('2020-01-01'))`.
11. **Terminal State Bypass**: Applicant updates `/registration_requests/{reqId}` after status became `'disapproved'` back to `'approved'`.
12. **Unbounded Array / Resource Exhaustion**: Create `/attendance/att_1` with `absentIds` containing >100 items or `reasons` exceeding size constraints.
