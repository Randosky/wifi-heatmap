import NetInfo from '@react-native-community/netinfo';
import { PermissionsAndroid, Platform } from 'react-native';
import WifiManager from 'react-native-wifi-reborn';
import type { WifiEntry } from 'react-native-wifi-reborn';
import type { Access, Radio } from '../domain/model.types';
import { channel } from '../map/map.service';

/** Отключает внешние запросы проверки доступности интернета. */
NetInfo.configure({ reachabilityShouldRun: () => false });

/** Проверяет разрешения перед запуском измерений.
 *
 * @returns {Promise<void>} Разрешение на точную геолокацию.
 */
export const authorize = async () => {
  /** Только Android предоставляет RSSI через WifiManager. */
  if (Platform.OS !== 'android') return;

  const { ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION } =
    PermissionsAndroid.PERMISSIONS;
  const result = await PermissionsAndroid.requestMultiple([
    ACCESS_COARSE_LOCATION,
    ACCESS_FINE_LOCATION,
  ]);

  /** Приблизительной геолокации недостаточно для сканирования. */
  if (result[ACCESS_FINE_LOCATION] !== PermissionsAndroid.RESULTS.GRANTED)
    throw new Error(
      'Разрешите точную геолокацию в настройках Android или введите RSSI вручную.',
    );
};

/** Преобразует результат сканирования в описание точки доступа.
 *
 * @param {WifiEntry} entry Сеть.
 * @returns {Access} Сведения о сети.
 */
const access = (entry: WifiEntry): Access => ({
  ssid: entry.SSID,
  bssid: entry.BSSID.toLowerCase(),
  frequency: entry.frequency,
  channel: channel(entry.frequency),
  rssi: entry.level,
  security: entry.capabilities,
  width: -1,
  standard: '',
});

/** Сохраняет время сканирования отдельно от времени текущего RSSI.
 *
 * @returns {() => Promise<Radio>} Чтение подключённой сети.
 */
export const reader = () => {
  let scanned = 0;
  let requested = 0;
  let neighbors: Access[] = [];
  let scanStatus = 'Нет результатов';
  let pending = false;
  let latestScanTimestamp: number | undefined;

  return async (): Promise<Radio> => {
    const state = await NetInfo.fetch();

    /** В мобильной сети не следует приписывать RSSI предыдущему Wi-Fi. */
    if (state.type !== 'wifi' || !state.isConnected)
      throw new Error('Подключитесь к Wi-Fi.');

    const { ssid, bssid, frequency, linkSpeed, txLinkSpeed, rxLinkSpeed } =
      state.details;
    const id =
      bssid && bssid !== '02:00:00:00:00:00' ? bssid.toLowerCase() : '';
    const now = Date.now();
    const rssi = await WifiManager.getCurrentSignalStrength();

    /** Android возвращает служебное значение при отсутствии сигнала. */
    if (!Number.isFinite(rssi) || rssi < -126 || rssi >= 0)
      throw new Error('RSSI недоступен. Проверьте Wi-Fi и геолокацию.');

    /** Отдельный запрос на сканирование не блокирует периодические замеры. */
    if (!pending && now - requested >= 31000) {
      requested = now;
      pending = true;
      scanStatus = 'Сканирование';
      WifiManager.reScanAndLoadWifiList()
        .then(entries => {
          /** На некоторых версиях библиотека возвращает текст при отказе системы. */
          if (!Array.isArray(entries))
            throw new Error('Сканирование ограничено');

          const timestamp = Math.max(
            0,
            ...entries.map(entry => entry.timestamp),
          );

          /** Android может вернуть тот же кеш после нового запроса. */
          if (timestamp === latestScanTimestamp) {
            scanStatus = 'Системный кеш';
            return;
          }

          latestScanTimestamp = timestamp;
          neighbors = entries
            .filter(entry => entry.level >= -126 && entry.level < 0)
            .slice(0, 500)
            .map(access);
          scanned = Date.now();
          scanStatus = 'Получены результаты';
        })
        .catch(() => {
          scanStatus = 'Сканирование недоступно';
        })
        .finally(() => {
          pending = false;
        });
    }

    const age = scanned ? (now - scanned) / 1000 : -1;
    const recent = age >= 0 && age <= 90 ? neighbors : [];
    const current = recent.find(item => item.bssid === id);
    const mhz = frequency ?? -1;
    return {
      ssid: ssid ?? '',
      bssid: id,
      rssi,
      frequency: mhz,
      channel: channel(mhz),
      link: linkSpeed ?? -1,
      tx: txLinkSpeed ?? -1,
      rx: rxLinkSpeed ?? -1,
      width: -1,
      standard: '',
      security: current?.security ?? '',
      neighbors: recent.filter(item => item.bssid !== id),
      scanAge: recent.length ? age : -1,
      scanStatus,
      time: now,
    };
  };
};

/** Удерживает лимит сканирования при смене режима и повторном запуске обзора. */
export const readRadio = reader();

/** Создаёт явно обозначенный замер с показанием, введённым пользователем.
 *
 * @param {number} rssi Сигнал в dBm.
 * @param {string} ssid Имя сети.
 * @returns {Radio} Ручной замер.
 */
export const manualRadio = (rssi: number, ssid: string): Radio => ({
  rssi,
  ssid,
  bssid: '',
  frequency: -1,
  channel: -1,
  link: -1,
  rx: -1,
  tx: -1,
  width: -1,
  standard: '',
  security: '',
  neighbors: [],
  scanAge: -1,
  scanStatus: 'Ручной ввод',
  time: Date.now(),
  input: true,
});
