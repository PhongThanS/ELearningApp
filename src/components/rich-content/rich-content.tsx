import { memo, useMemo } from 'react';
import { Linking, PixelRatio, Platform, StyleSheet, Text, type TextStyle, View } from 'react-native';
import { EnrichedMarkdownText, type MarkdownStyle, type Md4cFlags } from 'react-native-enriched-markdown';

import { i18n } from '@/lib/i18n';
import { colors, typography } from '@/lib/theme';
import { type LongMathMode, normalizeContent } from './normalize';

export interface RichContentProps {
  content: string;
  format?: 'MARKDOWN' | 'PLAIN';
  media?: Record<string, string> | null;
  origin?: string | null;
  imageHeaders?: Record<string, string>;
  longMath?: LongMathMode;
  /** Width available to this content, in dp. */
  width: number;
  onLatexError?: (source: string, message: string) => void;
  onImagePress?: (url: string) => void;
}

/** Android 7 and 8.x draw block math blank (react-native-enriched-markdown#1413). */
export const blockMathBroken = Platform.OS === 'android' && Number(Platform.Version) < 28;

const fontSize = typography.body.fontSize;
/** Average glyph width relative to the font size. */
const GLYPH_WIDTH = 0.5;

/** Glyphs that fit on one line of `width` dp, at the font scale chosen in the phone settings. */
export const maxCharsFor = (width: number) =>
  Math.max(12, Math.floor(width / (fontSize * PixelRatio.getFontScale() * GLYPH_WIDTH)));

const flags: Md4cFlags = { latexMath: true, admonitions: false };

const markdownStyle: MarkdownStyle = {
  paragraph: { fontSize, lineHeight: typography.body.lineHeight, color: colors.text, marginTop: 0, marginBottom: 8 },
  math: { fontSize: fontSize + 1, color: colors.text, marginTop: 4, marginBottom: 8, textAlign: 'center' },
  inlineMath: { color: colors.text },
  table: { fontSize: fontSize - 1, color: colors.text, borderColor: colors.borderStrong, borderWidth: 1 },
  image: { resizeMode: 'contain', maxHeight: 320 },
};

function openLink({ url }: { url: string }) {
  if (/^https?:\/\//i.test(url)) {
    void Linking.openURL(url);
  }
}

/** The only component that draws question content. `memo`: parsing and typesetting are costly on weak phones. */
export const RichContent = memo(function RichContent({
  content,
  format = 'MARKDOWN',
  media,
  origin,
  imageHeaders,
  longMath,
  width,
  onLatexError,
  onImagePress,
}: RichContentProps) {
  const markdown = useMemo(
    () =>
      format === 'PLAIN'
        ? content
        : normalizeContent(content, {
            media,
            origin,
            longMath,
            maxChars: maxCharsFor(width),
            blockAsInline: blockMathBroken,
            missingImage: i18n.t('common.missingImage'),
          }).markdown,
    [content, format, media, origin, longMath, width],
  );

  if (format === 'PLAIN') {
    return <Text style={styles.plain}>{markdown}</Text>;
  }
  return (
    <View style={styles.container}>
      <EnrichedMarkdownText
        markdown={markdown}
        flavor="github"
        md4cFlags={flags}
        markdownStyle={markdownStyle}
        imageRequestHeaders={imageHeaders}
        selectable={false}
        enableBlockContextMenu={false}
        enableLinkPreview={false}
        onLinkPress={openLink}
        onImagePress={onImagePress && (({ url }) => onImagePress(url))}
        onLatexError={onLatexError && (({ source, message }) => onLatexError(source, message ?? ''))}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch' },
  plain: { ...(typography.body as TextStyle), color: colors.text },
});
