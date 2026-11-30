import React from 'react';
import { Select, Button, Input, notification } from 'antd';
import { useSafeState } from 'ahooks';

import { category } from '@/utils/apis/category';

const { Option } = Select;

interface Props {
  data: category[];
  runAsync: () => void;
  CreateMethod(arg: { name: string; father_uid: string | null }): Promise<unknown>;
}

const CreateBox: React.FC<Props> = ({ data, runAsync, CreateMethod }) => {
  const [name, setName] = useSafeState('');
  const [parent, setParent] = useSafeState('');
  const [creating, setCreating] = useSafeState(false);
  const [failed, setFailed] = useSafeState(false);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || creating) return;
    setCreating(true);
    setFailed(false);
    try {
      await CreateMethod({ name: name.trim(), father_uid: parent || null });
      setName('');
      notification.success({ message: '添加成功' });
      runAsync();
    } catch {
      setFailed(true);
    } finally {
      setCreating(false);
    }
  };

  return (
    <form className="category-create-box" onSubmit={create}>
      <label htmlFor="category-parent">父级分类</label>
      <Select
        id="category-parent"
        value={parent}
        disabled={creating}
        style={{
          width: '200px',
        }}
        onChange={setParent}>
        <Option value="">无父分类</Option>
        {data
          .filter((item: category) => item.father_uid === "" || item.father_uid === null)
          .map((item: category) => (
            <Option key={item.uid}> {item.name} </Option>
          ))}
      </Select>
      <label htmlFor="category-name">分类名</label>
      <Input
        id="category-name"
        value={name}
        disabled={creating}
        style={{
          width: '200px',
          marginRight: '20px',
        }}
        onChange={(e) => setName(e.target.value)} />
      <Button htmlType="submit" loading={creating} disabled={creating || !name.trim()}>创建</Button>
      {failed && <span role="alert">分类创建失败，请检查后重试。</span>}
    </form>
  );
};

export default CreateBox;
