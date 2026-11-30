import React from 'react';
import { Button, Tag, Input, notification, Popconfirm } from 'antd';
import { PlusOutlined, CloseOutlined } from '@ant-design/icons';
import { useRequest, useSafeState } from 'ahooks';

import { tag, TagApi } from '@/utils/apis/tag';

const TagIndex: React.FC = () => {
  const { data, loading, error, run, mutate } = useRequest(TagApi.getList);
  const [inputVisible, setInputVisible] = useSafeState(false);
  const [inputValue, setInputValue] = useSafeState('');
  const [creating, setCreating] = useSafeState(false);
  const [failed, setFailed] = useSafeState(false);
  const [deleting, setDeleting] = useSafeState<number>();

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = inputValue.trim();
    if (!name || creating) return;
    setCreating(true);
    setFailed(false);
    try {
      await TagApi.create({ name });
      setInputValue('');
      setInputVisible(false);
      notification.success({ message: '添加成功' });
      run();
    } catch {
      setFailed(true);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="admin-page tag-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">文章标签</h1>
          <p className="admin-page-subtitle">维护文章可复用的关键词标签。</p>
        </div>
      </div>
      <div className="admin-panel tag-panel">
      {error && <div role="alert">标签加载失败。 <Button onClick={run} loading={loading}>重新加载</Button></div>}
      {loading && !data && <div role="status">正在加载标签…</div>}
      {data?.map((item: tag) => (
        <Tag key={item.id}>
          {item.name}
          <Popconfirm
            title={`删除标签“${item.name}”？`}
            disabled={deleting !== undefined}
            onConfirm={async () => {
              if (deleting !== undefined) return;
              setDeleting(item.id);
              try {
                await TagApi.delete(item.id);
                mutate((tags) => tags?.filter((tag) => tag.id !== item.id));
                notification.success({ message: '删除成功' });
                run();
              } catch {
                // The API interceptor displays the server's error.
              } finally {
                setDeleting(undefined);
              }
            }}>
            <Button type="text" size="small" className="ant-tag-close-icon" aria-label={`删除标签 ${item.name}`}
              icon={<CloseOutlined />} loading={deleting === item.id} disabled={deleting !== undefined} />
          </Popconfirm>
        </Tag>
      ))}
      {inputVisible && (
        <form onSubmit={create}>
          <Input
            autoFocus
            aria-label="标签名称"
            placeholder="标签名称"
            size="small"
            className="tag-input"
            style={{ width: 'auto' }}
            value={inputValue}
            disabled={creating}
            onChange={(event) => setInputValue(event.target.value)}
          />
          <Button htmlType="submit" size="small" loading={creating} disabled={!inputValue.trim() || creating}>保存标签</Button>
          <Button type="text" size="small" disabled={creating} onClick={() => setInputVisible(false)}>取消</Button>
          {failed && <span role="alert">标签创建失败，请检查后重试。</span>}
        </form>
      )}
      {!inputVisible && (
        <Button type="text" className="site-tag-plus" onClick={() => { setInputVisible(true); setFailed(false); }}>
          <PlusOutlined /> 添加新标签
        </Button>
      )}
      </div>
    </div>
  );
};

export default TagIndex;
