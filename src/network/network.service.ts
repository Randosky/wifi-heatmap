import udp from 'react-native-udp';
import { Buffer } from 'buffer';
import NetInfo from '@react-native-community/netinfo';
import { packets, packetSize, port } from '../domain/model.config';
import { mean } from '../map/map.service';
import type { Probe } from '../domain/model.types';

/** Проверяет адрес устройства в локальном сегменте.
 *
 * @param {string} address Адрес IPv4.
 * @returns {boolean} Частный адрес.
 */
export const local = (address: string) => {
  const parts = address.split('.');
  return (
    parts.length === 4 &&
    parts.every(item => /^\d{1,3}$/.test(item) && Number(item) <= 255) &&
    (parts[0] === '10' ||
      (parts[0] === '192' && parts[1] === '168') ||
      (parts[0] === '172' && Number(parts[1]) >= 16 && Number(parts[1]) <= 31))
  );
};

/** Выбирает локальный интерфейс Wi-Fi для теста.
 *
 * @returns {Promise<string>} Адрес устройства.
 */
export const wifiAddress = async () => {
  const state = await NetInfo.fetch();
  const address = state.type === 'wifi' ? state.details.ipAddress : null;

  /** При отсутствии Wi-Fi исключаем отправку через мобильную сеть. */
  if (!address || !local(address))
    throw new Error('Для теста нужна локальная сеть Wi-Fi с IPv4.');

  return address;
};

/** Возвращает полученные пакеты с отметкой времени приёма.
 *
 * @param {string} address Адрес интерфейса.
 * @param {(text:string)=>void} status Состояние.
 * @returns {()=>void} Остановка ответчика.
 */
export const listen = (address: string, status: (text: string) => void) => {
  const socket = udp.createSocket({ type: 'udp4' });
  socket.on('error', () =>
    status('Ошибка UDP. Проверьте сеть и перезапустите ответчик.'),
  );
  socket.on('listening', () => status('Ответчик · ' + address));
  socket.on(
    'message',
    (packet: Buffer, remote: { address: string; port: number }) => {
      /** Отвечаем только на пакеты теста из локальной сети. */
      if (
        packet.length !== packetSize ||
        !local(remote.address) ||
        packet.toString('ascii', 0, 4) !== 'WHM1'
      )
        return;

      packet.writeDoubleBE(Date.now(), 16);
      socket.send(packet, 0, packet.length, remote.port, remote.address);
    },
  );
  socket.bind(port, address);
  return () => socket.close();
};

/** Оценивает скорость полезной нагрузки по времени поступления пакетов.
 *
 * @param {number[]} times Время приёма.
 * @returns {number|null} Мбит/с.
 */
export const throughput = (times: number[]) => {
  const span = Math.max(...times) - Math.min(...times);
  return span > 0 ? ((times.length - 1) * packetSize * 8) / span / 1000 : null;
};

/** Измеряет обратный путь UDP и скорость полезной нагрузки между устройствами.
 *
 * @param {string} target Адрес ответчика.
 * @returns {Promise<Probe>} Метрики теста.
 */
export const probe = async (target: string): Promise<Probe> => {
  const address = await wifiAddress();

  /** Два устройства должны иметь разные адреса. */
  if (!local(target) || target === address)
    throw new Error('Укажите локальный IPv4 второго телефона.');

  return new Promise((resolve, reject) => {
    const socket = udp.createSocket({ type: 'udp4' });
    const sent = new Map<number, number>();
    const received = new Map<
      number,
      { rtt: number; upload: number; download: number }
    >();
    const token = Date.now();
    const timeout = setTimeout(() => finish(), 4000);
    let timer: ReturnType<typeof setInterval>;
    let closed = false;

    /** Останавливает отправку и фиксирует только подтверждённые пакеты.
     *
     * @param {string} failure Причина сбоя.
     * @returns {void} Результат.
     */
    const finish = (failure?: string) => {
      /** Последний пакет и таймер могут завершить тест одновременно. */
      if (closed) return;

      closed = true;
      clearInterval(timer);
      clearTimeout(timeout);
      socket.close();

      /** Без ответа нельзя отличить потерю пакетов от недоступного устройства. */
      if (failure || !received.size) {
        reject(
          new Error(
            failure ||
              'Нет ответа. Проверьте адрес и включите ответчик на втором телефоне.',
          ),
        );
        return;
      }

      const values = Array.from(received.values());
      const times = values.map(item => item.rtt);
      resolve({
        target,
        latency: mean(times),
        loss: ((packets - values.length) / packets) * 100,
        jitter: mean(
          times.slice(1).map((value, i) => Math.abs(value - times[i])),
        ),
        upload: throughput(values.map(item => item.upload)),
        download: throughput(values.map(item => item.download)),
      });
    };

    socket.on('error', () => finish('Ошибка UDP. Проверьте подключение.'));
    socket.on(
      'message',
      (packet: Buffer, remote: { address: string; port: number }) => {
        /** Отбрасываем посторонние пакеты, ответы старых тестов и дубликаты. */
        if (
          remote.address !== target ||
          remote.port !== port ||
          packet.length !== packetSize ||
          packet.readDoubleBE(4) !== token
        )
          return;

        const sequence = packet.readUInt32BE(12);
        const start = sent.get(sequence);
        const upload = packet.readDoubleBE(16);
        const download = Date.now();

        /** Сохраняем один ответ на отправленный пакет. */
        if (
          start === undefined ||
          received.has(sequence) ||
          !Number.isFinite(upload) ||
          upload <= 0
        )
          return;

        received.set(sequence, { rtt: download - start, upload, download });

        /** При отсутствии потерь не ждём истечения таймера. */
        if (received.size === packets) finish();
      },
    );
    socket.once('listening', () => {
      timer = setInterval(() => {
        const sequence = sent.size;
        const packet = Buffer.alloc(packetSize);
        packet.write('WHM1');
        packet.writeDoubleBE(token, 4);
        packet.writeUInt32BE(sequence, 12);
        sent.set(sequence, Date.now());
        socket.send(packet, 0, packet.length, port, target, error => {
          if (error) finish('Ошибка отправки UDP.');
        });

        /** После отправки серии ждём только ответы. */
        if (sent.size === packets) clearInterval(timer);
      }, 8);
    });
    socket.bind(0, address);
  });
};
