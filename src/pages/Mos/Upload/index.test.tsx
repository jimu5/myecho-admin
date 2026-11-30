import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import UploadFile from './index';

jest.mock('@/routers/AdminNavlink', () => ({ to, children }: any) => <a href={`/admin/${to}`}>{children}</a>);

jest.mock(
  '@/utils/apis/mos',
  () => ({
    MosAPI: {
      delete: jest.fn(),
    },
  }),
  { virtual: true }
);

jest.mock(
  '@/utils/myaxios',
  () => ({
    getAuthHeaders: jest.fn(() => ({ Authorization: 'token abc' })),
  }),
  { virtual: true }
);

jest.mock('@ant-design/icons', () => ({
  InboxOutlined: () => <span>inbox icon</span>,
  CloseOutlined: (props: any) => <span {...props} />,
}));

jest.mock('antd', () => ({
  Upload: {
    Dragger: ({ action, headers, multiple, fileList, onRemove, onChange, locale, children }: any) => (
      <div>
        <div data-testid="upload-action">{action}</div>
        <div data-testid="upload-headers">{JSON.stringify(headers)}</div>
        <div data-testid="upload-multiple">{String(multiple)}</div>
        <button onClick={() => onChange({ fileList: [
          { uid: '1', status: 'done', name: 'photo.jpg', response: { code: 0, data: { id: 12, url: '/mos/photo.jpg' } } },
          { uid: '2', status: 'uploading', name: 'next.jpg' },
          { uid: '3', status: 'done', name: 'failed.jpg', response: { code: 1, msg: 'error' } },
        ] })}>update upload queue</button>
        {fileList.map((item: any) => (
          <div key={item.uid} data-testid={item.name}>
            {item.status} {item.url}
            <button aria-label={`${locale.removeFile} ${item.name}`} onClick={() => {
              onRemove?.(item);
              onChange({ fileList: fileList.filter((file: any) => file.uid !== item.uid) });
            }}>移除</button>
          </div>
        ))}
        {children}
      </div>
    ),
  },
}));

const { MosAPI } = jest.requireMock('@/utils/apis/mos');
const { getAuthHeaders: mockGetAuthHeaders } = jest.requireMock('@/utils/myaxios');
const mockDelete = MosAPI.delete as jest.Mock;

describe('UploadFile', () => {
  beforeEach(() => {
    mockDelete.mockClear();
    mockGetAuthHeaders.mockClear();
    mockGetAuthHeaders.mockReturnValue({ Authorization: 'token abc' });
  });

  test('passes auth headers and counts only confirmed uploads as complete', () => {
    render(<UploadFile />);

    expect(screen.getByTestId('upload-action')).toHaveTextContent('/mos/files/upload');
    expect(screen.getByTestId('upload-headers')).toHaveTextContent('token abc');
    expect(screen.getByTestId('upload-multiple')).toHaveTextContent('true');

    fireEvent.click(screen.getByText('update upload queue'));
    expect(screen.getByRole('status')).toHaveTextContent('已上传 1 个 · 上传中 1 个 · 失败 1 个');
    expect(screen.getByTestId('failed.jpg')).toHaveTextContent('error');
    expect(screen.getByTestId('photo.jpg')).toHaveTextContent('/mos/photo.jpg');
    expect(mockGetAuthHeaders).toHaveBeenCalled();
  });

  test('removes completed, pending and failed entries from the queue without deleting stored files', () => {
    render(<UploadFile />);
    fireEvent.click(screen.getByText('update upload queue'));
    for (const name of ['photo.jpg', 'next.jpg', 'failed.jpg']) {
      fireEvent.click(screen.getByRole('button', { name: `移出上传列表 ${name}` }));
      expect(screen.queryByTestId(name)).not.toBeInTheDocument();
    }
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
