import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { EmptyState, Loader } from '../../components/shared';
import { api } from '../../services/api';

// Shows which sessions and exam types have approved papers. Topic-level analysis needs the
// text of each paper, which is not extracted yet, so it is not shown here.
export default function CourseAnalysisScreen() {
  const { courseCode } = useLocalSearchParams();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const code = courseCode ? decodeURIComponent(courseCode) : '';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/questions/repeated/${encodeURIComponent(code)}`);
        setData(res.data);
      } catch (err) {
        console.error('Failed to load paper coverage:', err);
        setData(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [code]);

  const renderBars = (rows, labelKey) => {
    const max = Math.max(1, ...rows.map((r) => r.count));
    return rows.map((r) => (
      <View key={r[labelKey]} style={styles.row}>
        <Text style={styles.rowLabel} numberOfLines={1}>{r[labelKey]}</Text>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${(r.count / max) * 100}%` }]} />
        </View>
        <Text style={styles.rowCount}>{r.count}</Text>
      </View>
    ));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Paper coverage</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <Loader />
      ) : !data || data.total_questions === 0 ? (
        <EmptyState
          icon="file-text"
          title="No approved papers yet"
          message={`Approved past questions for ${code} will show here.`}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.summary}>
            {data.total_questions} approved paper{data.total_questions !== 1 ? 's' : ''} for {code}
          </Text>

          <Text style={styles.section}>By session</Text>
          <View style={styles.card}>{renderBars(data.by_session, 'session')}</View>

          <Text style={styles.section}>By exam type</Text>
          <View style={styles.card}>{renderBars(data.by_type, 'type')}</View>

          <Text style={styles.note}>
            Topic analysis (which questions repeat) will be available once paper text is extracted.
          </Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const createStyles = (c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background.primary },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIZES.padding,
    paddingVertical: 12,
  },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  title: { fontSize: SIZES.lg, color: c.text.primary, ...FONTS.semibold },
  content: { padding: SIZES.padding, gap: 12 },
  summary: { fontSize: SIZES.md, color: c.text.secondary, ...FONTS.medium },
  section: { fontSize: SIZES.sm, color: c.text.muted, marginTop: 8, ...FONTS.semibold },
  card: { backgroundColor: c.background.secondary, borderRadius: 12, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowLabel: { width: 110, fontSize: SIZES.sm, color: c.text.primary, ...FONTS.regular },
  barTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: c.background.tertiary, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5, backgroundColor: c.brand.primary },
  rowCount: { width: 28, textAlign: 'right', fontSize: SIZES.sm, color: c.text.secondary, ...FONTS.medium },
  note: { fontSize: SIZES.xs, color: c.text.muted, marginTop: 8, ...FONTS.regular },
});
