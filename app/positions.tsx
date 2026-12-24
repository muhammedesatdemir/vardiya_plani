/**
 * Görev / Bölümlerim (v1.1 Madde 8)
 *
 * - Kullanıcının kendi görev listesi (Dikim, Mutfak, Kasiyer…): ekle,
 *   yeniden adlandır, arşivle (kullanılmış görev silinmez).
 * - "Genelde hangi bölümde çalışıyorsunuz?" varsayılan seçimi. Değişiklik
 *   "hangi tarihten itibaren" sorusuyla geçmişe eklenir; geçmiş değişmez.
 */

import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScheduleStore } from '../src/stores';
import { showDialog } from '../src/stores/dialogStore';
import { useTheme } from '../src/context';
import { PressableScale } from '../src/components/ui';
import { getTodayISO } from '../src/utils/date';
import { getDefaultPositionAt, validatePositionName } from '../src/utils/positions';
import type { Position } from '../src/types';

/** "Geçmiş günler dahil" seçeneği için kullanılan, tüm kayıtlardan önceki tarih. */
const BEGINNING_OF_RECORDS = '2000-01-01';

export default function PositionsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const positions = useScheduleStore((state) => state.positions);
  const settings = useScheduleStore((state) => state.settings);
  const savePosition = useScheduleStore((state) => state.savePosition);
  const removePosition = useScheduleStore((state) => state.removePosition);
  const setDefaultPosition = useScheduleStore((state) => state.setDefaultPosition);

  const today = getTodayISO();
  const history = settings.defaultPositionHistory;
  const currentDefault = getDefaultPositionAt(history, today);
  const active = positions.filter((p) => !p.archived);
  const archived = positions.filter((p) => p.archived);

  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const handleAdd = () => {
    const error = validatePositionName(newName, positions);
    if (error) {
      showDialog({ title: 'Eklenemedi', message: error });
      return;
    }
    savePosition({ id: `pos_${Date.now()}`, name: newName.trim() });
    setNewName('');
  };

  const handleRename = (p: Position) => {
    const error = validatePositionName(editName, positions, p.id);
    if (error) {
      showDialog({ title: 'Kaydedilemedi', message: error });
      return;
    }
    savePosition({ ...p, name: editName.trim() });
    setEditingId(null);
  };

  const handleRemove = (p: Position) => {
    showDialog({
      title: `"${p.name}" kaldırılsın mı?`,
      message: 'Bu görev daha önce kullanıldıysa geçmiş kayıtlar kaybolmasın diye silinmez, arşivlenir.',
      buttons: [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kaldır',
          style: 'destructive',
          onPress: () => {
            removePosition(p.id);
            // Bugünkü varsayılan kaldırıldıysa bugünden itibaren varsayılan yok.
            if (currentDefault === p.id) setDefaultPosition(null, today);
          },
        },
      ],
    });
  };

  const handleRestore = (p: Position) => {
    const error = validatePositionName(p.name, positions, p.id);
    if (error) {
      showDialog({
        title: 'Geri alınamadı',
        message: 'Aynı adda aktif bir görev var. Önce onu yeniden adlandırın.',
      });
      return;
    }
    savePosition({ ...p, archived: false });
  };

  const handleChooseDefault = (positionId: string | null) => {
    if (positionId === currentDefault) return;
    const isFirst = !history || history.length === 0;
    const name = active.find((p) => p.id === positionId)?.name ?? 'Varsayılan yok';
    const monthStart = `${today.slice(0, 8)}01`;
    showDialog({
      title: 'Hangi tarihten itibaren?',
      message: isFirst
        ? `"${name}" daha önceki çalışma günleriniz için de geçerli olsun mu?`
        : `"${name}" hangi tarihten itibaren geçerli olsun? Önceki günler değişmez.`,
      buttons: isFirst
        ? [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Bugünden', onPress: () => setDefaultPosition(positionId, today) },
            { text: 'Geçmiş dahil', onPress: () => setDefaultPosition(positionId, BEGINNING_OF_RECORDS) },
          ]
        : [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Bu ayın başından', onPress: () => setDefaultPosition(positionId, monthStart) },
            { text: 'Bugünden', onPress: () => setDefaultPosition(positionId, today) },
          ],
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 44 : 0}
    >
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.intro, { color: colors.textSecondary }]}>
          Çalıştığınız bölümleri ekleyin (örn. Dikim, Ütü Paket, Mutfak, Garson, Kasiyer). Genelde
          çalıştığınız bölümü seçin; yalnızca farklı bir yerde çalıştığınız
          günleri gün detayından işaretlemeniz yeterli.
        </Text>

        {/* Görev listesi */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>GÖREVLER</Text>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          {active.length === 0 && (
            <Text style={[styles.empty, { color: colors.textMuted }]}>Henüz görev eklenmedi.</Text>
          )}
          {active.map((p) => (
            <View key={p.id} style={[styles.row, { borderBottomColor: colors.border }]}>
              {editingId === p.id ? (
                <>
                  <View style={[styles.inputBox, styles.flex, { backgroundColor: colors.surfaceSecondary }]}>
                    <TextInput
                      style={[styles.input, { color: colors.text }]}
                      value={editName}
                      onChangeText={setEditName}
                      maxLength={30}
                      autoFocus
                      onSubmitEditing={() => handleRename(p)}
                      underlineColorAndroid="transparent"
                    />
                  </View>
                  <PressableScale onPress={() => handleRename(p)} style={styles.rowAction} borderRadius={8}>
                    <Text style={[styles.rowActionText, { color: colors.primary }]}>Kaydet</Text>
                  </PressableScale>
                  <PressableScale onPress={() => setEditingId(null)} style={styles.rowAction} borderRadius={8}>
                    <Text style={[styles.rowActionText, { color: colors.textMuted }]}>İptal</Text>
                  </PressableScale>
                </>
              ) : (
                <>
                  <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <PressableScale
                    onPress={() => {
                      setEditingId(p.id);
                      setEditName(p.name);
                    }}
                    style={styles.rowAction}
                    borderRadius={8}
                    accessibilityLabel={`${p.name} adını değiştir`}
                  >
                    <Text style={[styles.rowActionText, { color: colors.primary }]}>Düzenle</Text>
                  </PressableScale>
                  <PressableScale
                    onPress={() => handleRemove(p)}
                    style={styles.rowAction}
                    borderRadius={8}
                    accessibilityLabel={`${p.name} görevini kaldır`}
                  >
                    <Text style={[styles.rowActionText, styles.danger]}>Kaldır</Text>
                  </PressableScale>
                </>
              )}
            </View>
          ))}

          <View style={styles.addRow}>
            <View style={[styles.inputBox, styles.flex, { backgroundColor: colors.surfaceSecondary }]}>
              <TextInput
                style={[styles.input, { color: colors.text }]}
                value={newName}
                onChangeText={setNewName}
                placeholder="Örn: Dikim, Ütü Paket, Mutfak, Garson, Kasiyer"
                placeholderTextColor={colors.textMuted}
                maxLength={30}
                onSubmitEditing={handleAdd}
                returnKeyType="done"
                underlineColorAndroid="transparent"
                accessibilityLabel="Yeni görev adı"
              />
            </View>
            <PressableScale
              style={[styles.addButton, !newName.trim() && styles.addButtonDisabled]}
              onPress={handleAdd}
              disabled={!newName.trim()}
              borderRadius={10}
              rippleColor="rgba(255,255,255,0.22)"
            >
              <Text style={styles.addButtonText}>Ekle</Text>
            </PressableScale>
          </View>
        </View>

        {/* Varsayılan görev */}
        {active.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
              GENELDE HANGİ BÖLÜMDE ÇALIŞIYORSUNUZ?
            </Text>
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <View style={styles.chips}>
                {[...active, null].map((p) => {
                  const id = p?.id ?? null;
                  const selected = currentDefault === id;
                  return (
                    <PressableScale
                      key={id ?? 'none'}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
                          borderColor: selected ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => handleChooseDefault(id)}
                      borderRadius={10}
                      pressedScale={0.96}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : colors.text }]}>
                        {p?.name ?? 'Belirtme'}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
              <Text style={[styles.hint, { color: colors.textMuted }]}>
                Çalışma günleriniz otomatik olarak bu bölümde sayılır. Değiştirirseniz
                önceki günler değişmez.
              </Text>
            </View>

            <PressableScale
              style={[styles.linkCard, { backgroundColor: colors.surface }]}
              onPress={() => router.push('/position-history')}
              borderRadius={16}
              pressedScale={0.99}
            >
              <Text style={[styles.linkText, { color: colors.text }]}>📋 Görev Geçmişi</Text>
              <Text style={[styles.linkSub, { color: colors.textMuted }]}>
                Hangi gün nerede çalıştığınızı görün ›
              </Text>
            </PressableScale>
          </>
        )}

        {/* Arşiv */}
        {archived.length > 0 && (
          <View style={styles.archiveBlock}>
            <PressableScale onPress={() => setShowArchived((v) => !v)} style={styles.archiveToggle} borderRadius={8}>
              <Text style={[styles.archiveToggleText, { color: colors.textMuted }]}>
                {showArchived ? 'Arşivi gizle' : `Arşivlenmiş görevler (${archived.length})`}
              </Text>
            </PressableScale>
            {showArchived &&
              archived.map((p) => (
                <View key={p.id} style={styles.row}>
                  <Text style={[styles.rowName, { color: colors.textMuted }]} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <PressableScale onPress={() => handleRestore(p)} style={styles.rowAction} borderRadius={8}>
                    <Text style={[styles.rowActionText, { color: colors.primary }]}>Geri al</Text>
                  </PressableScale>
                </View>
              ))}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
  content: { padding: 16 },
  intro: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
    marginHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 16,
    padding: 12,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  empty: {
    fontSize: 14,
    padding: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    gap: 4,
  },
  rowName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
  },
  rowAction: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  rowActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  danger: {
    color: '#EF4444',
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  inputBox: {
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  input: {
    fontSize: 16,
    padding: 0,
    margin: 0,
    ...Platform.select({ android: { includeFontPadding: false } }),
  },
  addButton: {
    backgroundColor: '#3B82F6',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  addButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 15,
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  linkCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  linkText: {
    fontSize: 16,
    fontWeight: '600',
  },
  linkSub: {
    fontSize: 13,
    marginTop: 4,
  },
  archiveBlock: {
    marginTop: 4,
  },
  archiveToggle: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  archiveToggleText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
