import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Image, Platform } from 'react-native';
import ImageView from 'react-native-image-viewing';
import { Feather } from '@expo/vector-icons';

export default function VectraImageViewer({ images, initialIndex = 0, visible, onClose }) {
  // images = array of URL strings
  const imageObjects = (images || []).map(url => ({ uri: url }));

  // The gesture viewer does not run in the browser, so show a simple full-screen image there
  if (Platform.OS === 'web') {
    const current = images?.[initialIndex] || images?.[0];
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.webOverlay}>
          <TouchableOpacity onPress={onClose} style={styles.webClose}>
            <Feather name="x" size={24} color="white" />
          </TouchableOpacity>
          {current ? <Image source={{ uri: current }} style={styles.webImage} resizeMode="contain" /> : null}
        </View>
      </Modal>
    );
  }

  return (
    <ImageView
      images={imageObjects}
      imageIndex={initialIndex}
      visible={visible}
      onRequestClose={onClose}
      swipeToCloseEnabled={true}
      doubleTapToZoomEnabled={true}
      FooterComponent={({ imageIndex }) => (
        <View style={styles.footer}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Feather name="x" size={20} color="white" />
          </TouchableOpacity>
          <Text style={styles.counter}>
            {imageIndex + 1} / {images.length}
          </Text>
          <View style={{ width: 44 }} />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  webOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
  webClose: { position: 'absolute', top: 20, right: 20, padding: 8, zIndex: 2 },
  webImage: { width: '100%', height: '90%' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  closeBtn: { padding: 8 },
  counter: { color: 'white', fontSize: 16, fontWeight: '600' },
});
