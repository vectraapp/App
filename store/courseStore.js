import { create } from 'zustand';
import { cachedGet } from '../services/cache';

// Only the student's own department and part are loaded, from the saved copy when there is one
const COURSE_MAX_AGE_MS = 6 * 60 * 60 * 1000; // refresh course lists every 6 hours

const useCourseStore = create((set, get) => ({
  allCourses: [],      // courses for the student's department and part
  scopeKey: null,      // which department and part the list is for
  loading: false,

  // Load the courses for one department and part, then keep them in memory
  loadForDepartment: async (departmentId, level) => {
    if (!departmentId) return;
    const scopeKey = `${departmentId}|${level || ''}`;
    if (get().scopeKey === scopeKey && get().allCourses.length > 0) return;

    const query = level ? `?level=${encodeURIComponent(level)}` : '';
    set({ loading: get().allCourses.length === 0 });
    try {
      const res = await cachedGet(
        `courses:${scopeKey}`,
        `/data/courses/${departmentId}${query}`,
        { maxAgeMs: COURSE_MAX_AGE_MS }
      );
      const courses = Array.isArray(res?.data) ? res.data : [];
      set({ allCourses: courses, scopeKey });
    } catch (err) {
      console.warn('[CourseStore] Failed to load courses:', err.message);
    } finally {
      set({ loading: false });
    }
  },

  // Local search across the loaded courses, instant and without a request
  search: (query) => {
    const { allCourses } = get();
    if (!query || !query.trim()) return [];
    const q = query.trim().toLowerCase();
    return allCourses.filter(
      (c) =>
        (c.code || '').toLowerCase().includes(q) ||
        (c.course_code || '').toLowerCase().includes(q) ||
        (c.title || '').toLowerCase().includes(q)
    );
  },

  clearCache: () => set({ allCourses: [], scopeKey: null }),
}));

export default useCourseStore;
