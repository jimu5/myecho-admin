import React from 'react';
import { connect } from 'react-redux';
import { useRoutes } from 'react-router-dom';

import routerMap from '@/routers/routerMap';
import RouteBoundary from '@/components/Content/RouteBoundary';
import './App.css';

const App: React.FC = () => {
  const elements = useRoutes(routerMap);
  return <RouteBoundary>{elements}</RouteBoundary>;
};

export default connect()(App);
