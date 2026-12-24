/**
 * Uygulamanın tek onay / bilgi penceresi. Kök layout'ta bir kez çizilir.
 */

import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../../context';
import {
  DialogButton,
  DialogTone,
  getDismissButton,
  pressDialogButton,
  useDialogStore,
} from '../../stores/dialogStore';
import { PressableScale } from './PressableScale';

const TONE_COLOR: Record<DialogTone, string> = {
  info: '#3B82F6',
  success: '#10B981',
  danger: '#EF4444',
};

function ToneIcon({ tone }: { tone: DialogTone }) {
  const color = { backgroundColor: TONE_COLOR[tone] };

  if (tone === 'success') {
    return (
      <View style={styles.checkIcon}>
        <View style={[styles.checkShort, color]} />
        <View style={[styles.checkLong, color]} />
      </View>
    );
  }
  // Tehlike: ünlem. Bilgi: ters ünlem ("i").
  return (
    <View style={[styles.markIcon, tone === 'info' && styles.markIconFlipped]}>
      <View style={[styles.markLine, color]} />
      <View style={[styles.markDot, color]} />
    </View>
  );
}

export function DialogHost() {
  const { colors } = useTheme();
  const { fontScale, height } = useWindowDimensions();
  const dialog = useDialogStore((state) => state.queue[0]);

  // Pencere her istekte yeniden açılır; böylece açık bir alt sayfanın üstünde kalır.
  if (!dialog) return null;

  const { id, title, message, buttons, tone } = dialog;
  // Üç seçenek, uzun etiket ya da büyük yazı yan yana sığmaz.
  const stacked =
    buttons.length > 2 || fontScale > 1.15 || buttons.some((b) => b.text.length > 12);
  // Yan yanayken "Vazgeç" solda, alt alta dizilirken en altta durur.
  const rank = (b: DialogButton) => (b.style === 'cancel' ? (stacked ? 1 : -1) : 0);
  const ordered = [...buttons].sort((a, b) => rank(a) - rank(b));

  return (
    <Modal
      key={id}
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        const dismiss = getDismissButton(buttons);
        if (dismiss || buttons.length > 1) pressDialogButton(id, dismiss);
      }}
    >
      <View style={styles.overlay}>
        <View
          accessibilityViewIsModal
          style={[styles.card, { backgroundColor: colors.surface, maxHeight: height * 0.85 }]}
        >
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            // Büyük yazıda metin kayıyorsa bu görünsün.
            persistentScrollbar
            bounces={false}
          >
            <View style={[styles.iconCircle, { backgroundColor: `${TONE_COLOR[tone]}20` }]}>
              <ToneIcon tone={tone} />
            </View>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            {message ? (
              <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>
            ) : null}
          </ScrollView>

          <View style={[styles.actions, stacked && styles.actionsStacked]}>
            {ordered.map((button) => {
              const isCancel = button.style === 'cancel';
              const background = isCancel
                ? colors.surfaceSecondary
                : button.style === 'destructive'
                  ? TONE_COLOR.danger
                  : TONE_COLOR.info;
              return (
                <PressableScale
                  key={button.text}
                  style={[
                    styles.button,
                    !stacked && styles.buttonInline,
                    { backgroundColor: background },
                  ]}
                  onPress={() => pressDialogButton(id, button)}
                  borderRadius={12}
                  pressedScale={0.98}
                  rippleColor={isCancel ? undefined : 'rgba(255,255,255,0.22)'}
                  accessibilityRole="button"
                >
                  <Text style={[styles.buttonText, { color: isCancel ? colors.text : '#FFFFFF' }]}>
                    {button.text}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 20,
    padding: 24,
  },
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    alignItems: 'center',
    paddingBottom: 24,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  actionsStacked: {
    flexDirection: 'column',
    gap: 10,
  },
  button: {
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonInline: {
    flex: 1,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },

  checkIcon: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkShort: {
    position: 'absolute',
    width: 3,
    height: 10,
    borderRadius: 1.5,
    transform: [{ rotate: '-45deg' }, { translateX: -4 }, { translateY: 2 }],
  },
  checkLong: {
    position: 'absolute',
    width: 3,
    height: 16,
    borderRadius: 1.5,
    transform: [{ rotate: '45deg' }, { translateX: 4 }, { translateY: -1 }],
  },
  markIcon: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markIconFlipped: {
    transform: [{ rotate: '180deg' }],
  },
  markLine: {
    width: 3,
    height: 12,
    borderRadius: 1.5,
  },
  markDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    marginTop: 3,
  },
});
