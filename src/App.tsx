import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './lib/app-context';
import Login from './screens/Login';
import Claim from './screens/Claim';
import Unwrap from './screens/Unwrap';
import Home from './screens/Home';
import Journal from './screens/Journal';
import Certificate from './screens/Certificate';
import Grove from './screens/Grove';
import Producer from './screens/producer/Producer';
import Splash from './components/Splash';

export default function App() {
  const { tenant, signedIn, trees, current } = useApp();

  if (!tenant) return <Splash />;

  return (
    <Routes>
      <Route path="/producer/*" element={signedIn ? <Producer /> : <Login />} />
      <Route path="/claim" element={signedIn ? <Claim /> : <Login />} />
      <Route path="*" element={<FamilyRoutes signedIn={signedIn} loading={trees === null} hasTree={!!current} unwrapped={!!current?.adoption.unwrapped_at || !current?.adoption.gift_from} />} />
    </Routes>
  );
}

function FamilyRoutes({ signedIn, loading, hasTree, unwrapped }: { signedIn: boolean; loading: boolean; hasTree: boolean; unwrapped: boolean }) {
  if (!signedIn) return <Login />;
  if (loading) return <Splash />;
  if (!hasTree) return <Claim />;
  if (!unwrapped) return <Unwrap />;
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/journal" element={<Journal />} />
      <Route path="/certificate" element={<Certificate />} />
      <Route path="/grove" element={<Grove />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
