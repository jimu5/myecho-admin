import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Input, Modal, Segmented, Spin } from 'antd';
import { getThemeErrorMessage, ThemeApi } from '@/utils/apis/theme';
import type { themeModel } from '@/utils/apis/theme';

interface ModalPreviewProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  theme: themeModel | null;
}

type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

const previewWidths: Record<PreviewViewport, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '390px',
};

const ModalPreview: React.FC<ModalPreviewProps> = ({ open, setOpen, theme }) => {
  const [frame, setFrame] = useState<{ url: string; version: number; loading: boolean } | null>(null);
  const [previewPath, setPreviewPath] = useState('/');
  const [tokenLoading, setTokenLoading] = useState(false);
  const [error, setError] = useState('');
  const [pathInvalid, setPathInvalid] = useState(false);
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const requestVersion = useRef(0);
  const previewSession = useRef(false);
  const clearing = useRef<Promise<unknown> | null>(null);
  const themeId = theme?.id;

  const loadPreview = useCallback(async (value: string) => {
    if (!themeId) return;
    const path = value.trim() || '/';
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || path.includes('\0')) {
      setPathInvalid(true);
      return;
    }
    const version = ++requestVersion.current;
    setPathInvalid(false);
    setError('');
    setPreviewPath(path);
    setTokenLoading(true);
    try {
      if (clearing.current) await clearing.current;
      if (version !== requestVersion.current) return;
      const data: any = await ThemeApi.previewToken(themeId, path);
      if (version === requestVersion.current) {
        setFrame({ url: data.preview_url, version, loading: true });
      }
    } catch (error) {
      if (version === requestVersion.current) {
        setError('预览加载失败：' + getThemeErrorMessage(error));
      }
    } finally {
      if (version === requestVersion.current) {
        setTokenLoading(false);
      }
    }
  }, [themeId]);

  const endPreview = useCallback(() => {
    if (!previewSession.current) return;
    previewSession.current = false;
    requestVersion.current += 1;
    clearing.current = ThemeApi.clearPreview().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!open || !themeId) return;
    previewSession.current = true;
    setFrame(null);
    void loadPreview('/');
    return endPreview;
  }, [open, themeId, loadPreview, endPreview]);

  const handleCancel = () => {
    endPreview();
    setFrame(null);
    setOpen(false);
  };

  if (!theme) return null;

  return (
    <Modal
      title={`${theme?.display_name} 预览`}
      open={open}
      onCancel={handleCancel}
      footer={null}
      width={960}
      className="theme-preview-modal"
    >
      <div className="theme-preview-toolbar">
        <Input.Search
          aria-label="预览页面路径"
          aria-invalid={pathInvalid}
          aria-describedby={pathInvalid ? 'theme-preview-error' : undefined}
          value={previewPath}
          onChange={(event) => {
            setPreviewPath(event.target.value);
            setPathInvalid(false);
            setError('');
          }}
          onSearch={loadPreview}
          enterButton={error ? '重新加载' : '加载页面'}
          className="theme-preview-path"
        />
        <Segmented
          className="theme-preview-device-control"
          aria-label="预览设备尺寸"
          value={viewport}
          options={[
            { label: '桌面', value: 'desktop' },
            { label: '平板', value: 'tablet' },
            { label: '手机', value: 'mobile' },
          ]}
          onChange={(value) => setViewport(value as PreviewViewport)}
        />
      </div>
      {(pathInvalid || error) && <p id="theme-preview-error" role="alert">
        {pathInvalid ? '请输入以 / 开头的站内路径，例如 /archive。' : error}
      </p>}
      <div className="theme-preview-frame" aria-busy={tokenLoading || Boolean(frame?.loading)}>
        <div className="theme-preview-viewport" style={{ maxWidth: previewWidths[viewport] }}>
          <Spin spinning={tokenLoading || Boolean(frame?.loading)} style={{ width: '100%' }}>
            {frame && (
              <iframe
                key={frame.version}
                src={frame.url}
                className="theme-preview-iframe"
                title={`${theme.display_name} 预览`}
                onLoad={() => setFrame((current) => current?.version === frame.version
                  ? { ...current, loading: false } : current)}
              />
            )}
          </Spin>
        </div>
      </div>
    </Modal>
  );
};

export default ModalPreview;
