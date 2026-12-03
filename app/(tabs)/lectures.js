import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { Card, EmptyState } from '../../components/shared';
import { SkeletonLectureList } from '../../components/shared/Skeleton';
import { cachedGet } from '../../services/cache';
import useAuthStore from '../../store/authStore';

// Route params and stored records can arrive as arrays or objects; always draw plain text
const text = (value) => {
  if (value == null) return '';
  if (Array.isArray(value)) return value.join(', ');
  return typeof value === 'object' ? '' : String(value);
};

function formatDuration(seconds) {
  const total = Number(seconds) || 0;
  const mins = Math.floor(total / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remainMins = mins % 60;
  return `${hrs}h ${remainMins}m`;
}

// Map backend snake_case fields to UI camelCase
function mapLecture(item) {
  return {
    id: item.id,
    courseCode: item.course_code || '',
    courseName: item.course_name || '',
    topic: item.topic || '',
    lecturer: item.lecturer || '',
    date: item.date || '',
    duration: item.duration || 0,
    status: item.status || 'draft',
    isFavorite: item.is_favorite || false,
    audioUrl: item.audio_url || null,
    transcript: item.transcript || null,
    structuredMarkdown: item.structured_markdown || null,
    photos: (item.images || []).map((img) => ({
      id: img.id,
      uri: img.image_url,
      timestamp: img.order_index,
    })),
    createdAt: item.created_at || null,
  };
}

export default function LecturesScreen() {
  const userKey = useAuthStore((s) => s.user?.id) || 'anon';
  const router = useRouter();
  const [lectures, setLectures] = useState([]);
  const [loading, setLoading] = useState(true);
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const fetchLectures = async () => {
    try {
      setLoading(true);
      // Lectures recorded on this device, then the ones saved to the account
      const localJson = await AsyncStorage.getItem('local_lectures');
      const localLectures = localJson ? JSON.parse(localJson) : [];
      const mappedLocal = localLectures.map((item) => ({
        ...mapLecture(item),
        audioUrl: item.audio_url, // local file URI
      }));

      let remote = [];
      try {
        const res = await cachedGet(`lectures:${userKey}`, '/lectures', { maxAgeMs: 2 * 60 * 1000 });
        remote = (Array.isArray(res?.data) ? res.data : []).map(mapLecture);
      } catch (err) {
        console.warn('Could not load account lectures:', err.message);
      }

      // One entry per lecture: a phone copy that has been sent to the account shares its ID with the account copy
      const seen = new Set();
      const unique = [...mappedLocal, ...remote].filter((l) => {
        if (seen.has(l.id)) return false;
        seen.add(l.id);
        return true;
      });
      setLectures(unique);
    } catch (err) {
      console.error('Failed to load lectures:', err);
      setLectures([]);
    } finally {
      setLoading(false);
    }
  };

  // Refetch when the tab comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchLectures();
    }, [])
  );

  const renderLecture = ({ item }) => {
    const isProcessing = item.status === 'processing';
    const hasPhotos = item.photos && item.photos.length > 0;

    return (
      <Card
        style={styles.lectureCard}
        onPress={() => router.push(`/lecture/${item.id}`)}
      >
        <View style={styles.lectureHeader}>
          <View style={styles.courseCodeBadge}>
            <Text style={styles.courseCodeText}>{text(item.courseCode)}</Text>
          </View>
          {isProcessing ? (
            <View style={styles.processingBadge}>
              <Feather name="loader" size={12} color={colors.brand.warning} />
              <Text style={styles.processingText}>Processing</Text>
            </View>
          ) : (
            <View style={styles.completedBadge}>
              <Feather name="check-circle" size={12} color={colors.brand.accent} />
              <Text style={styles.completedText}>Ready</Text>
            </View>
          )}
        </View>

        <Text style={styles.lectureTopic}>{text(item.topic)}</Text>
        <Text style={styles.lectureCourseName}>{text(item.courseName)}</Text>

        <View style={styles.lectureFooter}>
          <View style={styles.lectureDetail}>
            <Feather name="user" size={13} color={colors.text.muted} />
            <Text style={styles.lectureDetailText}>{text(item.lecturer)}</Text>
          </View>
          <View style={styles.lectureDetail}>
            <Feather name="clock" size={13} color={colors.text.muted} />
            <Text style={styles.lectureDetailText}>{formatDuration(item.duration)}</Text>
          </View>
          {hasPhotos && (
            <View style={styles.lectureDetail}>
              <Feather name="image" size={13} color={colors.brand.secondary} />
              <Text style={[styles.lectureDetailText, { color: colors.brand.secondary }]}>
                {(item.photos || []).length}
              </Text>
            </View>
          )}
        </View>

        {item.isFavorite ? (
          <View style={styles.favoriteIndicator}>
            <Feather name="star" size={14} color={colors.brand.warning} />
          </View>
        ) : null}
      </Card>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Lectures</Text>
        </View>

        {/* Lecture List */}
        {loading ? (
          <SkeletonLectureList />
        ) : lectures.length > 0 ? (
          <FlatList
            data={lectures}
            renderItem={renderLecture}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[styles.listContent, { paddingBottom: 100 }]}
            showsVerticalScrollIndicator={false}
          />
        ) : (
          <EmptyState
            icon="mic"
            title="No lectures recorded"
            message="Tap the red button to record your first lecture."
          />
        )}

        {/* Floating record button */}
        <TouchableOpacity
          style={styles.recordFAB}
          onPress={() => router.push('/lecture/select-course')}
          activeOpacity={0.85}
        >
          <Feather name="mic" size={22} color={colors.white} />
          <Text style={styles.recordFABText}>Record</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SIZES.padding * 1.5,
    paddingTop: 8,
    paddingBottom: 16,
    backgroundColor: colors.background.secondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: SIZES.xl,
    color: colors.text.primary,
    ...FONTS.bold,
  },
  recordFAB: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand.error,
    borderRadius: 30,
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 8,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  recordFABText: {
    fontSize: SIZES.base,
    color: colors.white,
    ...FONTS.bold,
  },
  listContent: {
    paddingHorizontal: SIZES.padding * 1.5,
    paddingTop: 16,
    paddingBottom: 20,
  },
  lectureCard: {
    marginBottom: 12,
    position: 'relative',
  },
  lectureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  courseCodeBadge: {
    backgroundColor: colors.brand.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  courseCodeText: {
    fontSize: SIZES.sm,
    color: colors.white,
    ...FONTS.semibold,
  },
  processingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.tint.warning,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  processingText: {
    fontSize: SIZES.xs,
    color: colors.brand.warning,
    marginLeft: 4,
    ...FONTS.medium,
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.tint.accent,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  completedText: {
    fontSize: SIZES.xs,
    color: colors.brand.accent,
    marginLeft: 4,
    ...FONTS.medium,
  },
  lectureTopic: {
    fontSize: SIZES.base,
    color: colors.text.primary,
    marginBottom: 2,
    ...FONTS.semibold,
  },
  lectureCourseName: {
    fontSize: SIZES.sm,
    color: colors.text.muted,
    marginBottom: 12,
    ...FONTS.regular,
  },
  lectureFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  lectureDetail: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lectureDetailText: {
    fontSize: SIZES.sm,
    color: colors.text.muted,
    marginLeft: 4,
    ...FONTS.regular,
  },
  favoriteIndicator: {
    position: 'absolute',
    top: 16,
    right: 16,
  },
});
