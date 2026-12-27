import { Component, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';

// A stale deployment can leave a tab pointing at a retired chunk. Keep
// navigation usable and let the operator choose when to reload the page.
class PageBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function RouteContent() {
  const { pathname } = useLocation();
  const { t } = useLanguage();
  const retry = (
    <div role="alert" className="flex items-center gap-3 rounded-lg bg-white p-4">
      <span>{t('common.action_failed')}</span>
      <button type="button" onClick={() => window.location.reload()}
        className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white">
        {t('common.refresh')}
      </button>
    </div>
  );

  return (
    <PageBoundary key={pathname} fallback={retry}>
      <Suspense fallback={<p role="status" className="p-4 text-gray-600">{t('common.loading')}</p>}>
        <Outlet />
      </Suspense>
    </PageBoundary>
  );
}
