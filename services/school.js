import { cachedGet } from './cache';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Names for the student's university, faculty and department, from the saved copy when there is one.
 * The IDs are stored on the account; only the names are looked up.
 */
export async function getSchoolNames(user) {
  const names = { university: '', faculty: '', department: '' };
  if (!user) return names;

  if (user.university_id) {
    const unis = (await cachedGet('universities', '/data/universities', { maxAgeMs: DAY })).data || [];
    names.university = unis.find((u) => u.id === user.university_id)?.name || '';
  }
  if (user.university_id && user.faculty_id) {
    const faculties = (await cachedGet(`faculties:${user.university_id}`, `/data/faculties/${user.university_id}`, { maxAgeMs: DAY })).data || [];
    names.faculty = (faculties.find((f) => f.id === user.faculty_id)?.name || '').replace(/^Faculty of /i, '');
  }
  if (user.faculty_id && user.department_id) {
    const depts = (await cachedGet(`departments:${user.faculty_id}`, `/data/departments/${user.faculty_id}`, { maxAgeMs: DAY })).data || [];
    names.department = depts.find((d) => d.id === user.department_id)?.name || '';
  }
  return names;
}
