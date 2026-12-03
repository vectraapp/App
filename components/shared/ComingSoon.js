import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';

/** Placeholder for features that are not switched on yet. */
export default function ComingSoon({ icon = 'clock', title = 'Coming soon', message = '' }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background.secondary, borderColor: colors.border }]}>
      <View style={[styles.iconBox, { backgroundColor: colors.tint.primary }]}>
        <Feather name={icon} size={22} color={colors.brand.primary} />
      </View>
      <Text style={[styles.title, { color: colors.text.primary }]}>{title}</Text>
      {!!message && <Text style={[styles.message, { color: colors.text.secondary }]}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    padding: SIZES.padding * 1.5,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  iconBox: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: SIZES.lg, ...FONTS.semibold, textAlign: 'center' },
  message: { fontSize: SIZES.sm, textAlign: 'center', lineHeight: 20, ...FONTS.regular },
});
