import { PDFDocument } from 'pdf-lib';
import { captureRef } from 'react-native-view-shot';
import type { View, ScrollView } from 'react-native';
import type { RefObject } from 'react';
import { read, write } from './documents.service';

/** Получает локальную копию выбранного файла.
 *
 * @param {boolean} image Формат файла.
 * @returns {Promise<string>} Изображение или текст проекта.
 */
export const readFile = async (image: boolean) => {
  const content = await read(image);

  /** Для подложки поддерживаются PNG и JPEG. */
  if (image && !content.startsWith('iVBOR') && !content.startsWith('/9j/'))
    throw new Error('Выберите PNG или JPEG.');

  return image
    ? 'data:image/' +
        (content.startsWith('iVBOR') ? 'png' : 'jpeg') +
        ';base64,' +
        content
    : content;
};

/** Передаёт файл системному диалогу сохранения.
 *
 * @param {string} name Название.
 * @param {string} mimeType Тип файла.
 * @param {string} content Текст или Base64.
 * @returns {Promise<void>} Завершение экспорта.
 */
export const writeFile = async (
  name: string,
  mimeType: string,
  content: string,
) => {
  await write(name, mimeType, content);
};

/** Сохраняет карту или многостраничный отчёт с русскими подписями.
 *
 * @param {RefObject<View|null>} ref Отображаемые данные.
 * @param {boolean} pdf Формат.
 * @returns {Promise<void>} Завершение экспорта.
 */
export const capture = async (
  ref: RefObject<View | ScrollView | null>,
  pdf: boolean,
) => {
  const png = await captureRef(ref, {
    format: 'png',
    result: 'base64',
    snapshotContentContainer: pdf,
  });

  /** PNG сохраняет видимый фрагмент карты. */
  if (!pdf) return writeFile('heatmap.png', 'image/png', png);

  const document = await PDFDocument.create();
  const image = await document.embedPng(png);
  const height = (image.height * 555) / image.width;
  for (let offset = 0; offset < height; offset += 800) {
    const page = document.addPage([595, 842]);
    page.drawImage(image, {
      x: 20,
      y: 822 - height + offset,
      width: 555,
      height,
    });
  }
  await writeFile(
    'report.pdf',
    'application/pdf',
    await document.saveAsBase64(),
  );
};
