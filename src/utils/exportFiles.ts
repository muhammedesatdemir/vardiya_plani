/**
 * Dışa aktarılan CSV ve yedek dosyalarının önbellek temizliği.
 *
 * CSV, paylaşım menüsüne verilebilmesi için Paths.cache altına yazılır.
 * Paylaşımdan sonra ve "Tüm Verileri Sil" sırasında bu dosyalar silinir;
 * böylece kullanıcı verisinin bir kopyası cihazda gereksiz yere kalmaz.
 */

import { Directory, File as ExpoFile, Paths } from 'expo-file-system';
import { EXPORT_FILE_PREFIX } from './csvExport';

export function deleteExportFiles(): void {
  try {
    const cacheDir = new Directory(Paths.cache);
    if (!cacheDir.exists) return;
    for (const entry of cacheDir.list()) {
      if (
        entry instanceof ExpoFile &&
        entry.name.startsWith(EXPORT_FILE_PREFIX) &&
        (entry.name.endsWith('.csv') || entry.name.endsWith('.json'))
      ) {
        try {
          entry.delete();
        } catch {
          // Tek dosya silinemezse diğerlerine devam et.
        }
      }
    }
  } catch (error) {
    if (__DEV__) {
      console.error('[exportFiles] cleanup failed:', error);
    }
  }
}
