import React from 'react';
import { Button, Card, Col, List, Row, Statistic, Tag } from 'antd';
import dayjs from 'dayjs';
import { useRequest } from 'ahooks';

import { article, canPreviewArticle, getArticleStatusLabel } from '@/utils/apis/article';
import { DashboardApi } from '@/utils/apis/dashboard';
import AdminNavLink from '@/routers/AdminNavlink';

const Dashboard: React.FC = () => {
  const { data, loading, error, run } = useRequest(DashboardApi.get);
  const recentArticles = (data?.recent_articles || []) as article[];
  const popularArticles = (data?.popular_articles || []) as article[];
  const scheduledArticles = (data?.scheduled_articles || []) as article[];

  return (
    <div className="admin-page dashboard-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">仪表盘</h1>
          <p className="admin-page-subtitle">快速查看文章、草稿和待审评论的最新状态。</p>
        </div>
        <AdminNavLink to="article/write">写新文章</AdminNavLink>
      </div>
      {error && <div className="admin-panel" role="alert">仪表盘数据加载失败。 <Button onClick={run} loading={loading}>重新加载</Button></div>}
      {(!error || data) && <>
      <Row gutter={[16, 16]}>
        <Col xs={24} md={6}>
          <Card className="dashboard-stat-card dashboard-stat-card--articles" loading={loading}>
            <Statistic title="文章总数" value={data?.article_count || 0} />
          </Card>
        </Col>
        <Col xs={24} md={6}>
          <Card className="dashboard-stat-card dashboard-stat-card--drafts" loading={loading}>
            <Statistic title="草稿" value={data?.draft_count || 0} />
          </Card>
        </Col>
        <Col xs={24} md={6}>
          <Card className="dashboard-stat-card dashboard-stat-card--comments" loading={loading}>
            <Statistic title="待审评论" value={data?.pending_comment_count || 0} />
          </Card>
        </Col>
        <Col xs={24} md={6}>
          <Card className="dashboard-stat-card" loading={loading}>
            <Statistic title="未来 7 天定时发布" value={data?.scheduled_count || 0} />
          </Card>
        </Col>
      </Row>
      <Row gutter={[16, 16]} className="dashboard-feed-grid">
        <Col xs={24} md={12}>
          <Card title="阅读数据" loading={loading}>
            <Row gutter={16}>
              <Col span={12}><Statistic title="近 7 天" value={data?.view_count_7_days || 0} suffix="次" /></Col>
              <Col span={12}><Statistic title="近 30 天" value={data?.view_count_30_days || 0} suffix="次" /></Col>
            </Row>
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card title="评论数据" loading={loading}>
            <Row gutter={16}>
              <Col span={12}><Statistic title="近 7 天" value={data?.comment_count_7_days || 0} suffix="条" /></Col>
              <Col span={12}><Statistic title="近 30 天" value={data?.comment_count_30_days || 0} suffix="条" /></Col>
            </Row>
          </Card>
        </Col>
      </Row>
      <Row gutter={[16, 16]} className="dashboard-feed-grid">
        <Col span={24}>
          <Card
            className="dashboard-feed-card"
            title="未来 7 天定时发布"
            extra={<AdminNavLink to="article/all">查看全部</AdminNavLink>}
            loading={loading}>
            <List
              dataSource={scheduledArticles}
              locale={{ emptyText: '未来 7 天暂无定时发布。' }}
              renderItem={(item) => (
                <List.Item actions={[<AdminNavLink to={`article/write/${item.id}`}>编辑</AdminNavLink>]}>
                  <List.Item.Meta
                    title={item.title}
                    description={dayjs(item.post_time).format('YYYY-MM-DD HH:mm')}
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>
      <Row gutter={[16, 16]} className="dashboard-feed-grid">
        <Col xs={24} lg={12}>
          <Card
            className="dashboard-feed-card"
            title="最近文章"
            extra={<AdminNavLink to="article/all">查看全部</AdminNavLink>}
            loading={loading}>
            <List
              dataSource={recentArticles}
              locale={{
                emptyText: (
                  <div className="admin-empty">
                    <strong>暂无文章</strong>
                    <span>发布第一篇文章后会显示在这里。</span>
                  </div>
                ),
              }}
              renderItem={(item) => (
                <List.Item actions={[<AdminNavLink to={`article/write/${item.id}`}>编辑</AdminNavLink>]}>
                  <List.Item.Meta
                    title={canPreviewArticle(item.status, item.post_time) ? (
                      <a href={`/articles/${item.id}`} target="_blank" rel="noreferrer">{item.title}</a>
                    ) : item.title}
                    description={<span>{dayjs(item.post_time).format('YYYY-MM-DD HH:mm')} · <Tag>{getArticleStatusLabel(item.status, item.post_time)}</Tag></span>}
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            className="dashboard-feed-card"
            title="热门文章"
            extra={<AdminNavLink to="article/all">查看全部</AdminNavLink>}
            loading={loading}>
            <List
              dataSource={popularArticles}
              locale={{
                emptyText: (
                  <div className="admin-empty">
                    <strong>暂无热门文章</strong>
                    <span>文章产生阅读后会显示在这里。</span>
                  </div>
                ),
              }}
              renderItem={(item) => (
                <List.Item actions={[<AdminNavLink to={`article/write/${item.id}`}>编辑</AdminNavLink>]}>
                  <List.Item.Meta
                    title={canPreviewArticle(item.status, item.post_time) ? (
                      <a href={`/articles/${item.id}`} target="_blank" rel="noreferrer">{item.title}</a>
                    ) : item.title}
                    description={`${item.read_count || 0} 次阅读 · ${item.comment_count || 0} 条评论`}
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>
      </>}
    </div>
  );
};

export default Dashboard;
