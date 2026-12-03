import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import useCourseStore from '../../store/courseStore';
import useAuthStore from '../../store/authStore';
import { api } from '../../services/api';

// Nigerian 5.0 scale
const GRADE_POINTS = { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 };
const GRADES = Object.keys(GRADE_POINTS);
const STORAGE_KEY = 'gpa_records';


function gpaOf(courses) {
  const units = courses.reduce((sum, c) => sum + (Number(c.units) || 0), 0);
  const points = courses.reduce((sum, c) => sum + (Number(c.units) || 0) * GRADE_POINTS[c.grade], 0);
  return { units, points, gpa: units > 0 ? points / units : null };
}

// Everything the student has entered, across semesters
function cgpaOf(records) {
  const all = records.flatMap((r) => r.courses);
  return gpaOf(all);
}

/**
 * GPA and CGPA calculator for the profile page.
 * Each semester: set a goal at the start, enter grades at the end, then plan the next one.
 * Records are kept on this phone.
 */
export default function GpaCalculator() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [records, setRecords] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  // The semester defaults to the student's own part and the semester they are on
  const user = useAuthStore((s) => s.user);
  const currentSemester = useAuthStore((s) => s.semester);
  const [semesterChoice, setSemesterChoice] = useState(currentSemester === 2 ? 2 : 1);
  const part = user?.current_level || '';
  const label = `${part ? part + ' · ' : ''}${semesterChoice === 1 ? '1st' : '2nd'} Semester`;
  const [goal, setGoal] = useState('');
  const [picked, setPicked] = useState({}); // courseCode -> grade
  const [targetCgpa, setTargetCgpa] = useState('');
  const [nextUnits, setNextUnits] = useState('20');

  // Load from the account. If the account can't be reached, show the copy saved on this phone.
  const loadRecords = async () => {
    try {
      const res = await api.get('/grades');
      const fromServer = Array.isArray(res?.data) ? res.data : [];
      setRecords(fromServer);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(fromServer)).catch(() => {});
    } catch {
      const raw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
      setRecords(raw ? JSON.parse(raw) : []);
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  // Keep the phone copy in step with what is shown
  const cacheLocally = (next) => {
    setRecords(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  };

  const overall = useMemo(() => cgpaOf(records), [records]);
  const semesterRows = useMemo(() => records.map((r) => ({ ...r, ...gpaOf(r.courses) })), [records]);

  const myCourses = useCourseStore((s) => s.allCourses);

  // Load this student's courses for their current part whenever the form opens
  useEffect(() => {
    if (adding && user?.department_id) {
      useCourseStore.getState().loadForDepartment(user.department_id, user.current_level);
    }
  }, [adding, user?.department_id, user?.current_level]);

  // When the form opens, or the semester changes, tick that semester's courses for the student's part
  useEffect(() => {
    if (!adding) return;
    const wanted = semesterChoice === 1 ? 'first' : 'second';
    const auto = {};
    myCourses.forEach((c) => {
      const sem = String(c.semester || '').toLowerCase();
      if (!sem || sem.includes(wanted)) auto[c.code || c.course_code] = 'A';
    });
    setPicked(auto);
  }, [adding, semesterChoice, myCourses]);

  const togglePick = (course) => {
    const code = course.code || course.course_code;
    setPicked((prev) => {
      const next = { ...prev };
      if (next[code]) delete next[code];
      else next[code] = 'A';
      return next;
    });
  };

  const addSemester = () => {
    const goalValue = Number(goal);
    const chosen = myCourses
      .filter((c) => picked[c.code || c.course_code])
      .map((c) => ({
        name: `${c.code || c.course_code} ${c.title || ''}`.trim(),
        units: Number(c.credit_units) || 0,
        grade: picked[c.code || c.course_code],
      }));
    if (!(goalValue >= 0 && goalValue <= 5)) return Alert.alert('Goal GPA', 'Enter a goal between 0 and 5.');
    if (chosen.length === 0) return Alert.alert('Courses', 'Pick the courses you are taking this semester.');
    if (chosen.some((c) => !(c.units > 0))) return Alert.alert('Units', 'One of the courses has no credit units set.');
    const payload = {
      label: label.trim(),
      part: user?.current_level || null,
      semester_no: semesterChoice,
      goal: goalValue,
      courses: myCourses
        .filter((c) => picked[c.code || c.course_code])
        .map((c) => ({ code: c.code || c.course_code, title: c.title || '', units: Number(c.credit_units) || 0, grade: picked[c.code || c.course_code] })),
    };
    api.post('/grades', payload)
      .then(() => loadRecords())
      .catch(() => {
        // Could not reach the account: keep it on this phone until it can be saved
        cacheLocally([...records, { id: `local_${Date.now()}`, label: payload.label, goal: goalValue, courses: chosen }]);
        Alert.alert('Saved on this phone', 'It will be saved to your account when you are online.');
      });
    setGoal(''); setPicked({}); setAdding(false);
  };

  const removeSemester = (id) => {
    Alert.alert('Remove semester?', 'This deletes its grades from your calculator.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => {
        if (String(id).startsWith('local_')) return cacheLocally(records.filter((r) => r.id !== id));
        api.delete(`/grades/${id}`).then(() => loadRecords()).catch(() => Alert.alert('Could not remove', 'Try again when you are online.'));
      } },
    ]);
  };


  // What GPA is needed next semester to reach the target CGPA
  const plan = useMemo(() => {
    const target = Number(targetCgpa);
    const units = Number(nextUnits);
    if (!(target > 0 && target <= 5) || !(units > 0)) return null;
    const needed = (target * (overall.units + units) - overall.points) / units;
    if (needed > 5) return { text: `A CGPA of ${target.toFixed(2)} is not reachable next semester. It would need a GPA of ${needed.toFixed(2)}.`, ok: false };
    if (needed <= 0) return { text: `You already have a CGPA of ${target.toFixed(2)} or more.`, ok: true };
    return { text: `To reach a CGPA of ${target.toFixed(2)}, you need a GPA of ${needed.toFixed(2)} next semester.`, ok: true };
  }, [targetCgpa, nextUnits, overall]);

  if (!loaded) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>My Grades</Text>

      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{overall.gpa != null ? overall.gpa.toFixed(2) : '—'}</Text>
          <Text style={styles.summaryLabel}>CGPA</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{records.length}</Text>
          <Text style={styles.summaryLabel}>Semesters</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{overall.units}</Text>
          <Text style={styles.summaryLabel}>Units</Text>
        </View>
      </View>

      {semesterRows.length === 0 && !adding && (
        <Text style={styles.muted}>Set a goal at the start of a semester, then pick your courses and grades at the end to see your growth.</Text>
      )}

      {semesterRows.map((r) => {
        const met = r.gpa != null && r.goal != null && r.gpa >= r.goal;
        return (
          <View key={r.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{r.label}</Text>
              <Text style={styles.muted}>
                Goal {r.goal.toFixed(2)} · Got {r.gpa != null ? r.gpa.toFixed(2) : '—'}{r.gpa != null ? (met ? ' · goal met' : ' · below goal') : ''}
              </Text>
              {r.gpa != null && (
                <View style={styles.bar}>
                  <View style={[styles.barFill, { width: `${Math.min(100, (r.gpa / 5) * 100)}%` }]} />
                </View>
              )}
            </View>
            <TouchableOpacity onPress={() => removeSemester(r.id)} hitSlop={10}>
              <Feather name="trash-2" size={16} color={colors.text.muted} />
            </TouchableOpacity>
          </View>
        );
      })}

      {adding ? (
        <View style={styles.form}>
          <View style={styles.gradeRow}>
            {[1, 2].map((n) => (
              <TouchableOpacity key={n} onPress={() => setSemesterChoice(n)} style={[styles.gradeChip, semesterChoice === n && styles.gradeChipActive]}>
                <Text style={[styles.gradeText, semesterChoice === n && styles.gradeTextActive]}>{n === 1 ? '1st' : '2nd'} Semester</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.muted}>{label}</Text>
          <TextInput style={styles.input} placeholder="Goal GPA, e.g. 4.50" placeholderTextColor={colors.text.muted} value={goal} onChangeText={setGoal} keyboardType="decimal-pad" />
          <Text style={styles.muted}>Your courses for this semester are already ticked. Untick any you are not taking, then pick the grade you are aiming for in each.</Text>
          {myCourses.length === 0 && <Text style={styles.muted}>Your courses will show here once they load.</Text>}
          {myCourses.map((c) => {
            const code = c.code || c.course_code;
            const grade = picked[code];
            return (
              <View key={code} style={styles.courseRow}>
                <TouchableOpacity onPress={() => togglePick(c)} style={styles.courseToggle}>
                  <Feather name={grade ? 'check-square' : 'square'} size={18} color={colors.brand.primary} />
                  <Text style={styles.courseText} numberOfLines={1}>{code} · {c.title} · {c.credit_units || 0} units</Text>
                </TouchableOpacity>
                {grade && (
                  <View style={styles.gradeRow}>
                    {GRADES.map((g) => (
                      <TouchableOpacity key={g} onPress={() => setPicked((prev) => ({ ...prev, [code]: g }))} style={[styles.gradeChip, grade === g && styles.gradeChipActive]}>
                        <Text style={[styles.gradeText, grade === g && styles.gradeTextActive]}>{g}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
          <View style={styles.formActions}>
            <TouchableOpacity onPress={() => setAdding(false)} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={addSemester} style={styles.primaryBtn}>
              <Text style={styles.primaryText}>Next</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity onPress={() => setAdding(true)} style={styles.primaryBtn}>
          <Text style={styles.primaryText}>Add a semester</Text>
        </TouchableOpacity>
      )}

      {(
        <View style={styles.planBox}>
          <Text style={styles.rowTitle}>Plan the next semester</Text>
          <View style={styles.planInputs}>
            <TextInput style={[styles.input, { flex: 1 }]} placeholder="Target CGPA" placeholderTextColor={colors.text.muted} value={targetCgpa} onChangeText={setTargetCgpa} keyboardType="decimal-pad" />
            <TextInput style={[styles.input, { flex: 1 }]} placeholder="Units next semester" placeholderTextColor={colors.text.muted} value={nextUnits} onChangeText={(v) => setNextUnits(v.replace(/\D/g, ''))} keyboardType="number-pad" />
          </View>
          {plan && <Text style={[styles.planText, { color: plan.ok ? colors.text.primary : colors.brand.error }]}>{plan.text}</Text>}
        </View>
      )}
    </View>
  );
}

const createStyles = (c) => StyleSheet.create({
  wrap: { marginTop: 24, marginBottom: 32, paddingHorizontal: SIZES.padding, gap: 12 },
  heading: { fontSize: SIZES.lg, color: c.text.primary, ...FONTS.semibold },
  summary: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: c.background.secondary, borderRadius: 12, padding: 14 },
  summaryItem: { alignItems: 'center' },
  summaryValue: { fontSize: SIZES.xl, color: c.brand.primary, ...FONTS.bold },
  summaryLabel: { fontSize: SIZES.xs, color: c.text.muted, ...FONTS.regular },
  muted: { fontSize: SIZES.sm, color: c.text.muted, ...FONTS.regular },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: c.background.secondary, borderRadius: 12, padding: 12 },
  rowTitle: { fontSize: SIZES.base, color: c.text.primary, ...FONTS.semibold },
  bar: { height: 6, borderRadius: 3, backgroundColor: c.background.tertiary, marginTop: 6, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: c.brand.primary, borderRadius: 3 },
  form: { gap: 10, backgroundColor: c.background.secondary, borderRadius: 12, padding: 12 },
  input: { borderWidth: 1, borderColor: c.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontSize: SIZES.sm, color: c.text.primary, backgroundColor: c.background.primary },
  courseRow: { gap: 8, paddingVertical: 4 },
  courseToggle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  courseText: { flex: 1, color: c.text.primary, fontSize: SIZES.sm, ...FONTS.regular },
  unitsInput: { width: 70 },
  gradeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  gradeChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: c.border },
  gradeChipActive: { backgroundColor: c.brand.primary, borderColor: c.brand.primary },
  gradeText: { color: c.text.primary, ...FONTS.medium, fontSize: SIZES.sm },
  gradeTextActive: { color: '#fff' },
  linkBtn: { alignSelf: 'flex-start' },
  linkText: { color: c.brand.primary, ...FONTS.medium, fontSize: SIZES.sm },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  primaryBtn: { backgroundColor: c.brand.primary, borderRadius: 12, paddingVertical: 18, paddingHorizontal: 28, alignItems: 'center', minWidth: 140 },
  primaryText: { color: '#fff', ...FONTS.semibold, fontSize: SIZES.base },
  secondaryBtn: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: c.border },
  secondaryText: { color: c.text.primary, ...FONTS.medium, fontSize: SIZES.sm },
  planBox: { gap: 8, backgroundColor: c.background.secondary, borderRadius: 12, padding: 12 },
  planInputs: { flexDirection: 'row', gap: 8 },
  planText: { fontSize: SIZES.sm, ...FONTS.medium },
});
