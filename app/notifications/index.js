import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../services/api';
import { loadNotifications } from '../../services/notifications';

export default function NotificationsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setItems(await loadNotifications());
      await api.post('/notifications/read-all').catch(() => {});
    } catch (err) {
      setError(err.message || 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <Feather name={item.kind === 'greeting' ? 'sun' : 'bell'} size={20} color={colors.brand.primary} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{item.title}</Text>
        {!!item.body && <Text style={styles.body}>{item.body}</Text>}
        <Text style={styles.time}>{new Date(item.created_at).toLocaleString()}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.back}>
          <Feather name="arrow-left" size={22} color={colors.text.primary} />
        </TouchableOpacity>
        <Text style={styles.heading}>Notifications</Text>
        <View style={{ width: 40 }} />
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: SIZES.padding, gap: 10 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListEmptyComponent={
          <Text style={styles.empty}>{error || 'No notifications yet. New materials and reminders will show here.'}</Text>
        }
      />
    </SafeAreaView>
  );
}

const createStyles = (c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background.primary },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SIZES.padding, paddingVertical: 12 },
  back: { width: 40, height: 40, justifyContent: 'center' },
  heading: { fontSize: SIZES.lg, color: c.text.primary, ...FONTS.semibold },
  card: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 12, backgroundColor: c.background.secondary, borderWidth: 1, borderColor: c.border },
  title: { fontSize: SIZES.base, color: c.text.primary, ...FONTS.semibold },
  body: { fontSize: SIZES.sm, color: c.text.secondary, marginTop: 2, ...FONTS.regular },
  time: { fontSize: SIZES.xs, color: c.text.muted, marginTop: 6, ...FONTS.regular },
  empty: { textAlign: 'center', color: c.text.muted, marginTop: 40, ...FONTS.regular },
});
