import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import YellowCautionModal from './components/YellowCautionModal';
import ErrorBoundary from './components/ErrorBoundary';
import DashboardPage from './pages/DashboardPage';
import CommunityUpdatesPage from './pages/CommunityUpdatesPage';
import AboutPage from './pages/AboutPage';
import { isSupabaseConfigured } from './lib/supabaseClient';
import { fetchFloodData } from './services/floodService';
import { MANUAL_AREAS } from './utils/maps';

export default function App() {
  const [startLoc, setStartLoc] = useState({
    lat: MANUAL_AREAS[0].lat,
    lng: MANUAL_AREAS[0].lng,
    label: MANUAL_AREAS[0].label,
  });
  const [destLoc, setDestLoc] = useState({
    lat: MANUAL_AREAS[2].lat,
    lng: MANUAL_AREAS[2].lng,
    label: MANUAL_AREAS[2].label,
  });

  const [demoMode, setDemoMode] = useState(!isSupabaseConfigured);
  const [roads, setRoads] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const [journey, setJourney] = useState(null);
  const [showAlternativeOnMap, setShowAlternativeOnMap] = useState(false);
  const [yellowContinued, setYellowContinued] = useState(false);
  const [yellowViewAltTrigger, setYellowViewAltTrigger] = useState(0);
  const [yellowModalRoad, setYellowModalRoad] = useState(null);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await fetchFloodData({ demoMode, userLocation: startLoc });
      setRoads(res.roads);
      setLastUpdated(new Date().toISOString());
      setDataError('');
    } catch (err) {
      setDataError(err.message || 'Failed to load flood reports.');
    } finally {
      setLoadingData(false);
    }
  }, [demoMode, startLoc]);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 15000);
    return () => clearInterval(timer);
  }, [loadData]);

  const handleSwapLocations = () => {
    setStartLoc(destLoc);
    setDestLoc(startLoc);
    setJourney(null);
    setShowAlternativeOnMap(false);
  };

  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-canvas text-ink">
        <Navbar
          demoMode={demoMode}
          onToggleDemoMode={() => setDemoMode((v) => !v)}
          isSupabaseConfigured={isSupabaseConfigured}
        />

        <main className="flex-1">
          <ErrorBoundary>
            <Routes>
            <Route
              path="/"
              element={
                <DashboardPage
                  roads={roads}
                  startLoc={startLoc}
                  destLoc={destLoc}
                  onChangeStart={(loc) => {
                    setStartLoc(loc);
                    setJourney(null);
                    setShowAlternativeOnMap(false);
                  }}
                  onChangeDest={(loc) => {
                    setDestLoc(loc);
                    setJourney(null);
                    setShowAlternativeOnMap(false);
                  }}
                  onSwapLocations={handleSwapLocations}
                  journey={journey}
                  setJourney={setJourney}
                  showAlternativeOnMap={showAlternativeOnMap}
                  setShowAlternativeOnMap={setShowAlternativeOnMap}
                  yellowContinued={yellowContinued}
                  setYellowContinued={setYellowContinued}
                  yellowViewAltTrigger={yellowViewAltTrigger}
                  onTriggerYellowPopup={(road) => setYellowModalRoad(road)}
                  demoMode={demoMode}
                  onDataUpdated={loadData}
                  lastUpdated={lastUpdated}
                  loading={loadingData}
                  error={dataError}
                />
              }
            />
            <Route
              path="/community"
              element={
                <CommunityUpdatesPage
                  roads={roads}
                  demoMode={demoMode}
                  onDataUpdated={loadData}
                />
              }
            />
            <Route path="/about" element={<AboutPage />} />
            </Routes>
          </ErrorBoundary>
        </main>

        <footer className="bg-white border-t border-slate-200 py-4 px-4 text-center text-xs text-ink-muted">
          FLOODGUARD 2.0 · Road Safety &amp; Flood Awareness Portal · Google Maps does not
          independently detect flooded roads.
        </footer>

        <YellowCautionModal
          road={yellowModalRoad}
          onClose={() => setYellowModalRoad(null)}
          onShowAlternativeRoute={() => {
            setYellowViewAltTrigger((n) => n + 1);
            setYellowModalRoad(null);
          }}
          onContinueWithoutRerouting={() => {
            setYellowContinued(true);
            setShowAlternativeOnMap(false);
            setYellowModalRoad(null);
          }}
        />
      </div>
    </BrowserRouter>
  );
}
