/**
 * RateSelector
 *
 * Fazla mesai oranı seçimi: %150 · %200 · Diğer. "Diğer" seçilince yüzde
 * girişi açılır (100–1000). Gün detayı ve Mesai Hesabı ayarı paylaşır.
 */

import { useEffect, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Platform } from 'react-native';
import { PressableScale } from './PressableScale';
import { QUICK_RATES, isValidRate, MIN_RATE, MAX_RATE } from '../../utils/overtimePay';
import type { useTheme } from '../../context';

interface RateSelectorProps {
  value: number;
  onChange: (rate: number) => void;
  colors: ReturnType<typeof useTheme>['colors'];
  /** Vurgulanacak hızlı oran (ör. resmî tatilde %200); otomatik seçilmez. */
  suggestedRate?: number;
}

export function RateSelector({ value, onChange, colors, suggestedRate }: RateSelectorProps) {
  const isQuick = (QUICK_RATES as readonly number[]).includes(value);
  const [customOpen, setCustomOpen] = useState(!isQuick);
  const [customText, setCustomText] = useState(isQuick ? '' : String(value));

  // Dışarıdan gelen değer hızlı orana dönerse "Diğer" kapanır.
  useEffect(() => {
    if ((QUICK_RATES as readonly number[]).includes(value)) {
      setCustomOpen(false);
    } else {
      setCustomOpen(true);
      setCustomText(String(value));
    }
  }, [value]);

  const handleCustomChange = (text: string) => {
    const cleaned = text.replace(/[^0-9]/g, '').slice(0, 4);
    setCustomText(cleaned);
    const n = Number(cleaned);
    if (isValidRate(n)) onChange(n);
  };

  const customInvalid = customOpen && customText !== '' && !isValidRate(Number(customText));

  return (
    <View>
      <View style={styles.row}>
        {QUICK_RATES.map((rate) => {
          const selected = !customOpen && value === rate;
          const suggested = suggestedRate === rate && !selected;
          return (
            <PressableScale
              key={rate}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
                  borderColor: selected ? colors.primary : suggested ? '#DC2626' : colors.border,
                  borderWidth: suggested ? 2 : 1,
                },
              ]}
              onPress={() => {
                setCustomOpen(false);
                onChange(rate);
              }}
              borderRadius={10}
              pressedScale={0.96}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Yüzde ${rate}`}
            >
              <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : colors.text }]}>
                %{rate}
              </Text>
            </PressableScale>
          );
        })}
        <PressableScale
          style={[
            styles.chip,
            {
              backgroundColor: customOpen ? colors.primary : colors.surfaceSecondary,
              borderColor: customOpen ? colors.primary : colors.border,
            },
          ]}
          onPress={() => setCustomOpen(true)}
          borderRadius={10}
          pressedScale={0.96}
          accessibilityRole="button"
          accessibilityState={{ selected: customOpen }}
          accessibilityLabel="Diğer oran"
        >
          <Text style={[styles.chipText, { color: customOpen ? '#FFFFFF' : colors.text }]}>
            Diğer
          </Text>
        </PressableScale>
      </View>

      {customOpen && (
        <View style={styles.customRow}>
          <Text style={[styles.percent, { color: colors.textSecondary }]}>%</Text>
          <View style={[styles.inputBox, { backgroundColor: colors.surfaceSecondary }]}>
            <TextInput
              style={[styles.input, { color: colors.text }]}
              value={customText}
              onChangeText={handleCustomChange}
              placeholder="125"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={4}
              textAlign="center"
              underlineColorAndroid="transparent"
              accessibilityLabel="Oran yüzdesi"
            />
          </View>
          <Text style={[styles.customHint, { color: customInvalid ? '#DC2626' : colors.textMuted }]}>
            {customInvalid ? `${MIN_RATE}–${MAX_RATE} arası girin` : 'Örn: %125, %175'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    overflow: Platform.OS === 'android' ? 'hidden' : 'visible',
  },
  chipText: {
    fontSize: 15,
    fontWeight: '700',
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },
  percent: {
    fontSize: 16,
    fontWeight: '600',
  },
  inputBox: {
    width: 72,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  input: {
    fontSize: 16,
    fontWeight: '600',
    padding: 0,
    margin: 0,
    ...Platform.select({
      android: { includeFontPadding: false },
    }),
  },
  customHint: {
    fontSize: 12,
    flex: 1,
  },
});
