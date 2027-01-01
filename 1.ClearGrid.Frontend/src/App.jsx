import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/layout/Sidebar';
import Navbar from './components/layout/Navbar';
import AuthPage from './pages/AuthPage';
import StationManagementPage from './pages/StationManagementPage';
import CleansingChartPage from './pages/CleansingChartPage';
import GridMapPage from './pages/GridMapPage';
import TelemetryControlModal from './components/telemetry/TelemetryControlModal';
import RouteAdvisorWidget from './components/chat/RouteAdvisorWidget';
import { fetchStations, runAutoStreamTickApi } from './services/apiClient';

export default function App() {
    // Đọc trực tiếp từ localStorage khi khởi tạo state để tránh cascading render
    const [user, setUser] = useState(() => {
        try {
            const saved = localStorage.getItem('cleargrid_user');
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    // State dùng chung cho Real-Time Telemetry, Open-Meteo Sandbox và AI Route Highlight
    const [telemetryVersion, setTelemetryVersion] = useState(0);
    const [telemetryModalOpen, setTelemetryModalOpen] = useState(false);
    const [autoStreamEnabled, setAutoStreamEnabled] = useState(false);
    const [modalStations, setModalStations] = useState([]);
    const [routeHighlight, setRouteHighlight] = useState(null);
    const [mapViewMode, setMapViewMode] = useState('GRID');

    const bumpTelemetry = () => setTelemetryVersion((v) => v + 1);

    const openTelemetryModal = async () => {
        if (user?.role !== 'Admin') return;
        const { data } = await fetchStations();
        setModalStations(data);
        setTelemetryModalOpen(true);
    };

    // Chạy nền luồng Auto-Stream 5 giây khi Admin kích hoạt
    useEffect(() => {
        if (!autoStreamEnabled || user?.role !== 'Admin') return;
        const timer = setInterval(async () => {
            try {
                await runAutoStreamTickApi();
                setTelemetryVersion((v) => v + 1);
            } catch {
                // Giữ ổn định nền
            }
        }, 5000);
        return () => clearInterval(timer);
    }, [autoStreamEnabled, user?.role]);

    if (!user) {
        return <AuthPage onLoginSuccess={(u) => setUser(u)} />;
    }

    const handleLogout = () => {
        localStorage.removeItem('cleargrid_user');
        setAutoStreamEnabled(false);
        setTelemetryModalOpen(false);
        setRouteHighlight(null);
        setUser(null);
    };

    const handleApplyRouteHighlight = (advice) => {
        setRouteHighlight(advice);
        setMapViewMode('ROAD');
    };

    return (
        <BrowserRouter>
            <div className="min-h-screen flex bg-slate-950 text-slate-100">
                <Sidebar
                    isOpen={mobileNavOpen}
                    onClose={() => setMobileNavOpen(false)}
                />
                <div className="flex-1 min-w-0 flex flex-col">
                    <Navbar
                        user={user}
                        onLogout={handleLogout}
                        onOpenMenu={() => setMobileNavOpen(true)}
                    />
                    <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
                        <div className="max-w-[1520px] mx-auto">
                            <Routes>
                                <Route
                                    path="/stations"
                                    element={
                                        <StationManagementPage
                                            user={user}
                                            telemetryVersion={telemetryVersion}
                                            onOpenTelemetryModal={openTelemetryModal}
                                        />
                                    }
                                />
                                <Route
                                    path="/cleansing"
                                    element={
                                        <CleansingChartPage
                                            user={user}
                                            telemetryVersion={telemetryVersion}
                                            onOpenTelemetryModal={openTelemetryModal}
                                        />
                                    }
                                />
                                <Route
                                    path="/grid-map"
                                    element={
                                        <GridMapPage
                                            user={user}
                                            telemetryVersion={telemetryVersion}
                                            onOpenTelemetryModal={openTelemetryModal}
                                            viewMode={mapViewMode}
                                            onViewModeChange={setMapViewMode}
                                            routeHighlight={routeHighlight}
                                            onClearRouteHighlight={() => setRouteHighlight(null)}
                                        />
                                    }
                                />
                                <Route path="*" element={<Navigate to="/grid-map" replace />} />
                            </Routes>
                        </div>
                    </main>
                </div>

                {/* Hộp thoại Cảm biến Ảo & Open-Meteo dành riêng cho Admin */}
                {user?.role === 'Admin' && (
                    <TelemetryControlModal
                        isOpen={telemetryModalOpen}
                        onClose={() => setTelemetryModalOpen(false)}
                        stations={modalStations}
                        autoStreamEnabled={autoStreamEnabled}
                        onToggleAutoStream={() => setAutoStreamEnabled((v) => !v)}
                        onTelemetryUpdated={bumpTelemetry}
                    />
                )}

                {/* Chatbot Trợ lý Lộ trình AI Harness (Admin & Viewer đều dùng được) */}
                <RouteAdvisorWidget
                    user={user}
                    onApplyRouteHighlight={handleApplyRouteHighlight}
                />
            </div>
        </BrowserRouter>
    );
}
