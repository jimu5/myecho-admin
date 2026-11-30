import React, { Suspense } from 'react';
import { useLocation } from 'react-router-dom';

type BoundaryProps = React.PropsWithChildren<{ pathname: string }>;
type BoundaryState = { pathname: string; failed: boolean };

class RouteErrorBoundary extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { pathname: this.props.pathname, failed: false };

  static getDerivedStateFromProps({ pathname }: BoundaryProps, state: BoundaryState) {
    return pathname === state.pathname ? null : { pathname, failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="admin-loading" role="alert">
          页面加载失败，请重新加载。
          <button type="button" onClick={() => window.location.reload()}>重新加载页面</button>
        </div>
      );
    }
    return this.props.children;
  }
}

const RouteBoundary: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { pathname } = useLocation();
  return (
    <RouteErrorBoundary pathname={pathname}>
      <Suspense fallback={<div className="admin-loading" role="status">正在加载内容…</div>}>
        {children}
      </Suspense>
    </RouteErrorBoundary>
  );
};

export default RouteBoundary;
