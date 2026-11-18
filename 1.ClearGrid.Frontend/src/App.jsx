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

    if (!user) {
        return <AuthPage onLoginSuccess={(u) => setUser(u)} />;
    }

    return (
        <BrowserRouter>
            <div className="min-h-screen flex bg-slate-950 text-slate-100">
                <Sidebar />
                <div className="flex-1 flex flex-col">
                    <Navbar
                        user={user}
                        onLogout={() => {
                            localStorage.removeItem('cleargrid_user');
                            setUser(null);
                        }}
                    />
                    <main className="flex-1 p-6 overflow-y-auto">
                        <Routes>
                            <Route path="/stations" element={<StationManagementPage />} />
                            <Route path="/cleansing" element={<CleansingChartPage />} />
                            <Route path="/grid-map" element={<GridMapPage />} />
                            <Route path="*" element={<Navigate to="/grid-map" replace />} />
                        </Routes>
                    </main>
                </div>
            </div>
        </BrowserRouter>
    );
}