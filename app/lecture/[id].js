import React, { useState, useEffect, useRef } from 'react';
import PagerView from '../../components/shared/Pager';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  Dimensions,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { Card, ComingSoon } from '../../components/shared';
import ShareLectureSheet from '../../components/sharing/ShareLectureSheet';
import ShareCodeModal from '../../components/sharing/ShareCodeModal';
import PDFViewer from '../../components/viewers/PDFViewer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../../services/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const PHOTO_SIZE = (SCREEN_WIDTH - SIZES.padding * 3 - 8) / 3;

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remainMins = mins % 60;
  return `${hrs}h ${remainMins}m`;
}

const TABS = [
  { id: 'notes', label: 'Notes', icon: 'file-text' },
  { id: 'photos', label: 'Photos', icon: 'image' },
  { id: 'transcript', label: 'Transcript', icon: 'mic' },
  { id: 'ai', label: 'AI Tools', icon: 'cpu' },
];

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
    pdfUrl: item.pdf_url || item.pdfUrl || null,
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

export default function LectureDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [activeTab, setActiveTab] = useState(0);
  const pagerRef = useRef(null);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [lecture, setLecture] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [shareModalData, setShareModalData] = useState(null);

  // Audio player state (player is released automatically on unmount)
  const player = useAudioPlayer(null);
  const playerStatus = useAudioPlayerStatus(player);
  const [audioLoaded, setAudioLoaded] = useState(false);
  const isPlaying = playerStatus.playing;
  const audioLoading = audioLoaded && !playerStatus.isLoaded;
  const playbackPosition = (playerStatus.currentTime || 0) * 1000;
  const playbackDuration = (playerStatus.duration || 0) * 1000;

  useEffect(() => {
    fetchLecture();
  }, [id]);

  useEffect(() => {
    if (playerStatus.didJustFinish) {
      player.seekTo(0).catch(() => {});
    }
  }, [playerStatus.didJustFinish]);

  const fetchLecture = async () => {
    try {
      setLoading(true);

      // Lectures recorded on this device live in AsyncStorage
      const localJson = await AsyncStorage.getItem('local_lectures');
      const localLectures = localJson ? JSON.parse(localJson) : [];
      const localFound = localLectures.find((l) => l.id === id);
      if (localFound) {
        setLecture(mapLecture({ ...localFound, audio_url: localFound.audio_url }));
        return;
      }

      // Otherwise load it from the account
      const res = await api.getLecture(id);
      setLecture(mapLecture(res.data));
    } catch (err) {
      console.error('Failed to load lecture:', err);
      setLecture(null);
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async (shareData) => {
    // Share codes look the lecture up in the database, so device-only recordings can't be shared yet
    if (lecture?.id?.startsWith('local_')) {
      Alert.alert('Not available yet', 'This lecture is only on this device. Sharing will work once lectures sync to your account.');
      setShowShareSheet(false);
      return;
    }
    try {
      const res = await api.createShareCode({
        code_type: 'lecture',
        resource_id: lecture.id,
        resource_metadata: { title: lecture.topic, course_code: lecture.courseCode },
        expires_in_hours: shareData.expiryDays * 24,
        max_uses: 50,
      });
      const { code, expiresAt } = res.data;
      setShareModalData({ code, link: `vectra://sharing/preview?code=${code}`, expiresAt: expiresAt || null });
      setShowShareSheet(false);
    } catch (err) {
      console.error('Share failed:', err);
      Alert.alert('Share Failed', err.message || 'Could not generate share link. Please try again.');
    }
  };

  // Audio playback functions
  const loadAndPlayAudio = async () => {
    if (!lecture?.audioUrl) return;
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        shouldPlayInBackground: true,
      });

      player.replace({ uri: lecture.audioUrl });
      player.play();
      setAudioLoaded(true);
    } catch (err) {
      console.error('Failed to load audio:', err);
      Alert.alert('Playback Error', 'Could not load the audio recording.');
    }
  };

  const togglePlayPause = async () => {
    if (!audioLoaded) {
      await loadAndPlayAudio();
      return;
    }
    try {
      if (player.playing) {
        player.pause();
      } else {
        if (player.currentTime >= (player.duration || 0) - 0.1) {
          await player.seekTo(0);
        }
        player.play();
      }
    } catch (err) {
      console.error('Playback toggle failed:', err);
    }
  };

  const seekRelative = async (ms) => {
    if (!audioLoaded) return;
    try {
      const newPos = Math.max(0, Math.min(player.currentTime + ms / 1000, player.duration || 0));
      await player.seekTo(newPos);
    } catch (err) {
      console.error('Seek failed:', err);
    }
  };

  const formatTime = (ms) => {
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  const progressPercent = playbackDuration > 0
    ? (playbackPosition / playbackDuration) * 100
    : 0;

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brand.secondary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!lecture) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.notFound}>Lecture not found</Text>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.goBack}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const photos = lecture.photos || [];

  const openPhotoViewer = (photo) => {
    setSelectedPhoto(photo);
    setPhotoViewerVisible(true);
  };

  const renderNotesTab = () => (
    <ScrollView contentContainerStyle={styles.tabContent} showsVerticalScrollIndicator={false}>
      <ComingSoon
        icon="file-text"
        title="Notes coming soon"
        message="Structured notes will be made from your lecture once transcription is ready."
      />
    </ScrollView>
  );

  const renderPhotosTab = () => (
    <View style={styles.photosContainer}>
      {lecture.pdfUrl ? (
        <TouchableOpacity
          onPress={() => setPdfOpen(true)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14, marginBottom: 12, borderRadius: 12, backgroundColor: colors.background.secondary, borderWidth: 1, borderColor: colors.border }}
        >
          <Feather name="file-text" size={20} color={colors.brand.primary} />
          <Text style={{ color: colors.text.primary, ...FONTS.semibold, fontSize: SIZES.sm }}>Open scanned PDF of the photos</Text>
        </TouchableOpacity>
      ) : null}
      {photos.length > 0 ? (
        <FlatList
          data={photos}
          numColumns={3}
          keyExtractor={(item, index) => `photo-${index}`}
          contentContainerStyle={styles.photoGrid}
          renderItem={({ item, index }) => (
            <TouchableOpacity
              style={styles.photoThumbnail}
              onPress={() => openPhotoViewer(item)}
              activeOpacity={0.8}
            >
              <Image source={{ uri: item.uri }} style={styles.photoImage} />
              {item.timestamp != null && (
                <View style={styles.photoTimestamp}>
                  <Text style={styles.photoTimestampText}>{item.timestamp}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
        />
      ) : (
        <View style={styles.emptyPhotos}>
          <View style={styles.emptyIcon}>
            <Feather name="image" size={32} color={colors.text.muted} />
          </View>
          <Text style={styles.emptyTitle}>No photos captured</Text>
          <Text style={styles.emptyText}>
            Photos taken during the lecture recording will appear here.
          </Text>
        </View>
      )}
    </View>
  );

  const renderTranscriptTab = () => (
    <ScrollView contentContainerStyle={styles.tabContent} showsVerticalScrollIndicator={false}>
      <ComingSoon
        icon="mic"
        title="Transcription coming soon"
        message="Your recording is saved and you can listen to it any time. Transcripts will appear here when this feature is ready."
      />
    </ScrollView>
  );

  const renderAIToolsTab = () => (
    <ScrollView contentContainerStyle={styles.tabContent} showsVerticalScrollIndicator={false}>
      <ComingSoon
        icon="cpu"
        title="AI tools coming soon"
        message="Recaps, explanations, quizzes and flashcards for your lectures are on the way."
      />
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={22} color={colors.text.primary} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>{lecture.courseCode}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={styles.aiBtn}
              onPress={() => setShowShareSheet(true)}
            >
              <Feather name="share-2" size={20} color={colors.brand.secondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Lecture Info */}
        <View style={styles.infoSection}>
          <Text style={styles.topic}>{lecture.topic}</Text>
          <Text style={styles.courseName}>{lecture.courseName}</Text>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Feather name="user" size={14} color={colors.text.muted} />
              <Text style={styles.metaText}>{lecture.lecturer}</Text>
            </View>
            <View style={styles.metaItem}>
              <Feather name="clock" size={14} color={colors.text.muted} />
              <Text style={styles.metaText}>{formatDuration(lecture.duration)}</Text>
            </View>
            <View style={styles.metaItem}>
              <Feather name="calendar" size={14} color={colors.text.muted} />
              <Text style={styles.metaText}>{lecture.date}</Text>
            </View>
          </View>
        </View>

        {/* Audio Player */}
        {lecture.audioUrl && (
          <View style={styles.audioPlayer}>
            <TouchableOpacity
              style={styles.audioSeekBtn}
              onPress={() => seekRelative(-15000)}
              disabled={!audioLoaded}
            >
              <Feather name="rewind" size={18} color={audioLoaded ? colors.text.primary : colors.text.muted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.audioPlayBtn}
              onPress={togglePlayPause}
              disabled={audioLoading}
              activeOpacity={0.7}
            >
              {audioLoading ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Feather name={isPlaying ? 'pause' : 'play'} size={22} color={colors.white} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.audioSeekBtn}
              onPress={() => seekRelative(15000)}
              disabled={!audioLoaded}
            >
              <Feather name="fast-forward" size={18} color={audioLoaded ? colors.text.primary : colors.text.muted} />
            </TouchableOpacity>

            <View style={styles.audioProgressArea}>
              <View style={styles.audioProgressBar}>
                <View style={[styles.audioProgressFill, { width: `${progressPercent}%` }]} />
              </View>
              <View style={styles.audioTimeRow}>
                <Text style={styles.audioTime}>{formatTime(playbackPosition)}</Text>
                <Text style={styles.audioTime}>{playbackDuration > 0 ? formatTime(playbackDuration) : '--:--'}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Tabs */}
        <View style={styles.tabBar}>
          {TABS.map((tab, index) => (
            <TouchableOpacity
              key={tab.id}
              style={[styles.tab, activeTab === index && styles.tabActive]}
              onPress={() => {
                setActiveTab(index);
                pagerRef.current?.setPage(index);
              }}
            >
              <Feather
                name={tab.icon}
                size={16}
                color={activeTab === index ? colors.brand.secondary : colors.text.muted}
              />
              <Text style={[styles.tabLabel, activeTab === index && styles.tabLabelActive]}>
                {tab.label}
              </Text>
              {index === 1 && photos.length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{photos.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab Content — swipeable */}
        <PagerView
          ref={pagerRef}
          style={styles.tabContentWrapper}
          initialPage={0}
          onPageSelected={(e) => setActiveTab(e.nativeEvent.position)}
        >
          <View key="0" style={{ flex: 1 }}>{renderNotesTab()}</View>
          <View key="1" style={{ flex: 1 }}>{renderPhotosTab()}</View>
          <View key="2" style={{ flex: 1 }}>{renderTranscriptTab()}</View>
          <View key="3" style={{ flex: 1 }}>{renderAIToolsTab()}</View>
        </PagerView>

        {/* Share Sheet */}
        <ShareLectureSheet
          visible={showShareSheet}
          onClose={() => setShowShareSheet(false)}
          lecture={lecture}
          onShare={handleShare}
        />

        {/* Share Code + Link Modal */}
        <ShareCodeModal
          visible={!!shareModalData}
          onClose={() => setShareModalData(null)}
          shareCode={shareModalData?.code}
          shareLink={shareModalData?.link}
          expiryDate={shareModalData?.expiresAt}
        />

        <PDFViewer visible={pdfOpen} url={lecture.pdfUrl} title={lecture.topic} protect onClose={() => setPdfOpen(false)} />

        {/* Photo Viewer Modal */}
        <Modal
          visible={photoViewerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setPhotoViewerVisible(false)}
        >
          <View style={styles.photoViewerOverlay}>
            <TouchableOpacity
              style={styles.photoViewerClose}
              onPress={() => setPhotoViewerVisible(false)}
            >
              <Feather name="x" size={24} color={colors.white} />
            </TouchableOpacity>
            {selectedPhoto && (
              <Image
                source={{ uri: selectedPhoto.uri }}
                style={styles.photoViewerImage}
                resizeMode="contain"
              />
            )}
            {selectedPhoto && selectedPhoto.timestamp != null && (
              <View style={styles.photoViewerInfo}>
                <Text style={styles.photoViewerTimestamp}>
                  Captured at {selectedPhoto.timestamp}
                </Text>
              </View>
            )}
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

function AIActionButton({ icon, label, description, onPress }) {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  return (
    <TouchableOpacity style={styles.aiActionBtn} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.aiActionIcon}>
        <Feather name={icon} size={20} color={colors.brand.secondary} />
      </View>
      <View style={styles.aiActionText}>
        <Text style={styles.aiActionLabel}>{label}</Text>
        <Text style={styles.aiActionDesc}>{description}</Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.text.muted} />
    </TouchableOpacity>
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
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notFound: {
    fontSize: SIZES.lg,
    color: colors.text.primary,
    ...FONTS.semibold,
  },
  goBack: {
    fontSize: SIZES.md,
    color: colors.brand.secondary,
    marginTop: 12,
    ...FONTS.medium,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIZES.padding,
    paddingTop: 8,
    paddingBottom: 16,
    backgroundColor: colors.background.secondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.background.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: SIZES.lg,
    color: colors.text.primary,
    ...FONTS.bold,
  },
  aiBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.tint.secondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoSection: {
    padding: SIZES.padding * 1.5,
    backgroundColor: colors.background.secondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topic: {
    fontSize: SIZES.xl,
    color: colors.text.primary,
    marginBottom: 4,
    ...FONTS.bold,
  },
  courseName: {
    fontSize: SIZES.md,
    color: colors.text.muted,
    marginBottom: 16,
    ...FONTS.regular,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    fontSize: SIZES.sm,
    color: colors.text.muted,
    marginLeft: 6,
    ...FONTS.regular,
  },
  audioPlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.secondary,
    paddingHorizontal: SIZES.padding,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  audioPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brand.secondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  audioSeekBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.background.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  audioProgressArea: {
    flex: 1,
  },
  audioProgressBar: {
    height: 4,
    backgroundColor: colors.background.tertiary,
    borderRadius: 2,
    overflow: 'hidden',
  },
  audioProgressFill: {
    height: '100%',
    backgroundColor: colors.brand.secondary,
    borderRadius: 2,
  },
  audioTimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  audioTime: {
    fontSize: 11,
    color: colors.text.muted,
    ...FONTS.regular,
    fontVariant: ['tabular-nums'],
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.background.secondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: SIZES.padding,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: colors.brand.secondary,
  },
  tabLabel: {
    fontSize: SIZES.sm,
    color: colors.text.muted,
    ...FONTS.medium,
  },
  tabLabelActive: {
    color: colors.brand.secondary,
  },
  tabBadge: {
    backgroundColor: colors.brand.secondary,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 4,
  },
  tabBadgeText: {
    fontSize: 10,
    color: colors.background.primary,
    ...FONTS.semibold,
  },
  tabContentWrapper: {
    flex: 1,
  },
  tabContent: {
    padding: SIZES.padding * 1.5,
    paddingBottom: 40,
  },
  processingCard: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  processingTitle: {
    fontSize: SIZES.lg,
    color: colors.text.primary,
    marginTop: 12,
    ...FONTS.semibold,
  },
  processingText: {
    fontSize: SIZES.md,
    color: colors.text.muted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
    ...FONTS.regular,
  },
  notesCard: {
    backgroundColor: colors.background.tertiary,
  },
  notesContent: {
    fontSize: SIZES.md,
    color: colors.text.primary,
    lineHeight: 22,
    ...FONTS.regular,
  },
  transcriptText: {
    fontSize: SIZES.md,
    color: colors.text.secondary,
    lineHeight: 22,
    fontStyle: 'italic',
    ...FONTS.regular,
  },
  photosContainer: {
    flex: 1,
  },
  photoGrid: {
    padding: SIZES.padding * 1.5,
    gap: 4,
  },
  photoThumbnail: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: 8,
    marginRight: 4,
    marginBottom: 4,
    overflow: 'hidden',
    backgroundColor: colors.background.tertiary,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  photoTimestamp: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.overlay,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  photoTimestampText: {
    fontSize: 10,
    color: colors.white,
    ...FONTS.medium,
  },
  emptyPhotos: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SIZES.padding * 2,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.background.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: SIZES.lg,
    color: colors.text.primary,
    marginBottom: 8,
    ...FONTS.semibold,
  },
  emptyText: {
    fontSize: SIZES.md,
    color: colors.text.muted,
    textAlign: 'center',
    lineHeight: 20,
    ...FONTS.regular,
  },
  aiActions: {
    gap: 12,
  },
  aiActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.secondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: SIZES.radius,
    padding: 16,
  },
  aiActionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.tint.secondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  aiActionText: {
    flex: 1,
  },
  aiActionLabel: {
    fontSize: SIZES.base,
    color: colors.text.primary,
    ...FONTS.semibold,
  },
  aiActionDesc: {
    fontSize: SIZES.sm,
    color: colors.text.muted,
    marginTop: 2,
    ...FONTS.regular,
  },
  photoViewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoViewerClose: {
    position: 'absolute',
    top: 50,
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  photoViewerImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_WIDTH,
  },
  photoViewerInfo: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  photoViewerTimestamp: {
    fontSize: SIZES.md,
    color: colors.white,
    ...FONTS.medium,
  },
});
