import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import CreateBox from './create_box';

jest.mock('ahooks', () => {
  const React = require('react');
  return {
    useSafeState: React.useState,
  };
});

jest.mock('antd', () => {
  const Select: any = ({ children, onChange }: any) => (
    <div>
      <button onClick={() => onChange('root')}>select-root</button>
      {children}
    </div>
  );
  Select.Option = ({ children }: any) => <span>{children}</span>;

  return {
    Select,
    Button: ({ children, htmlType, disabled }: any) => <button type={htmlType} disabled={disabled}>{children}</button>,
    Input: (props: any) => <input {...props} />,
    notification: {
      success: jest.fn(),
    },
  };
});

describe('Category CreateBox', () => {
  test('creates category and refreshes list', async () => {
    const CreateMethod = jest.fn().mockResolvedValue({});
    const runAsync = jest.fn();
    render(
      <CreateBox
        data={[
          { uid: 'root', name: 'Root', father_uid: '' } as any,
          { uid: 'child', name: 'Child', father_uid: 'root' } as any,
        ]}
        runAsync={runAsync}
        CreateMethod={CreateMethod}
      />
    );

    fireEvent.click(screen.getByText('select-root'));
    fireEvent.change(screen.getByLabelText('分类名'), { target: { value: 'New Category' } });
    fireEvent.click(screen.getByText('创建'));

    await waitFor(() =>
      expect(CreateMethod).toHaveBeenCalledWith({ name: 'New Category', father_uid: 'root' })
    );
    expect(runAsync).toHaveBeenCalled();
    expect(screen.getByText(/Root/)).toBeInTheDocument();
    expect(screen.queryByText(/Child/)).not.toBeInTheDocument();
  });

  test('blocks empty and pending submissions, preserving a root-category draft for retry', async () => {
    let reject!: () => void;
    const create = jest.fn().mockReturnValueOnce(new Promise((_, fail) => { reject = fail; })).mockResolvedValue({});
    render(<CreateBox data={[]} CreateMethod={create} runAsync={jest.fn()} />);
    const input = screen.getByLabelText('分类名');
    const submit = screen.getByRole('button', { name: '创建' });
    fireEvent.change(input, { target: { value: '  ' } });
    expect(submit).toBeDisabled();
    fireEvent.change(input, { target: { value: '  Notes  ' } });
    fireEvent.click(submit);
    expect(input).toBeDisabled();
    fireEvent.click(submit);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ name: 'Notes', father_uid: null });
    await act(async () => reject());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(input).toHaveValue('  Notes  ');
    fireEvent.click(submit);
    await waitFor(() => expect(input).toHaveValue(''));
  });
});
