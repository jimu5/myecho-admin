import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import LinkALL from './index';
import { LinkAPI } from '@/utils/apis/link';

jest.mock('@/utils/apis/link', () => ({
  LinkAPI: {
    getAll: jest.fn(),
    delete: jest.fn(),
    put: jest.fn(),
  },
}), { virtual: true });

jest.mock('./modalCreate', () => ({ open, initialLink, setOpen, okCallBack }: any) =>
  open ? (
    <div role="dialog">
      <span>{initialLink ? `editing ${initialLink.name}` : 'mock create modal'}</span>
      <button
        onClick={() => {
          okCallBack();
          setOpen(false);
        }}
      >
        modal ok
      </button>
    </div>
  ) : null
);

jest.mock('antd', () => ({
  Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
  Popconfirm: ({ children, onConfirm }: any) => (
    <span>
      {children}
      <button onClick={onConfirm}>confirm delete</button>
    </span>
  ),
  Space: ({ children }: any) => <span>{children}</span>,
  message: {
    success: jest.fn(),
  },
  Table: ({ columns, dataSource, loading, scroll }: any) => {
    const actionColumn = columns.find((column: any) => column.key === 'actions');

    return (
      <div
        data-testid="link-table"
        data-loading={loading ? 'true' : 'false'}
        data-scroll-x={scroll?.x}
      >
        {dataSource.map((row: any) => (
          <div key={row.id}>
            <span>{row.name}</span>
            {actionColumn.render(null, row)}
          </div>
        ))}
      </div>
    );
  },
}));

const renderLinkALL = async () => {
  await act(async () => {
    render(<LinkALL />);
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('LinkALL', () => {
  const links = [
    {
      id: 1,
      name: 'Go',
      description: 'Go site',
      url: 'https://go.dev',
      icon_url: 'https://go.dev/icon.png',
      category_uid: 'root',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (LinkAPI.getAll as jest.Mock).mockResolvedValue(links);
    (LinkAPI.delete as jest.Mock).mockResolvedValue({});
    (LinkAPI.put as jest.Mock).mockResolvedValue({});
  });

  test('loads and renders link list', async () => {
    await renderLinkALL();

    await waitFor(() => expect(LinkAPI.getAll).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Go')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('link-table')).toHaveAttribute('data-loading', 'false')
    );
    expect(screen.getByTestId('link-table')).toHaveAttribute('data-scroll-x', 'max-content');
  });

  test('opens create modal from create button', async () => {
    await renderLinkALL();
    await screen.findByText('Go');

    await act(async () => {
      fireEvent.click(screen.getByText('创建链接'));
    });

    expect(screen.getByRole('dialog')).toHaveTextContent('mock create modal');
  });

  test('refreshes list after deleting a link', async () => {
    (LinkAPI.getAll as jest.Mock)
      .mockResolvedValueOnce(links)
      .mockResolvedValueOnce([
        {
          ...links[0],
          id: 2,
          name: 'Rust',
        },
      ]);

    await renderLinkALL();
    await screen.findByText('Go');

    await act(async () => {
      fireEvent.click(screen.getByText('confirm delete'));
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => expect(LinkAPI.delete).toHaveBeenCalledWith(1));
    await waitFor(() => expect(LinkAPI.getAll).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Rust')).toBeInTheDocument();
  });

  test('opens the selected link in its editor and reloads the list after saving', async () => {
    await renderLinkALL();
    await screen.findByText('Go');

    fireEvent.click(screen.getByRole('button', { name: '编辑' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('editing Go');
    fireEvent.click(screen.getByText('modal ok'));
    await waitFor(() => expect(LinkAPI.getAll).toHaveBeenCalledTimes(2));
  });
});
