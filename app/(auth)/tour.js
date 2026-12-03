import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import useAuthStore from '../../store/authStore';
import { markTourDone } from '../../services/tour';

// The main things to know, in the order a new student meets them
const SLIDES = [
  {
    icon: 'book-open',
    title: 'Your courses',
    text: 'You see the courses for your department and part. Tap a course to find its past questions and materials.',
  },
  {
    icon: 'file-text',
    title: 'Past questions',
    text: 'Tap a paper to open it. Papers are checked by an admin before everyone can see them.',
  },
  {
    icon: 'mic',
    title: 'Lectures',
    text: 'Record a lecture and add photos of the board. The photos become one PDF. Your recordings are saved to your account, so you can listen back any time.',
  },
  {
    icon: 'share-2',
    title: 'Share with classmates',
    text: 'Share a lecture with a code. Your classmate can download the recording, photos and PDF and keep them on their phone.',
  },
  {
    icon: 'trending-up',
    title: 'Track your GPA',
    text: 'On your profile, set a goal for the semester, enter your grades at the end, and see your CGPA grow.',
  },
];

export default function TourScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const styles = createStyles(colors);
  const [index, setIndex] = useState(0);
  const [pageWidth, setPageWidth] = useState(0);
  const last = index === SLIDES.length - 1;

  const finish = async () => {
    await markTourDone(user?.id);
    router.replace('/(tabs)/my-courses');
  };

  // Swiping left and right moves between the screens
  const onScrollEnd = (e) => {
    if (!pageWidth) return;
    setIndex(Math.round(e.nativeEvent.contentOffset.x / pageWidth));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <TouchableOpacity onPress={finish} hitSlop={10} disabled={last}>
          <Text style={[styles.skip, last && { opacity: 0 }]}>Skip</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}
        style={{ flex: 1 }}
      >
        {SLIDES.map((slide) => (
          <View key={slide.title} style={[styles.body, { width: pageWidth || '100%' }]}>
            <View style={styles.iconCircle}>
              <Feather name={slide.icon} size={40} color={colors.brand.primary} />
            </View>
            <Text style={styles.title}>{slide.title}</Text>
            <Text style={styles.text}>{slide.text}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {SLIDES.map((s, i) => (
          <View key={s.title} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>

      {last ? (
        <TouchableOpacity onPress={finish} style={styles.primary}>
          <Text style={styles.primaryText}>Get started</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.hint}>Swipe to continue</Text>
      )}
    </SafeAreaView>
  );
}

const createStyles = (c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background.primary, padding: SIZES.padding * 1.5 },
  top: { alignItems: 'flex-end' },
  skip: { color: c.text.muted, fontSize: SIZES.sm, ...FONTS.medium },
  body: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, paddingHorizontal: SIZES.padding },
  iconCircle: { width: 92, height: 92, borderRadius: 46, backgroundColor: c.background.secondary, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: SIZES.xl, color: c.text.primary, textAlign: 'center', ...FONTS.bold },
  text: { fontSize: SIZES.base, color: c.text.secondary, textAlign: 'center', lineHeight: 22, ...FONTS.regular },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 24 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.border },
  dotActive: { backgroundColor: c.brand.primary, width: 20 },
  hint: { textAlign: 'center', color: c.text.muted, fontSize: SIZES.sm, ...FONTS.regular },
  primary: { paddingVertical: 14, borderRadius: 12, backgroundColor: c.brand.primary, alignItems: 'center' },
  primaryText: { color: '#fff', ...FONTS.semibold },
});
