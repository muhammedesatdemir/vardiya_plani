/**
 * QuickActions
 *
 * Two main action buttons.
 * Taller cards, bigger icons, stronger block feel.
 */

import { View, Text, StyleSheet, Platform } from 'react-native';
import { useTheme } from '../../context';
import { PressableScale } from '../ui';

import { MAX_FONT_SCALE } from '../../constants/typography';
interface QuickAction {
  id: string;
  icon: string;
  label: string;
  subtitle?: string;
  onPress: () => void;
}

interface QuickActionsProps {
  actions: QuickAction[];
}

export function QuickActions({ actions }: QuickActionsProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        Hızlı İşlemler
      </Text>
      <View style={styles.row}>
        {actions.map((action) => (
          <PressableScale
            key={action.id}
            style={[
              styles.button,
              { backgroundColor: colors.surface },
            ]}
            onPress={action.onPress}
            borderRadius={16}
            pressedScale={0.97}
            rippleColor="rgba(59,130,246,0.10)"
          >
            <View style={[styles.iconContainer, { backgroundColor: colors.iconChipBg }]}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.icon, { color: colors.iconChipFg }]}>{action.icon}</Text>
            </View>
            <View style={styles.textContainer}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: colors.text }]}>
                {action.label}
              </Text>
              {action.subtitle && (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.subtitle, { color: colors.textMuted }]}>
                  {action.subtitle}
                </Text>
              )}
            </View>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    paddingVertical: 16,
    borderRadius: 16,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    overflow: Platform.OS === 'android' ? 'hidden' : 'visible',
  },
  buttonPressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.9,
  },
  iconContainer: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 20,
  },
  textContainer: {
    flex: 1,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif-medium' },
    }),
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
    ...Platform.select({
      ios: { fontFamily: 'System' },
      android: { fontFamily: 'sans-serif' },
    }),
  },
});
