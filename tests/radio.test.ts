import NetInfo, { NetInfoStateType } from '@react-native-community/netinfo';
import WifiManager from 'react-native-wifi-reborn';
import { authorize, reader, manualRadio } from '../src/survey/radio.service';

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  PermissionsAndroid: {
    PERMISSIONS: {
      ACCESS_FINE_LOCATION: 'fine',
      ACCESS_COARSE_LOCATION: 'coarse',
    },
    RESULTS: { GRANTED: 'granted' },
    requestMultiple: jest.fn(async () => ({
      fine: 'denied',
      coarse: 'granted',
    })),
  },
}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { configure: jest.fn(), fetch: jest.fn() },
  NetInfoStateType: { wifi: 'wifi', none: 'none' },
}));
jest.mock('react-native-wifi-reborn', () => ({
  getCurrentSignalStrength: jest.fn(),
  reScanAndLoadWifiList: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(NetInfo.fetch).mockResolvedValue({
    type: NetInfoStateType.wifi,
    isConnected: true,
    isInternetReachable: false,
    details: {
      ssid: 'Home',
      bssid: 'AA:BB:CC:DD:EE:FF',
      frequency: 5180,
      linkSpeed: 350,
      rxLinkSpeed: 240,
      txLinkSpeed: 200,
      ipAddress: '192.168.10.2',
      subnet: null,
      strength: 60,
      isConnectionExpensive: false,
    },
  });
  jest.mocked(WifiManager.getCurrentSignalStrength).mockResolvedValue(-65);
  jest.mocked(WifiManager.reScanAndLoadWifiList).mockResolvedValue([
    {
      SSID: 'Home',
      BSSID: 'AA:BB:CC:DD:EE:FF',
      frequency: 5180,
      level: -73,
      capabilities: 'WPA2',
      timestamp: 0,
    },
    {
      SSID: 'Neighbor',
      BSSID: '11:22:33:44:55:66',
      frequency: 5180,
      level: -70,
      capabilities: 'WPA2',
      timestamp: 0,
    },
  ]);
});

it('отказ в точной геолокации блокирует автоматическую запись, ручная остаётся доступной', async () => {
  await expect(authorize()).rejects.toThrow('точную геолокацию');
  expect(manualRadio(-70, 'Home')).toMatchObject({ input: true, rssi: -70 });
});

it('показания подключения отличаются от снимка соседних сетей', async () => {
  const read = reader();
  const first = await read();
  const second = await read();
  expect(first).toMatchObject({
    rssi: -65,
    channel: 36,
    link: 350,
    tx: 200,
    rx: 240,
  });
  expect(second.neighbors).toHaveLength(1);
  expect(second.neighbors[0].ssid).toBe('Neighbor');
  expect(second.security).toBe('WPA2');
  expect(WifiManager.reScanAndLoadWifiList).toHaveBeenCalledTimes(1);
});

it('при отключённом Wi-Fi не записывает предыдущий сигнал', async () => {
  jest.mocked(NetInfo.fetch).mockResolvedValue({
    type: NetInfoStateType.none,
    isConnected: false,
    isInternetReachable: false,
    details: null,
  });
  await expect(reader()()).rejects.toThrow('Подключитесь');
  expect(WifiManager.getCurrentSignalStrength).not.toHaveBeenCalled();
});

it('отбрасывает служебный RSSI и не имитирует измерение', async () => {
  jest.mocked(WifiManager.getCurrentSignalStrength).mockResolvedValue(-127);
  await expect(reader()()).rejects.toThrow('RSSI недоступен');
});

it('при ограничении сканирования сохраняет сигнал и отмечает соседей недоступными', async () => {
  jest
    .mocked(WifiManager.reScanAndLoadWifiList)
    .mockRejectedValue(new Error('throttled'));
  const read = reader();
  await read();
  await Promise.resolve();
  expect(await read()).toMatchObject({
    rssi: -65,
    neighbors: [],
    scanAge: -1,
    scanStatus: 'Сканирование недоступно',
  });
});

it('повторный список из кеша не сбрасывает возраст соседних сетей', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(100000);
  try {
    const read = reader();
    await read();
    await read();
    clock.mockReturnValue(132000);
    await read();
    expect(await read()).toMatchObject({
      scanAge: 32,
      scanStatus: 'Системный кеш',
    });
  } finally {
    clock.mockRestore();
  }
});
