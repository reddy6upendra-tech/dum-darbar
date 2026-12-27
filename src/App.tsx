import { useEffect, useState } from 'react';
import { useAuthStore } from './state/useAuthStore';
import { HomePage } from './components/home/HomePage';
import { ShopView } from './components/game/ShopView';

type Route =
  | { page: 'home'; joinCode?: string }
  | { page: 'shop'; shopId: string };

function parseLocation(): Route {
  const path = window.location.pathname;
  const joinMatch = path.match(/^\/join\/([A-Za-z0-9-]+)\/?$/);
  if (joinMatch) {
    return { page: 'home', joinCode: joinMatch[1].toUpperCase() };
  }
  const shopMatch = path.match(/^\/shop\/([0-9a-fA-F-]{36})\/?$/);
  if (shopMatch) {
    return { page: 'shop', shopId: shopMatch[1] };
  }
  return { page: 'home' };
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseLocation());
  const { initSession } = useAuthStore();

  useEffect(() => {
    void initSession();
    const onPop = () => setRoute(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [initSession]);

  const navigate = (path: string, next: Route) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(next);
  };

  if (route.page === 'shop') {
    return (
      <ShopView
        shopId={route.shopId}
        onGoHome={() => navigate('/', { page: 'home' })}
        onNavigateShop={(id) => navigate(`/shop/${id}`, { page: 'shop', shopId: id })}
      />
    );
  }

  return (
    <HomePage
      initialJoinCode={route.joinCode}
      onEnterShop={(shopId) => navigate(`/shop/${shopId}`, { page: 'shop', shopId })}
    />
  );
}
