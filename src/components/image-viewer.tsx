import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type GestureResponderEvent,
  Image,
  type LayoutChangeEvent,
  Modal,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, spacing } from '@/lib/theme';
import { Button } from './button';
import { StateView } from './state-view';
import { initialView, MAX_SCALE, MIN_SCALE, moveView, type Point, SCALE_STEP, type Size, zoomBy } from './zoom-logic';

interface ImageViewerProps {
  /** null = đóng. */
  url: string | null;
  onClose: () => void;
  /** Ảnh lỗi: tải lại để lấy link mới. */
  onRetry: () => void;
}

/** Xem một ảnh kín màn: phóng to bằng hai ngón hoặc nút +/−, kéo khi đã phóng to. */
export function ImageViewer({ url, onClose, onRetry }: ImageViewerProps) {
  return (
    <Modal visible={url !== null} animationType="fade" onRequestClose={onClose}>
      {/* Mỗi ảnh bắt đầu lại từ cỡ vừa khung */}
      {url !== null ? <Viewer key={url} url={url} onClose={onClose} onRetry={onRetry} /> : null}
    </Modal>
  );
}

const points = (event: GestureResponderEvent): Point[] =>
  event.nativeEvent.touches.slice(0, 2).map((touch) => ({ x: touch.pageX, y: touch.pageY }));

function Viewer({ url, onClose, onRetry }: ImageViewerProps & { url: string }) {
  const { t } = useTranslation();
  const [view, setView] = useState(initialView);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [failed, setFailed] = useState(false);
  const last = useRef<Point[]>([]);

  const measure = ({ nativeEvent }: LayoutChangeEvent) => setSize(nativeEvent.layout);
  const move = (event: GestureResponderEvent) => {
    const previous = last.current;
    const current = points(event);
    last.current = current;
    setView((value) => moveView(value, previous, current, size));
  };

  return (
    <SafeAreaView style={styles.screen}>
      {failed ? (
        <StateView message={t('images.broken')} action={{ label: t('images.reload'), onPress: onRetry }} />
      ) : (
        <View
          style={styles.stage}
          onLayout={measure}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(event) => {
            last.current = points(event);
          }}
          onResponderMove={move}>
          <Image
            source={{ uri: url }}
            resizeMode="contain"
            onError={() => setFailed(true)}
            style={[styles.image, { transform: [{ translateX: view.x }, { translateY: view.y }, { scale: view.scale }] }]}
          />
        </View>
      )}
      <View style={styles.bar}>
        <View style={styles.zoom}>
          <Button
            title="−"
            accessibilityLabel={t('images.zoomOut')}
            variant="outline"
            disabled={failed || view.scale <= MIN_SCALE}
            onPress={() => setView((value) => zoomBy(value, -SCALE_STEP, size))}
          />
        </View>
        <View style={styles.zoom}>
          <Button
            title="+"
            accessibilityLabel={t('images.zoomIn')}
            variant="outline"
            disabled={failed || view.scale >= MAX_SCALE}
            onPress={() => setView((value) => zoomBy(value, SCALE_STEP, size))}
          />
        </View>
        <View style={styles.close}>
          <Button title={t('images.close')} onPress={onClose} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  // Ảnh đã phóng to không đè lên thanh nút
  stage: { flex: 1, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  bar: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  zoom: { width: 64 },
  close: { flex: 1 },
});
