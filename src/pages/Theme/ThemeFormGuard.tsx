import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Modal } from 'antd';
import { useBlocker } from 'react-router-dom';

export interface ThemeFormActions {
  close: () => void;
  saved: () => void;
}

interface Props {
  actions: React.RefObject<ThemeFormActions | null>;
  changed: () => boolean;
  saving: boolean;
  close: () => void;
}

export default function ThemeFormGuard({ actions, changed, saving, close }: Props) {
  const [closing, setClosing] = useState(false);
  const saved = useRef(false);
  const blocked = () => !saved.current && (saving || changed());
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    currentLocation.pathname !== nextLocation.pathname && blocked());

  useImperativeHandle(actions, () => ({
    close() {
      if (saving) return;
      if (changed()) setClosing(true);
      else close();
    },
    saved() {
      saved.current = true;
      if (blocker.state === 'blocked') blocker.proceed();
    },
  }));

  useEffect(() => {
    const protect = (event: BeforeUnloadEvent) => {
      if (!blocked()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  });

  return (
    <Modal
      open={closing || blocker.state === 'blocked'}
      title={saving ? '正在保存主题' : '放弃未保存的主题修改？'}
      okText="放弃修改"
      cancelText="继续编辑"
      okButtonProps={{ danger: true, disabled: saving }}
      cancelButtonProps={{ autoFocus: true }}
      onOk={() => {
        if (saving) return;
        setClosing(false);
        if (blocker.state === 'blocked') blocker.proceed();
        else close();
      }}
      onCancel={() => {
        setClosing(false);
        if (blocker.state === 'blocked') blocker.reset();
      }}
    >
      {saving ? '请等待本次保存完成。' : '离开后将丢弃这次编辑。'}
    </Modal>
  );
}
