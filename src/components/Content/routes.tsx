import React, { lazy } from 'react';
import { Link } from 'react-router-dom';

const elements = {
  dashboard: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Dashboard')),
  article: {
    write: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Article/Write')),
    all: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Article/All')),
    tag: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Article/Tag')),
    category: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Article/Category')),
  },
  link: {
    all: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Link/ALL')),
    category: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Link/Category')),
  },
  mos: {
    all: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Mos/All')),
    upload: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Mos/Upload')),
  },
  comment: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Comment')),
  setting: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Setting')),
  theme: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Theme')),
  staticPage: lazy(() => import(/* webpackPrefetch:true */ '@/pages/StaticPage')),
  profile: lazy(() => import(/* webpackPrefetch:true */ '@/pages/Profile')),
};

const contentRoutes = [
  {
    path: '',
    element: <elements.dashboard />,
  },
  {
    path: 'article',
    children: [
      {
        path: 'write',
        element: <elements.article.write />,
        children: [
          { path: ':id', element: <elements.article.write /> },
        ],
      },
      {
        path: 'all',
        element: <elements.article.all />,
      },
      {
        path: 'tag',
        element: <elements.article.tag />,
      },
      {
        path: 'category',
        element: <elements.article.category />,
      }
    ],
  },
  {
    path: 'link',
    children: [
      {
        path: 'all',
        element: <elements.link.all />,
      },
      {
        path: 'category',
        element: <elements.link.category />,
      }
    ]
  },
  {
    path: 'mos',
    children: [
      {
        path: 'files',
        element: <elements.mos.all />
      },
      {
        path: "files/upload",
        element: <elements.mos.upload />
      },
    ]
  },
  {
    path: 'comments',
    element: <elements.comment />,
  },
  {
    path: 'setting',
    element: <elements.setting />,
  },
  {
    path: 'theme',
    element: <elements.theme />,
  },
  {
    path: 'static-pages',
    element: <elements.staticPage />,
  },
  {
    path: 'profile',
    element: <elements.profile />,
  },
  {
    path: '*',
    element: (
      <div className="admin-empty">
        <h1 className="admin-page-title">找不到这个页面</h1>
        <Link className="nav-link" to="/admin">返回仪表盘</Link>
      </div>
    ),
  }
];

export default contentRoutes;
