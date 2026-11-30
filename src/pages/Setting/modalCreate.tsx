import { useSafeState } from "ahooks";
import { Space, message, Modal, Input } from "antd";
import React from "react";

import { SettingApi, settingModel } from "@/utils/apis/setting";

interface Props {
  open: boolean;
  initialSetting?: settingModel;
  setOpen: (open: boolean) => void
  okCallBack?: () => void
}

const emptySetting = { key: '', type: '', value: '', is_public: false };
const fields = [['key', '设置键'], ['type', '数据类型'], ['value', '设置值']] as const;

const SettingEditor: React.FC<Props> = ({ open, initialSetting, setOpen, okCallBack }) => {
  const [settingWrite, setSettingWrite] = useSafeState(initialSetting || emptySetting);
  const [description, setDescription] = useSafeState(initialSetting?.description || '');
  const [saving, setSaving] = useSafeState(false);
  const inFlight = React.useRef(false);
  const [failed, setFailed] = useSafeState(false);

  const handleOk = async () => {
    const key = settingWrite.key.trim();
    if (!key || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFailed(false);
    try {
      if (initialSetting) {
        await SettingApi.updateValue(initialSetting.key, settingWrite.value, description, settingWrite.is_public);
      } else {
        await SettingApi.create({ ...settingWrite, key });
      }
      setSettingWrite(emptySetting);
      setOpen(false);
      message.success(initialSetting ? '保存成功' : '创建成功');
      okCallBack?.();
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      title={initialSetting ? `编辑设置“${initialSetting.key}”` : '创建新设置'}
      okText={initialSetting ? '保存' : '创建'}
      open={open}
      onOk={handleOk}
      confirmLoading={saving}
      okButtonProps={{ disabled: saving || !settingWrite.key.trim() }}
      cancelButtonProps={{ disabled: saving }}
      closable={!saving}
      maskClosable={!saving}
      keyboard={!saving}
      onCancel={() => { if (!inFlight.current) setOpen(false); }}
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        {fields.map(([key, label]) => (
          <label key={key}>{label}
            <Input
              placeholder={`设置 ${key}`}
              value={settingWrite[key]}
              readOnly={Boolean(initialSetting) && key !== 'value'}
              disabled={saving}
              onChange={(event) => setSettingWrite({ ...settingWrite, [key]: event.target.value })}
            />
          </label>
        ))}
        {initialSetting && <label>设置描述
          <Input value={description} readOnly={initialSetting.is_system} disabled={saving}
            onChange={(event) => setDescription(event.target.value)} />
        </label>}
        <label>
          <input
            type="checkbox"
            checked={settingWrite.is_public}
            disabled={saving}
            onChange={(e) => setSettingWrite({ ...settingWrite, is_public: e.target.checked })}
          />
          允许公开读取
        </label>
        {failed && <span role="alert">{initialSetting ? '设置保存失败' : '设置创建失败'}，请检查后重试。</span>}
      </Space>
    </Modal>
  )
}

export default SettingEditor;
