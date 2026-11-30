import React from "react"
import { Upload } from "antd"
import type { UploadFile as UploadItem, UploadProps } from 'antd';
import { CloseOutlined, InboxOutlined } from "@ant-design/icons"

import { getAuthHeaders } from "@/utils/myaxios"
import AdminNavLink from '@/routers/AdminNavlink';

const { Dragger } = Upload
type UploadResponse = { code: number; msg?: string; data?: { id: number; url?: string } };

const UploadFile: React.FC = () => {
  const [files, setFiles] = React.useState<UploadItem<UploadResponse>[]>([]);
  const done = files.filter(file => file.status === 'done').length;
  const uploading = files.filter(file => file.status === 'uploading').length;
  const failed = files.filter(file => file.status === 'error').length;
  const updateFiles: UploadProps<UploadResponse>['onChange'] = ({ fileList }) => {
    setFiles(fileList.map(file => {
      if (file.status !== 'done') return file;
      if (file.response?.code === 0 && file.response.data?.id) {
        return { ...file, url: file.response.data.url };
      }
      return { ...file, status: 'error', error: new Error(file.response?.msg || '服务器未确认上传，请重新选择文件。') };
    }));
  };
  return (
    <div className="admin-page upload-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">上传文件</h1>
        </div>
        <AdminNavLink to="mos/files">查看文件</AdminNavLink>
      </div>
      <div className="admin-panel upload-panel">
      <Dragger
        action="/mos/files/upload"
        headers={getAuthHeaders()}
        multiple
        fileList={files}
        onChange={updateFiles}
        showUploadList={{ removeIcon: <CloseOutlined aria-hidden="true" /> }}
        locale={{ removeFile: '移出上传列表', uploadError: '上传失败，请重新选择文件。' }}
      >
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p className="ant-upload-text">点击选择文件，或拖到这里上传</p>
        <p className="ant-upload-hint">
          可以一次选择多个文件
        </p>
      </Dragger>
      {files.length > 0 && <p role="status">
        已上传 {done} 个
        {uploading > 0 && ` · 上传中 ${uploading} 个`}
        {failed > 0 && ` · 失败 ${failed} 个，请重新选择失败的文件`}
      </p>}
      </div>
    </div>
  )
}

export default UploadFile
