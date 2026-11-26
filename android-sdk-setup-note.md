# Android SDK Kurulum Notu

`expo run:android` komutu çalıştırıldığında "SDK location not found" hatası alıyorsanız, aşağıdaki adımları izleyin:

## Çözüm 1: local.properties dosyası

Proje içinde `android/local.properties` dosyası oluşturun:

```properties
sdk.dir=C:\\Users\\KULLANICI_ADI\\AppData\\Local\\Android\\Sdk
```

> Not: `KULLANICI_ADI` kısmını kendi Windows kullanıcı adınızla değiştirin.

## Çözüm 2: ANDROID_HOME ortam değişkeni

Windows'ta ortam değişkeni ekleyin:

1. **Başlat** > "Ortam değişkenleri" ara > **Sistem ortam değişkenlerini düzenle**
2. **Ortam Değişkenleri** butonuna tıkla
3. **Kullanıcı değişkenleri** bölümünde **Yeni** tıkla:
   - Değişken adı: `ANDROID_HOME`
   - Değişken değeri: `C:\Users\KULLANICI_ADI\AppData\Local\Android\Sdk`
4. **Path** değişkenini düzenle ve şunları ekle:
   - `%ANDROID_HOME%\platform-tools`
   - `%ANDROID_HOME%\emulator`
5. Terminali kapatıp yeniden aç

## Doğrulama

```bash
echo %ANDROID_HOME%
adb --version
```

## Alternatif: Expo Go

Native build yerine Expo Go kullanmak için (projede `expo-dev-client` kurulu
olduğundan `--go` bayrağı gerekir):

```bash
npx expo start --go
```

Ardından Expo Go uygulamasından QR kodu okutun.

> **Not:** Veriler `expo-file-system` ile cihazdaki tek bir JSON dosyasında
> saklanır (`vardiya-plani-data.json`); ek bir native depolama modülü yoktur.
> Kullanılan tüm modüller Expo Go'da da bulunur. Yayın öncesi davranışı
> (izinler, splash, ikon) doğrulamak için yine de development veya release
> build kullanın.
