import { api } from './api';

// Records one study action for the streak. Runs in the background; a failure never blocks the screen.
// Action types must match POINT_VALUES on the backend: record_lecture, open_pdf, view_notes, ...
export function logStudy(actionType, courseCode) {
  api
    .post('/streaks/log-activity', { action_type: actionType, course_code: courseCode || null })
    .catch(() => {});
}
