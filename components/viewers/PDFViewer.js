import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity,
  ActivityIndicator, StyleSheet, BackHandler,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { Feather } from '@expo/vector-icons';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import useScreenProtection from './useScreenProtection';
import { startStudy, finishStudy } from '../../services/study';

// pdf.js renders each page to a <canvas>. There is no toolbar, download
// button or text layer, so the file can't be saved or copied from the viewer.
const PDFJS_VERSION = '3.11.174';
const PDFJS_CDN = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}`;

/**
 * Remote PDFs are fetched inside the WebView and never written to disk.
 * Local PDFs (picked from the device) are read as base64 and passed in.
 */
async function resolveSource(uri) {
  const isLocal = uri.startsWith('file://') || uri.startsWith('content://');
  if (!isLocal) return { url: uri };

  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return { base64 };
}

/** Builds the page that renders the PDF. Config is embedded as JSON. */
function buildHtml(config) {
  const json = JSON.stringify(config).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=4,user-scalable=yes">
  <style>
    html, body { margin:0; padding:0; background:#525659; }
    body { -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; }
    canvas { display:block; margin:0 auto 8px; background:#fff; }
    #msg { color:#fff; font-family:sans-serif; text-align:center; padding:24px; }
  </style>
</head>
<body>
  <div id="pages"></div>
  <div id="msg">Loading…</div>
  <script src="${PDFJS_CDN}/pdf.min.js"></script>
  <script src="${PDFJS_CDN}/pdf.worker.min.js"></script>
  <script>
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    function post(type, data) {
      // Inside the phone app this is the WebView bridge. In a browser iframe there is none.
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, data: data }));
    }
    (async function () {
      try {
        var CONFIG = ${json};
        var source = CONFIG.url
          ? { url: CONFIG.url }
          : { data: Uint8Array.from(atob(CONFIG.base64), function (c) { return c.charCodeAt(0); }) };

        var pdf = await window.pdfjsLib.getDocument(source).promise;
        var container = document.getElementById('pages');
        var width = window.innerWidth;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (var n = 1; n <= pdf.numPages; n++) {
          var page = await pdf.getPage(n);
          var base = page.getViewport({ scale: 1 });
          var viewport = page.getViewport({ scale: (width / base.width) * dpr });
          var canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.style.width = width + 'px';
          canvas.style.height = (base.height * width / base.width) + 'px';
          container.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
        }

        document.getElementById('msg').remove();
        post('loaded', { pages: pdf.numPages });
      } catch (err) {
        post('error', String((err && err.message) || err));
      }
    })();
  </script>
</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * In-app PDF viewer.
 * `protect` blocks screenshots while the viewer is open. Use it for past questions.
 */
export default function PDFViewer({ url, title, visible, onClose, protect = false, studyCourse, studyKey }) {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [html, setHtml] = useState(null);

  useScreenProtection(protect && visible, 'pdf-viewer');

  // Time spent with the paper open counts as study (see services/study.js)
  useEffect(() => {
    if (!visible) return;
    const startedAt = startStudy();
    return () => { finishStudy(startedAt, studyCourse, studyKey || url); };
  }, [visible]);

  useEffect(() => {
    if (!visible || !url) return;

    let cancelled = false;
    setLoading(true);
    setError(false);
    setHtml(null);

    resolveSource(url)
      .then((source) => {
        if (!cancelled) setHtml(buildHtml(source));
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
          setError(true);
        }
      });

    return () => { cancelled = true; };
  }, [url, visible]);

  const handleMessage = (event) => {
    try {
      const { type } = JSON.parse(event.nativeEvent.data);
      if (type === 'loaded') setLoading(false);
      if (type === 'error') {
        setLoading(false);
        setError(true);
      }
    } catch {
      // ignore malformed messages
    }
  };

  // Android back button closes the viewer
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, onClose]);

  const handleRetry = () => {
    setError(false);
    setLoading(true);
    setHtml(null);
    resolveSource(url)
      .then((source) => setHtml(buildHtml(source)))
      .catch(() => {
        setLoading(false);
        setError(true);
      });
  };

  // Drawn as an overlay, not a Modal. A Modal can run in its own window, which
  // would miss the screenshot protection set on the screen underneath.
  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background.primary }]}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.background.secondary, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Feather name="x" size={22} color={colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>
            {title || 'Document'}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Error state */}
        {error && (
          <View style={styles.errorContainer}>
            <Feather name="alert-circle" size={48} color={colors.brand.error} />
            <Text style={styles.errorTitle}>Could Not Load PDF</Text>
            <Text style={styles.errorText}>
              The document could not be displayed. Check your connection and try again.
            </Text>
            <TouchableOpacity style={styles.retryBtn} onPress={handleRetry}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Loading overlay */}
        {loading && !error && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.brand.secondary} />
            <Text style={[styles.loadingText, { color: colors.text.secondary }]}>
              Loading document…
            </Text>
          </View>
        )}

        {/* Renderer. Only the initial page load is allowed, so links can't open outside the app. */}
        {html && !error && Platform.OS === 'web' && (
          <iframe
            title={title || 'Document'}
            srcDoc={html}
            onLoad={() => setLoading(false)}
            style={{ flex: 1, width: '100%', height: '100%', border: 0, backgroundColor: '#525659' }}
          />
        )}

        {html && !error && Platform.OS !== 'web' && (
          <WebView
            source={{ html }}
            style={[styles.webView, loading && { opacity: 0 }]}
            onMessage={handleMessage}
            javaScriptEnabled
            originWhitelist={['*']}
            onShouldStartLoadWithRequest={(req) => req.url.startsWith('about:') || req.url.startsWith('data:')}
            setSupportMultipleWindows={false}
            allowsLinkPreview={false}
            onFileDownload={() => {}}
            onError={() => { setLoading(false); setError(true); }}
            onHttpError={() => { setLoading(false); setError(true); }}
          />
        )}
      </SafeAreaView>
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    elevation: 100,
  },
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIZES.padding,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.background.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    flex: 1,
    fontSize: SIZES.base,
    color: colors.text.primary,
    textAlign: 'center',
    marginHorizontal: 12,
    ...FONTS.semibold,
  },
  webView: {
    flex: 1,
    backgroundColor: '#525659',
  },
  loadingContainer: {
    position: 'absolute',
    top: 80,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.primary,
    zIndex: 10,
  },
  loadingText: {
    marginTop: 12,
    fontSize: SIZES.sm,
    ...FONTS.regular,
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SIZES.padding * 2,
  },
  errorTitle: {
    fontSize: SIZES.lg,
    color: colors.text.primary,
    marginTop: 16,
    marginBottom: 8,
    ...FONTS.semibold,
  },
  errorText: {
    fontSize: SIZES.sm,
    color: colors.text.muted,
    textAlign: 'center',
    lineHeight: 20,
    ...FONTS.regular,
  },
  retryBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: colors.brand.secondary,
    borderRadius: SIZES.radius,
  },
  retryText: {
    fontSize: SIZES.base,
    color: colors.background.primary,
    ...FONTS.semibold,
  },
});
