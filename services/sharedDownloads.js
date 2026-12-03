import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const LOCAL_KEY = 'local_lectures';

async function download(url, to) {
  try {
    const result = await FileSystem.downloadAsync(url, to);
    return result.status === 200 ? result.uri : null;
  } catch {
    return null;
  }
}

/**
 * Downloads a shared lecture's recording, photos and PDF to this phone and adds it to the
 * lectures list. Once it is here it stays, even after the share code expires.
 */
export async function keepSharedLecture(code, resource) {
  const id = `shared_${code}`;
  const dir = `${FileSystem.documentDirectory}shared/${code}/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });

  const audio = resource.audioUrl ? await download(resource.audioUrl, `${dir}recording.m4a`) : null;
  const pdf = resource.pdfUrl ? await download(resource.pdfUrl, `${dir}photos.pdf`) : null;
  const photos = [];
  for (let i = 0; i < (resource.photoUrls || []).length; i++) {
    const uri = await download(resource.photoUrls[i], `${dir}photo-${i}.jpg`);
    if (uri) photos.push({ id: `${id}_${i}`, image_url: uri, order_index: i });
  }

  const lecture = {
    id,
    course_code: resource.courseCode || '',
    course_name: resource.courseName || '',
    topic: resource.topic || 'Shared lecture',
    lecturer: resource.lecturer || 'Unknown',
    date: resource.date || new Date().toISOString(),
    duration: resource.duration || 0,
    status: 'saved',
    is_favorite: false,
    audio_url: audio,
    transcript: resource.transcript || null,
    structured_markdown: null,
    pdf_url: pdf,
    images: photos,
    created_at: resource.date || new Date().toISOString(),
    _shared: true,
  };

  const raw = await AsyncStorage.getItem(LOCAL_KEY);
  const list = raw ? JSON.parse(raw) : [];
  const next = [lecture, ...list.filter((l) => l.id !== id)];
  await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  return lecture;
}
