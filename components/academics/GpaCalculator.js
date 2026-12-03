import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';

// Nigerian 5.0 scale
const GRADE_POINTS = { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 };
const GRADES = Object.keys(GRADE_POINTS);
const STORAGE_KEY = 'gpa_records';

const blankCourse = () => ({ id: `c_${Date.now()}_${Math.random()}`, name: '', units: '3', grade: 'A' });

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
  const [label, setLabel] = useState('');
  const [goal, setGoal] = useState('');
  const [courses, setCourses] = useState([blankCourse()]);
  const [targetCgpa, setTargetCgpa] = useState('');
  const [nextUnits, setNextUnits] = useState('20');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => setRecords(raw ? JSON.parse(raw) : []))
      .catch(() => setRecords([]))
      .finally(() => setLoaded(true));
  }, []);

  const save = (next) => {
    setRecords(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  };

  const overall = useMemo(() => cgpaOf(records), [records]);
  const semesterRows = useMemo(() => records.map((r) => ({ ...r, ...gpaOf(r.courses) })), [records]);

  const addSemester = () => {
    const goalValue = Number(goal);
    const finished = courses.filter((c) => c.name.trim() || Number(c.units) > 0);
    if (!label.trim()) return Alert.alert('Add a name', 'For example: Part 2, 1st Semester');
    if (!(goalValue >= 0 && goalValue <= 5)) return Alert.alert('Goal GPA', 'Enter a goal between 0 and 5.');
    if (finished.some((c) => !(Number(c.units) > 0))) return Alert.alert('Units', 'Each course needs units.');
    save([...records, {
      id: `s_${Date.now()}`,
      label: label.trim(),
      goal: goalValue,
      courses: finished.map(({ name, units, grade }) => ({ name: name.trim(), units: Number(units), grade })),
    }]);
    setLabel(''); setGoal(''); setCourses([blankCourse()]); setAdding(false);
  };

  const removeSemester = (id) => {
    Alert.alert('Remove semester?', 'This deletes its grades from your calculator.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => save(records.filter((r) => r.id !== id)) },
    ]);
  };

  const updateCourse = (id, patch) => setCourses((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));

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
      <Text style={styles.heading}>Academic progress</Text>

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
        <Text style={styles.muted}>Set a goal at the start of a semester, then enter your grades at the end to see your growth.</Text>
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
          <TextInput style={styles.input} placeholder="Name, e.g. Part 2, 1st Semester" placeholderTextColor={colors.text.muted} value={label} onChangeText={setLabel} />
          <TextInput style={styles.input} placeholder="Goal GPA, e.g. 4.50" placeholderTextColor={colors.text.muted} value={goal} onChangeText={setGoal} keyboardType="decimal-pad" />
          <Text style={styles.muted}>Grades: enter them at the end of the semester (leave them empty for now if you are setting a goal).</Text>
          {courses.map((c) => (
            <View key={c.id} style={styles.courseRow}>
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Course" placeholderTextColor={colors.text.muted} value={c.name} onChangeText={(v) => updateCourse(c.id, { name: v })} />
              <TextInput style={[styles.input, styles.unitsInput]} placeholder="Units" placeholderTextColor={colors.text.muted} value={c.units} onChangeText={(v) => updateCourse(c.id, { units: v.replace(/\D/g, '') })} keyboardType="number-pad" />
              <View style={styles.gradeRow}>
                {GRADES.map((g) => (
                  <TouchableOpacity key={g} onPress={() => updateCourse(c.id, { grade: g })} style={[styles.gradeChip, c.grade === g && styles.gradeChipActive]}>
                    <Text style={[styles.gradeText, c.grade === g && styles.gradeTextActive]}>{g}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}
          <TouchableOpacity onPress={() => setCourses((list) => [...list, blankCourse()])} style={styles.linkBtn}>
            <Text style={styles.linkText}>+ Add course</Text>
          </TouchableOpacity>
          <View style={styles.formActions}>
            <TouchableOpacity onPress={() => setAdding(false)} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={addSemester} style={styles.primaryBtn}>
              <Text style={styles.primaryText}>Save semester</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity onPress={() => setAdding(true)} style={styles.primaryBtn}>
          <Text style={styles.primaryText}>Add a semester</Text>
        </TouchableOpacity>
      )}

      {records.length > 0 && (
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
  courseRow: { gap: 6 },
  unitsInput: { width: 70 },
  gradeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  gradeChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: c.border },
  gradeChipActive: { backgroundColor: c.brand.primary, borderColor: c.brand.primary },
  gradeText: { color: c.text.primary, ...FONTS.medium, fontSize: SIZES.sm },
  gradeTextActive: { color: '#fff' },
  linkBtn: { alignSelf: 'flex-start' },
  linkText: { color: c.brand.primary, ...FONTS.medium, fontSize: SIZES.sm },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  primaryBtn: { backgroundColor: c.brand.primary, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: '#fff', ...FONTS.semibold, fontSize: SIZES.sm },
  secondaryBtn: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: c.border },
  secondaryText: { color: c.text.primary, ...FONTS.medium, fontSize: SIZES.sm },
  planBox: { gap: 8, backgroundColor: c.background.secondary, borderRadius: 12, padding: 12 },
  planInputs: { flexDirection: 'row', gap: 8 },
  planText: { fontSize: SIZES.sm, ...FONTS.medium },
});
