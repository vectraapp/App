import { prefetch } from './cache';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * After sign-in, saves each course's papers and textbooks in the background, one course at a time,
 * so the course pages open straight away. Keys match the ones the course page reads.
 */
export async function prefetchCourseUploads(courses, userId) {
  for (const course of courses) {
    const code = course.code || course.course_code;
    if (!code) continue;
    const enc = encodeURIComponent(code);
    await prefetch(`published:${enc}:past_question`, `/uploads/published?course_code=${enc}&upload_type=past_question`);
    await prefetch(`published:${enc}:textbook`, `/uploads/published?course_code=${enc}&upload_type=textbook`);
    if (userId) {
      await prefetch(`my-uploads:${userId}:${enc}:past_question`, `/uploads/my-uploads?course_code=${enc}&upload_type=past_question`);
      await prefetch(`my-uploads:${userId}:${enc}:textbook`, `/uploads/my-uploads?course_code=${enc}&upload_type=textbook`);
    }
    await sleep(250);
  }
}
