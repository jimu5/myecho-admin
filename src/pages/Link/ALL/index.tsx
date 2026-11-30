import React from "react";
import { message, Popconfirm, Space, Button, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useRequest, useSafeState } from "ahooks";

import { LinkAPI, Link } from "@/utils/apis/link";

import LinkEditor from "./modalCreate";

const LinkALL: React.FC = () => {

  const [editor, setEditor] = useSafeState<{ link?: Link }>();
  const [deleting, setDeleting] = useSafeState<number>();
  const { data: dataSource = [], loading, error, mutate, run: refreshLinks } = useRequest(
    () => LinkAPI.getAll().then((data: any): Link[] => data || [])
  );

  const columns: ColumnsType<Link> = [
    {
      title: '链接名称',
      dataIndex: 'name',
      width: 140,
    },
    {
      title: '链接描述',
      dataIndex: 'description',
      width: 100,
    },
    {
      title: '链接地址',
      dataIndex: 'url',
    },
    {
      title: '链接图像地址',
      dataIndex: 'icon_url',
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, data) => (
        <Space size={"middle"}>
          <Button
            key="editable"
            type="link"
            disabled={deleting !== undefined}
            onClick={() => setEditor({ link: data })}
          >
            编辑
          </Button>
          <Popconfirm
            title={`删除友链“${data.name}”？`}
            disabled={deleting !== undefined}
            onConfirm={async () => {
              if (deleting !== undefined) return;
              setDeleting(data.id);
              try {
                await LinkAPI.delete(data.id);
                mutate((links) => links?.filter((link) => link.id !== data.id));
                message.success("删除成功");
                refreshLinks();
              } catch {
                // The API interceptor displays the server's error; keep the row for a retry.
              } finally {
                setDeleting(undefined);
              }
            }}
          >
            <Button type="link" danger loading={deleting === data.id} disabled={deleting !== undefined}>删除</Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  return (
    <div className="admin-table-page link-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">友链管理</h1>
          <p className="admin-page-subtitle">维护站点展示的外部链接、描述和封面图片。</p>
        </div>
      </div>
      <div className="admin-toolbar">
        <Button onClick={() => setEditor({})}>创建链接</Button>
      </div>
      {editor && <LinkEditor open initialLink={editor.link} setOpen={() => setEditor(undefined)} okCallBack={refreshLinks} />}
      <div className="admin-table-card">
        {error && <div role="alert">友链列表加载失败。 <Button onClick={refreshLinks} loading={loading}>重新加载</Button></div>}
        <Table
          rowKey="id"
          columns={columns}
          dataSource={dataSource}
          pagination={false}
          loading={loading}
          scroll={{ x: 'max-content' }}
        />
      </div>
    </div>
  );
}

export default LinkALL;
