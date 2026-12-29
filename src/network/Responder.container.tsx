import React, { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { wifiAddress, listen } from './network.service';

/** Ответчик UDP активен только на открытом экране настроек. */
export const Responder = () => {
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState('');

  /** Закрывает сокет при уходе с экрана или сворачивании приложения. */
  useEffect(() => {
    /** Для обычного исследования открывать порт не требуется. */
    if (!active) return;

    let alive = true;
    let close: (() => void) | undefined;
    const listener = AppState.addEventListener('change', state => {
      /** После возврата ответчик запускается вручную. */
      if (state !== 'active') setActive(false);
    });
    wifiAddress()
      .then(address => {
        /** Адрес мог прийти уже после отключения. */
        if (alive) close = listen(address, setStatus);
      })
      .catch(error => {
        /** Показываем причину отказа только на активном экране. */
        if (alive) {
          setStatus(
            error instanceof Error ? error.message : 'Ошибка подключения.',
          );
          setActive(false);
        }
      });
    return () => {
      alive = false;
      listener.remove();
      close?.();
    };
  }, [active]);

  return (
    <>
      <Text variant="titleMedium">Тест локальной сети</Text>
      <Text>
        Включите ответчик на втором телефоне в этой же сети. Введите его IPv4 в
        разделе «Исследование».
      </Text>
      <Button
        mode="outlined"
        onPress={() => {
          setStatus('');
          setActive(!active);
        }}
      >
        {active ? 'Выключить ответчик' : 'Включить ответчик'}
      </Button>
      {!!status && <Text>{status}</Text>}
    </>
  );
};
