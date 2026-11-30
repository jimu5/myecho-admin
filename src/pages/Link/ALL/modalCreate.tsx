import React from "react";
import { isAxiosError } from "axios";
import { useRequest, useSafeState } from "ahooks";
import { Button, Space, message, Modal, Input, TreeSelect } from "antd";

import { LinkAPI, Link } from "@/utils/apis/link";
import { CategoryApi } from "@/utils/apis/category";

interface Props {
  open: boolean;
  initialLink?: Link;
  setOpen: (open: boolean) => void
  okCallBack?: () => void
}

const linkFields = [
  ['name', '链接名', '链接名'],
  ['description', '链接描述', '链接描述'],
  ['url', '链接地址', '链接地址（例：https://example.com）'],
  ['icon_url', '链接图像地址', '链接图像地址（可选）'],
] as const;

function linkAddress(value: string) {
  const address = value.trim();
  try {
    return new URL(address.includes('://') ? address : `https://${address}`).href;
  } catch {
    return address;
  }
}

const LinkEditor: React.FC<Props> = ({ open, initialLink, setOpen, okCallBack }) => {
  const [linkWrite, setLinkWrite] = useSafeState<Link | undefined>(initialLink);
  const [saving, setSaving] = useSafeState(false);
  const inFlight = React.useRef(false);
  const [failed, setFailed] = useSafeState(false);
  const [check, setCheck] = useSafeState<'required' | 'checking' | 'missing' | 'found' | 'failed'>();
  const { data: categories, loading, error, run } = useRequest(CategoryApi.getLinkList, { ready: open });
  const canSave = Boolean(linkWrite?.name?.trim() && linkWrite?.url?.trim());
  const busy = saving || check === 'checking';
  const fieldsDisabled = busy || Boolean(check);

  const save = async () => {
    if (!linkWrite || !canSave || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFailed(false);
    setCheck(undefined);
    try {
      if (initialLink) await LinkAPI.put(initialLink.id, linkWrite);
      else await LinkAPI.create(linkWrite);
      setLinkWrite(undefined);
      setOpen(false);
      message.success(initialLink ? '保存成功' : '创建成功');
      okCallBack?.();
    } catch (error) {
      const uncertain = !initialLink && isAxiosError(error) && (!error.response || error.response.status >= 500);
      if (uncertain) setCheck('required');
      else setFailed(true);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const checkList = async () => {
    if (!linkWrite || inFlight.current) return;
    inFlight.current = true;
    setCheck('checking');
    try {
      const links: Link[] = await LinkAPI.getAll().then((data: any) => data || []);
      const found = links.some((link) => link.name.trim() === linkWrite.name.trim()
        && linkAddress(link.url) === linkAddress(linkWrite.url));
      setCheck(found ? 'found' : 'missing');
    } catch {
      setCheck('failed');
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <Modal
      title={initialLink ? `编辑友链“${initialLink.name}”` : '创建新链接'}
      okText={check ? '核对友链列表' : initialLink ? '保存' : '创建'}
      open={open}
      onOk={check ? checkList : save}
      confirmLoading={busy}
      okButtonProps={{ disabled: busy || !canSave }}
      cancelText={check === 'found' ? '返回列表' : undefined}
      cancelButtonProps={{ disabled: busy }}
      closable={!busy}
      maskClosable={!busy}
      keyboard={!busy}
      onCancel={() => {
        if (inFlight.current) return;
        setOpen(false);
        if (check) okCallBack?.();
      }}
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        {linkFields.map(([key, label, placeholder]) => (
          <label key={key}>{label}
            <Input
              placeholder={placeholder}
              value={linkWrite?.[key] ?? ''}
              disabled={fieldsDisabled}
              onChange={(event) => setLinkWrite({ ...linkWrite!, [key]: event.target.value })}
            />
          </label>
        ))}
        <TreeSelect
          aria-label="链接分类"
          placeholder="链接分类（可选）"
          allowClear
          disabled={fieldsDisabled}
          loading={loading}
          value={linkWrite?.category_uid}
          treeDataSimpleMode
          treeData={categories?.map((item) => ({ id: item.uid, pId: item.father_uid || null, title: item.name, value: item.uid }))}
          style={{ width: '100%' }}
          onChange={(value) => {
            setLinkWrite({ ...linkWrite!, category_uid: value });
          }}>
        </TreeSelect>
        {error && <Button onClick={run} size="small">重新加载分类</Button>}
        {failed && <span role="alert">{initialLink ? '链接保存失败' : '链接创建失败'}，请检查后重试。</span>}
        {check && (
          <div role="status">
            {check === 'required' && '链接创建结果待确认，请先核对是否已保存。'}
            {check === 'checking' && '正在核对友链列表…'}
            {check === 'failed' && '暂时无法核对友链列表，请稍后重新核对。'}
            {check === 'found' && '列表已有相同名称和地址的友链。'}
            {check === 'missing' && <>
              列表中未找到相同名称和地址的友链。{' '}
              <Button onClick={save}>未找到，重新创建</Button>
            </>}
          </div>
        )}
      </Space>
    </Modal>
  )
}

export default LinkEditor;
