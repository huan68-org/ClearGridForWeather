import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/layout/Sidebar';
import Navbar from './components/layout/Navbar';
import AuthPage from './pages/AuthPage';
import StationManagementPage from './pages/StationManagementPage';
import CleansingChartPage from './pages/CleansingChartPage';
import GridMapPage from './pages/GridMapPage';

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

    if (!user) {
        return <AuthPage onLoginSuccess={(u) => setUser(u)} />;
    }

    const handleLogout = () => {
        localStorage.removeItem('cleargrid_user');
        setUser(null);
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
                                <Route path="/stations" element={<StationManagementPage user={user} />} />
                                <Route path="/cleansing" element={<CleansingChartPage user={user} />} />
                                <Route path="/grid-map" element={<GridMapPage user={user} />} />
                                <Route path="*" element={<Navigate to="/grid-map" replace />} />
                            </Routes>
                        </div>
                    </main>
                </div>
            </div>
        </BrowserRouter>
    );
}
