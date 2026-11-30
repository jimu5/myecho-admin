import React from 'react';
import { useRequest } from 'ahooks';
import { Button, Tree } from 'antd';
import type { DataNode } from 'antd/lib/tree';

import { category } from '@/utils/apis/category';

import CreateBox from './create_box';

interface props {
  getAllMethod(): Promise<category[]>;
  CreateMethod(arg: any): Promise<any>;
  title?: string;
  subtitle?: string;
}

const Category: React.FC<props> = ( { getAllMethod, CreateMethod, title = '分类管理', subtitle = '创建和整理站点内容分类。' }) => {
  const { data = [], loading, error, run } = useRequest(getAllMethod);
  const nodes = new Map<string, DataNode>(data.map((item) => [item.uid, { key: item.uid, title: item.name, children: [] }]));
  const tree: DataNode[] = [];
  data.forEach(({ uid, father_uid }) => {
    const node = nodes.get(uid)!;
    if (!father_uid) tree.push(node);
    else nodes.get(father_uid)?.children?.push(node);
  });

  return (
    <div className="admin-page category-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">{title}</h1>
          <p className="admin-page-subtitle">{subtitle}</p>
        </div>
      </div>
      <div className="admin-panel category-create-panel">
        <CreateBox CreateMethod={CreateMethod} data={data} runAsync={run} />
      </div>
      <div className="admin-panel category-tree-panel">
        {error && <div role="alert">分类加载失败。 <Button onClick={run} loading={loading}>重新加载</Button></div>}
        {loading && !tree.length && <div role="status">正在加载分类…</div>}
        {!loading && !error && !tree.length && <div className="admin-empty">暂无分类</div>}
        {tree.length > 0 && <Tree treeData={tree} />}
      </div>
    </div>
  );
};

export default Category;
