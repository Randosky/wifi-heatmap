import { PDFDocument } from 'pdf-lib';
import { captureRef } from 'react-native-view-shot';
import { capture, readFile } from '../src/storage/files.service';
import { read, write } from '../src/storage/documents.service';

jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('../src/storage/documents.service', () => ({
  read: jest.fn(),
  write: jest.fn(),
}));

const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

it('сохраняет карту как PNG и открывает её как подложку', async () => {
  jest.mocked(captureRef).mockResolvedValue(png);
  await capture({ current: null }, false);
  expect(write).toHaveBeenCalledWith('heatmap.png', 'image/png', png);
  jest.mocked(read).mockResolvedValue(png);
  expect(await readFile(true)).toBe('data:image/png;base64,' + png);
});

it('создаёт читаемый PDF по снимку прокручиваемого отчёта', async () => {
  jest.mocked(captureRef).mockResolvedValue(png);
  await capture({ current: null }, true);
  const [name, mime, content] = jest.mocked(write).mock.calls.at(-1)!;
  expect([name, mime]).toEqual(['report.pdf', 'application/pdf']);
  expect((await PDFDocument.load(content)).getPageCount()).toBe(1);
  expect(captureRef).toHaveBeenLastCalledWith(
    { current: null },
    expect.objectContaining({ snapshotContentContainer: true }),
  );
});

it('отклоняет посторонний формат вместо подложки', async () => {
  jest.mocked(read).mockResolvedValue('invalid');
  await expect(readFile(true)).rejects.toThrow('PNG или JPEG');
});
