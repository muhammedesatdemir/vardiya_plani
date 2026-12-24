/**
 * Settings Screen (Ayarlar)
 *
 * Modern, premium settings interface with proper Turkish character support,
 * Excel export functionality, and clean UX.
 */

import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Modal,
  Platform,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScheduleStore } from '../../src/stores';
import { useTheme } from '../../src/context';
import { PressableScale } from '../../src/components/ui';
import { MAX_FONT_SCALE } from '../../src/constants/typography';
import { Directory, File as ExpoFile, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { buildScheduleCsv, buildExportFileName } from '../../src/utils/csvExport';
import { deleteExportFiles } from '../../src/utils/exportFiles';
import { buildBackupFileName, parseBackup } from '../../src/utils/backup';
import { getDefaultOvertimeRate, resolveOvertimeRate } from '../../src/utils/overtimePay';
import {
  getDefaultPositionAt,
  getPositionName,
  resolveDayPosition,
} from '../../src/utils/positions';
import { getTodayISO } from '../../src/utils/date';
import { getTemplateDisplayName } from '../../src/utils/templateDisplay';

// Sürüm metni app.json'dan gelir (elle güncellenen sabit metin yerine).
const APP_VERSION = Constants.expoConfig?.version ?? '';

type ModalType = 'export' | 'delete' | null;

export default function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const settings = useScheduleStore((state) => state.settings);
  const templates = useScheduleStore((state) => state.templates);
  const plannedDays = useScheduleStore((state) => state.plannedDays);
  const shiftTypes = useScheduleStore((state) => state.shiftTypes);
  const positions = useScheduleStore((state) => state.positions);
  const updateSettings = useScheduleStore((state) => state.updateSettings);
  const clearAllData = useScheduleStore((state) => state.clearAllData);
  const exportData = useScheduleStore((state) => state.exportData);
  const restoreBackup = useScheduleStore((state) => state.restoreBackup);

  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportFilePath, setExportFilePath] = useState<string | null>(null);

  const activeTemplate = templates.find(
    (t) => t.id === settings.activeTemplateId
  );

  // Mesai ve Görev satırlarının alt metinleri
  const hasSalary = (settings.salaryHistory ?? []).length > 0;
  const overtimeSubtext = `Varsayılan %${getDefaultOvertimeRate(settings)} · ${
    hasSalary ? 'Maaş girildi' : 'Maaş girilmedi'
  }`;
  const activePositionCount = positions.filter((p) => !p.archived).length;
  const defaultPositionName = getPositionName(
    positions,
    getDefaultPositionAt(settings.defaultPositionHistory, getTodayISO())
  );
  const positionsSubtext =
    activePositionCount === 0
      ? 'O gün nerede çalıştığınızı kaydedin'
      : defaultPositionName
        ? `Genelde: ${defaultPositionName}`
        : `${activePositionCount} görev`;

  const handleExport = async () => {
    setIsExporting(true);

    try {
      const csvContent = buildScheduleCsv({
        plannedDays,
        shiftTypes,
        resolveOvertimeRate: (day) => resolveOvertimeRate(day, settings),
        resolvePositionName: (day) =>
          getPositionName(
            positions,
            resolveDayPosition(day, shiftTypes, settings.defaultPositionHistory)?.positionId
          ),
      });
      // Önceki dışa aktarmalardan kalan dosyaları temizle, sonra yenisini yaz.
      deleteExportFiles();
      const file = new ExpoFile(Paths.cache, buildExportFileName(new Date()));
      file.write(csvContent);
      const filePath = file.uri;

      setExportFilePath(filePath);
      setActiveModal('export');
    } catch (error) {
      if (__DEV__) {
        console.error('Export failed:', error);
      }
      Alert.alert('Hata', 'Dosya oluşturulurken bir hata oluştu.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareExport = async () => {
    if (!exportFilePath) return;

    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(exportFilePath, {
          mimeType: 'text/csv',
          dialogTitle: 'Vardiya Planını Paylaş',
          UTI: 'public.comma-separated-values-text',
        });
      } else {
        Alert.alert('Hata', 'Paylaşım bu cihazda desteklenmiyor.');
      }
    } catch (error) {
      if (__DEV__) {
        console.error('Share failed:', error);
      }
    }
    // Paylaşım menüsü kapandıktan sonra önbellekteki kopyayı sil.
    deleteExportFiles();
    setExportFilePath(null);
    setActiveModal(null);
  };

  const closeExportModal = () => {
    deleteExportFiles();
    setExportFilePath(null);
    setActiveModal(null);
  };

  const shareBackup = async () => {
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Hata', 'Paylaşım bu cihazda desteklenmiyor.');
        return;
      }
      // Alıcı uygulama dosyayı sonradan okuyabileceği için hemen silinmez;
      // bir sonraki dışa aktarmada ve "Tüm Verileri Sil"de temizlenir.
      deleteExportFiles();
      const file = new ExpoFile(Paths.cache, buildBackupFileName(new Date()));
      file.write(exportData());
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Yedeği paylaş',
        UTI: 'public.json',
      });
    } catch (error) {
      if (__DEV__) {
        console.error('Backup share failed:', error);
      }
      Alert.alert('Hata', 'Yedek paylaşılamadı.');
    }
  };

  // Her telefonun paylaşım menüsünde "cihaza kaydet" bulunmadığı için ayrı yol.
  const saveBackupToFolder = async () => {
    try {
      const folder = await Directory.pickDirectoryAsync();
      const fileName = buildBackupFileName(new Date());
      folder.createFile(fileName, 'application/json').write(exportData());
      Alert.alert('Yedek kaydedildi', fileName);
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return;
      if (__DEV__) {
        console.error('Backup save failed:', error);
      }
      Alert.alert('Hata', 'Yedek bu klasöre kaydedilemedi. Başka bir klasör deneyin.');
    }
  };

  const handleBackup = () => {
    Alert.alert('Yedek al', 'Yedek dosyası maaş dahil tüm verilerinizi içerir.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Paylaş', onPress: () => void shareBackup() },
      { text: 'Klasöre kaydet', onPress: () => void saveBackupToFolder() },
    ]);
  };

  const handleRestore = async () => {
    try {
      // Bazı uygulamalar .json dosyasını farklı türle kaydettiği için tür
      // filtresi yok; içerik aşağıda doğrulanır.
      const picked = await ExpoFile.pickFileAsync();
      const file = Array.isArray(picked) ? picked[0] : picked;
      if (!file) return;
      const result = parseBackup(await file.text());
      if (!result.ok) {
        Alert.alert('Geri yüklenemedi', result.error);
        return;
      }
      const dayCount = Object.keys(result.data.plannedDays).length;
      Alert.alert(
        'Yedek geri yüklensin mi?',
        `Yedekte ${dayCount} planlı gün var. Şu anki tüm verileriniz bununla değiştirilecek.`,
        [
          { text: 'Vazgeç', style: 'cancel' },
          {
            text: 'Geri yükle',
            style: 'destructive',
            onPress: () => {
              restoreBackup(result.data);
              Alert.alert('Tamamlandı', 'Veriler yedekten geri yüklendi.');
            },
          },
        ],
      );
    } catch (error) {
      // Seçiciyi kapatmak da hata olarak döner; bu durumda sessiz kalınır.
      if (error instanceof Error && /cancel/i.test(error.message)) return;
      if (__DEV__) {
        console.error('Restore failed:', error);
      }
      Alert.alert('Hata', 'Dosya okunamadı.');
    }
  };

  const handleClearData = () => {
    setActiveModal('delete');
  };

  const confirmDelete = () => {
    deleteExportFiles();
    clearAllData();
    setActiveModal(null);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 8 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Görünüm Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            GÖRÜNÜM
          </Text>
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            {/* Theme Selector */}
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#3B82F620' }]}>
                  <View style={styles.sunIcon}>
                    <View style={[styles.sunCenter, { backgroundColor: '#3B82F6' }]} />
                  </View>
                </View>
                <Text style={[styles.rowLabel, { color: colors.text }]}>Tema</Text>
              </View>
              <View style={[styles.segmentedControl, { backgroundColor: colors.surfaceSecondary }]}>
                <PressableScale
                  style={[
                    styles.segment,
                    settings.theme === 'light' && [
                      styles.segmentActive,
                      { backgroundColor: colors.surface },
                    ],
                  ]}
                  onPress={() => updateSettings({ theme: 'light' })}
                  borderRadius={8}
                  pressedScale={0.96}
                  rippleColor="rgba(59,130,246,0.10)"
                >
                  <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                      styles.segmentText,
                      { color: settings.theme === 'light' ? colors.text : colors.textMuted },
                      settings.theme === 'light' && styles.segmentTextActive,
                    ]}
                  >
                    Açık
                  </Text>
                </PressableScale>
                <PressableScale
                  style={[
                    styles.segment,
                    settings.theme === 'dark' && [
                      styles.segmentActive,
                      { backgroundColor: colors.surface },
                    ],
                  ]}
                  onPress={() => updateSettings({ theme: 'dark' })}
                  borderRadius={8}
                  pressedScale={0.96}
                  rippleColor="rgba(59,130,246,0.10)"
                >
                  <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                      styles.segmentText,
                      { color: settings.theme === 'dark' ? colors.text : colors.textMuted },
                      settings.theme === 'dark' && styles.segmentTextActive,
                    ]}
                  >
                    Koyu
                  </Text>
                </PressableScale>
              </View>
            </View>
          </View>
        </View>

        {/* Program Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            PROGRAM
          </Text>
          <View style={[styles.card, styles.cardClip, { backgroundColor: colors.surface }]}>
            <PressableScale
              style={[styles.row, styles.navigationRow]}
              onPress={() => router.push('/templates')}
              borderRadius={16}
              pressedScale={0.99}
              rippleColor="rgba(139, 92, 246, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#8B5CF620' }]}>
                  <View style={styles.templateIcon}>
                    <View style={[styles.templateLine, { backgroundColor: '#8B5CF6' }]} />
                    <View style={[styles.templateLine, styles.templateLineShort, { backgroundColor: '#8B5CF6' }]} />
                    <View style={[styles.templateLine, { backgroundColor: '#8B5CF6' }]} />
                  </View>
                </View>
                <View style={styles.rowTextBlock}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Aktif Şablon</Text>
                  <Text style={[styles.rowSubtext, { color: colors.textMuted }]}>
                    {activeTemplate ? getTemplateDisplayName(activeTemplate) : 'Seçilmedi'}
                  </Text>
                </View>
              </View>
              <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
              </View>
            </PressableScale>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <PressableScale
              style={[styles.row, styles.navigationRow]}
              onPress={() => router.push('/reminders')}
              borderRadius={16}
              pressedScale={0.99}
              rippleColor="rgba(245, 158, 11, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#F59E0B20' }]}>
                  <Text style={styles.emojiIcon}>⏰</Text>
                </View>
                <View style={styles.rowTextBlock}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Vardiya Hatırlatıcıları</Text>
                  <Text style={[styles.rowSubtext, { color: colors.textMuted }]}>
                    {settings.reminderSettings.enabled
                      ? 'Açık · yerel bildirimler'
                      : 'Vardiya öncesi ve içi bildirimleri ayarla'}
                  </Text>
                </View>
              </View>
              <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
              </View>
            </PressableScale>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <PressableScale
              style={[styles.row, styles.navigationRow]}
              onPress={() => router.push('/shift-times')}
              borderRadius={16}
              pressedScale={0.99}
              rippleColor="rgba(59, 130, 246, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#3B82F620' }]}>
                  <View style={styles.clockIcon}>
                    <View style={[styles.clockHandHour, { backgroundColor: '#3B82F6' }]} />
                    <View style={[styles.clockHandMinute, { backgroundColor: '#3B82F6' }]} />
                    <View style={[styles.clockCenter, { backgroundColor: '#3B82F6' }]} />
                  </View>
                </View>
                <View style={styles.rowTextBlock}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Vardiya Saatleri</Text>
                  <Text style={[styles.rowSubtext, { color: colors.textMuted }]}>
                    Tüm vardiyaların saatlerini özelleştir
                  </Text>
                </View>
              </View>
              <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
              </View>
            </PressableScale>
          </View>
        </View>

        {/* Mesai ve Görev Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            MESAİ VE GÖREV
          </Text>
          <View style={[styles.card, styles.cardClip, { backgroundColor: colors.surface }]}>
            <PressableScale
              style={[styles.row, styles.navigationRow]}
              onPress={() => router.push('/overtime-settings')}
              borderRadius={16}
              pressedScale={0.99}
              rippleColor="rgba(16, 185, 129, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#10B98120' }]}>
                  <Text style={styles.emojiIcon}>⏫</Text>
                </View>
                <View style={styles.rowTextBlock}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Mesai Hesabı</Text>
                  <Text style={[styles.rowSubtext, { color: colors.textMuted }]}>
                    {overtimeSubtext}
                  </Text>
                </View>
              </View>
              <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
              </View>
            </PressableScale>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <PressableScale
              style={[styles.row, styles.navigationRow]}
              onPress={() => router.push('/positions')}
              borderRadius={16}
              pressedScale={0.99}
              rippleColor="rgba(245, 158, 11, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#F59E0B20' }]}>
                  <Text style={styles.emojiIcon}>🧵</Text>
                </View>
                <View style={styles.rowTextBlock}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Görev / Bölümlerim</Text>
                  <Text style={[styles.rowSubtext, { color: colors.textMuted }]} numberOfLines={1}>
                    {positionsSubtext}
                  </Text>
                </View>
              </View>
              <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
              </View>
            </PressableScale>

            {positions.length > 0 && (
              <>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <PressableScale
                  style={[styles.row, styles.navigationRow]}
                  onPress={() => router.push('/position-history')}
                  borderRadius={16}
                  pressedScale={0.99}
                  rippleColor="rgba(59, 130, 246, 0.10)"
                >
                  <View style={styles.rowLeft}>
                    <View style={[styles.iconContainer, { backgroundColor: '#3B82F620' }]}>
                      <Text style={styles.emojiIcon}>📋</Text>
                    </View>
                    <View style={styles.rowTextBlock}>
                      <Text style={[styles.rowLabel, { color: colors.text }]}>Görev Geçmişi</Text>
                      <Text style={[styles.rowSubtext, { color: colors.textMuted }]}>
                        Hangi gün nerede çalıştım?
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                    <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
                  </View>
                </PressableScale>
              </>
            )}
          </View>
        </View>

        {/* Veri Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            VERİ
          </Text>
          <View style={[styles.card, styles.cardClip, { backgroundColor: colors.surface }]}>
            <PressableScale
              style={[styles.row, styles.navigationRow]}
              onPress={handleExport}
              disabled={isExporting}
              pressedScale={0.995}
              pressedOpacity={0.85}
              rippleColor="rgba(16, 185, 129, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#10B98120' }]}>
                  <View style={styles.exportIcon}>
                    <View style={[styles.exportArrow, { borderColor: '#10B981' }]} />
                    <View style={[styles.exportBase, { backgroundColor: '#10B981' }]} />
                  </View>
                </View>
                <Text style={[styles.rowLabel, styles.rowTextBlock, { color: colors.text }]}>
                  {isExporting ? 'Hazırlanıyor...' : 'Verileri Dışa Aktar'}
                </Text>
              </View>
              <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
              </View>
            </PressableScale>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <PressableScale
              style={[styles.row, styles.navigationRow]}
              onPress={handleBackup}
              pressedScale={0.995}
              pressedOpacity={0.85}
              rippleColor="rgba(59, 130, 246, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#3B82F620' }]}>
                  <Text style={styles.emojiIcon}>💾</Text>
                </View>
                <View style={styles.rowTextBlock}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Yedek Al</Text>
                  <Text style={[styles.rowSubtext, { color: colors.textMuted }]}>Maaş dahil tüm veriler tek dosyada</Text>
                </View>
              </View>
              <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
              </View>
            </PressableScale>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <PressableScale
              style={[styles.row, styles.navigationRow]}
              onPress={() => void handleRestore()}
              pressedScale={0.995}
              pressedOpacity={0.85}
              rippleColor="rgba(59, 130, 246, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#3B82F620' }]}>
                  <Text style={styles.emojiIcon}>📂</Text>
                </View>
                <View style={styles.rowTextBlock}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Yedekten Geri Yükle</Text>
                  <Text style={[styles.rowSubtext, { color: colors.textMuted }]}>Daha önce alınan yedek dosyasını seç</Text>
                </View>
              </View>
              <View style={[styles.arrowContainer, { backgroundColor: colors.surfaceSecondary }]}>
                <Text style={[styles.arrow, { color: colors.textMuted }]}>›</Text>
              </View>
            </PressableScale>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <PressableScale
              style={[styles.row, styles.dangerRow]}
              onPress={handleClearData}
              pressedScale={0.995}
              pressedOpacity={0.85}
              rippleColor="rgba(239, 68, 68, 0.10)"
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconContainer, { backgroundColor: '#EF444420' }]}>
                  <View style={styles.trashIcon}>
                    <View style={[styles.trashTop, { backgroundColor: '#EF4444' }]} />
                    <View style={[styles.trashBody, { borderColor: '#EF4444' }]} />
                  </View>
                </View>
                <Text style={[styles.rowLabel, styles.rowTextBlock, styles.dangerText]}>Tüm Verileri Sil</Text>
              </View>
            </PressableScale>
          </View>
        </View>

        {/* Hakkında Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            HAKKINDA
          </Text>
          <View style={[styles.card, styles.aboutCard, { backgroundColor: colors.surface }]}>
            <View style={styles.aboutHeader}>
              <Text style={[styles.aboutBrand, { color: colors.text }]}>
                Vardiya Planı
              </Text>
              <Text style={[styles.aboutVersion, { color: colors.textSecondary }]}>
                {APP_VERSION ? `Sürüm ${APP_VERSION}` : ''}
              </Text>
            </View>
            <Text style={[styles.aboutMaker, { color: colors.textMuted }]}>
              Demrivo tarafından geliştirildi
            </Text>
          </View>
        </View>

        {/* Footer — hafif imza */}
        <View style={styles.footer}>
          <Text style={[styles.footerSignature, { color: colors.textMuted }]}>
            Vardiyalı çalışanlar için pratik planlama
          </Text>
        </View>
      </ScrollView>

      {/* Export Modal */}
      <Modal
        visible={activeModal === 'export'}
        transparent
        animationType="fade"
        onRequestClose={closeExportModal}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <View style={[styles.modalIconContainer, { backgroundColor: '#10B98120' }]}>
              <View style={styles.checkIcon}>
                <View style={[styles.checkShort, { backgroundColor: '#10B981' }]} />
                <View style={[styles.checkLong, { backgroundColor: '#10B981' }]} />
              </View>
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Dışa Aktarma Hazır
            </Text>
            <Text style={[styles.modalMessage, { color: colors.textSecondary }]}>
              Vardiya planınız Excel uyumlu dosya olarak hazırlandı. Dosyayı paylaşabilir veya cihazınıza kaydedebilirsiniz.
            </Text>
            <View style={styles.modalActions}>
              <PressableScale
                style={[
                  styles.modalButton,
                  styles.modalButtonSecondary,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
                onPress={closeExportModal}
                borderRadius={12}
                pressedScale={0.98}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>
                  Kapat
                </Text>
              </PressableScale>
              <PressableScale
                style={[styles.modalButton, styles.modalButtonPrimary]}
                onPress={handleShareExport}
                borderRadius={12}
                pressedScale={0.98}
                rippleColor="rgba(255,255,255,0.22)"
              >
                <Text style={[styles.modalButtonText, styles.modalButtonTextPrimary]}>
                  Paylaş
                </Text>
              </PressableScale>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={activeModal === 'delete'}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <View style={[styles.modalIconContainer, { backgroundColor: '#EF444420' }]}>
              <View style={styles.warningIcon}>
                <View style={[styles.warningLine, { backgroundColor: '#EF4444' }]} />
                <View style={[styles.warningDot, { backgroundColor: '#EF4444' }]} />
              </View>
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Tüm veriler silinsin mi?
            </Text>
            <Text style={[styles.modalMessage, { color: colors.textSecondary }]}>
              Bu işlem geri alınamaz. Tüm vardiya planlarınız, notlarınız, mesai ve görev kayıtlarınız, maaş bilginiz ve ayarlarınız kalıcı olarak silinecektir.
            </Text>
            <View style={styles.modalActions}>
              <PressableScale
                style={[
                  styles.modalButton,
                  styles.modalButtonSecondary,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
                onPress={() => setActiveModal(null)}
                borderRadius={12}
                pressedScale={0.98}
              >
                <Text style={[styles.modalButtonText, { color: colors.text }]}>
                  Vazgeç
                </Text>
              </PressableScale>
              <PressableScale
                style={[styles.modalButton, styles.modalButtonDanger]}
                onPress={confirmDelete}
                borderRadius={12}
                pressedScale={0.98}
                rippleColor="rgba(255,255,255,0.22)"
              >
                <Text style={[styles.modalButtonText, styles.modalButtonTextPrimary]}>
                  Sil
                </Text>
              </PressableScale>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },

  // Section
  section: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },

  // Card
  card: {
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  // Clip inner pressables (for Android ripple bounds) without killing shadows on iOS
  cardClip: {
    overflow: Platform.OS === 'android' ? 'hidden' : 'visible',
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },

  // Row
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  navigationRow: {
    borderRadius: 16,
  },
  dangerRow: {
    borderRadius: 16,
  },
  rowPressed: {
    opacity: 0.7,
  },
  rowLeft: {
    flex: 1,
    marginRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '500',
  },
  rowSubtext: {
    fontSize: 13,
    marginTop: 2,
  },
  rowTextBlock: {
    flex: 1,
  },
  emojiIcon: {
    fontSize: 17,
  },
  dangerText: {
    color: '#EF4444',
  },

  // Divider
  divider: {
    height: 1,
    marginHorizontal: 16,
    opacity: 0.5,
  },

  // Icon Container
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Sun Icon
  sunIcon: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sunCenter: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  // Template Icon
  templateIcon: {
    width: 14,
    gap: 3,
  },
  templateLine: {
    height: 2,
    borderRadius: 1,
  },
  templateLineShort: {
    width: '70%',
  },

  // Clock Icon — minimal analog clock with two hands and a center dot
  clockIcon: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockHandHour: {
    position: 'absolute',
    width: 2,
    height: 6,
    borderRadius: 1,
    top: 3,
  },
  clockHandMinute: {
    position: 'absolute',
    width: 7,
    height: 2,
    borderRadius: 1,
    left: 9,
  },
  clockCenter: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },

  // Export Icon — düzgün hizalı yukarı ok: dikey gövde + üstünde simetrik ok başı.
  // "exportArrow" üstte (ok başı), "exportBase" altta (dikey gövde) olarak konumlanır.
  exportIcon: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportArrow: {
    position: 'absolute',
    top: 1,
    width: 10,
    height: 10,
    borderLeftWidth: 2.2,
    borderTopWidth: 2.2,
    borderTopLeftRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
  exportBase: {
    position: 'absolute',
    bottom: 0,
    width: 2.2,
    height: 11,
    borderRadius: 1,
  },

  // Trash Icon
  trashIcon: {
    width: 12,
    height: 14,
    alignItems: 'center',
  },
  trashTop: {
    width: 14,
    height: 2,
    borderRadius: 1,
  },
  trashBody: {
    width: 10,
    height: 10,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },

  // Arrow
  arrowContainer: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    fontSize: 18,
    fontWeight: '600',
  },

  // Segmented Control
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
  },
  segment: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  segmentActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentPressed: {
    opacity: 0.7,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '500',
  },
  segmentTextActive: {
    fontWeight: '600',
  },

  // Hakkında (About) card
  aboutCard: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  aboutHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 12,
  },
  aboutBrand: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  aboutVersion: {
    fontSize: 12,
    fontWeight: '500',
    opacity: 0.85,
  },
  aboutMaker: {
    fontSize: 12,
    fontWeight: '400',
    marginTop: 3,
    opacity: 0.85,
  },

  // Footer (imza)
  footer: {
    alignItems: 'center',
    paddingTop: 2,
    paddingBottom: 6,
  },
  footerSignature: {
    fontSize: 12,
    fontWeight: '400',
    letterSpacing: 0.3,
    opacity: 0.75,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  modalIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonSecondary: {
    // backgroundColor set dynamically
  },
  modalButtonPrimary: {
    backgroundColor: '#3B82F6',
  },
  modalButtonDanger: {
    backgroundColor: '#EF4444',
  },
  modalButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  modalButtonTextPrimary: {
    color: '#fff',
  },
  buttonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },

  // Check Icon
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

  // Warning Icon
  warningIcon: {
    width: 24,
    height: 24,
    alignItems: 'center',
  },
  warningLine: {
    width: 3,
    height: 12,
    borderRadius: 1.5,
  },
  warningDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    marginTop: 3,
  },
});
