import React from 'react';
import { useLocation } from 'react-router-dom';
import { LogOut, UserCheck, Menu, RadioTower } from 'lucide-react';

const ROUTE_META = {
    '/stations': {
        title: 'Quản lý Trạm đo Giả lập',
        subtitle: 'Giám sát 6 trạm đo & cách ly trạm phát hiện nhiễu quanh ĐH GTVT'
    },
    '/cleansing': {
        title: 'Biểu đồ Đối chiếu & Lọc nhiễu',
        subtitle: 'Phân tích chuỗi thời gian Raw vs Clean theo pipeline 4 quy tắc'
    },
    '/grid-map': {
        title: 'Bản đồ Ô lưới 3×3 & Cảnh báo Ngập',
        subtitle: 'Nội suy không gian IDW và mô phỏng chỉ số rủi ro giao thông WTII'
    }
};

export default function Navbar({ user, onLogout, onOpenMenu }) {
    const location = useLocation();
    const meta = ROUTE_META[location.pathname] || {
        title: 'Hệ thống Lọc nhiễu Thời tiết & Cảnh báo Ngập cục bộ',
        subtitle: 'ClearGrid Weather Engine · Đại học Giao thông Vận tải'
    };

    return (
        <header className="sticky top-0 z-30 h-16 bg-slate-900/85 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
                <button
                    type="button"
                    onClick={onOpenMenu}
                    aria-label="Mở menu điều hướng"
                    className="lg:hidden p-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 border border-slate-700/80 transition-colors"
                >
                    <Menu className="w-5 h-5" aria-hidden="true" />
                </button>
                <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                        {meta.title}
                    </h2>
                    <p className="hidden sm:block text-xs text-slate-400 truncate">
                        {meta.subtitle}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/80 border border-slate-800 text-xs text-slate-300">
                    <RadioTower className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                    <span>Mock Telemetry</span>
                    <span className="text-slate-600">•</span>
                    <span className="font-mono text-sky-300">5m/tick</span>
                </div>

                <div className="flex items-center gap-2 text-xs sm:text-sm bg-slate-800/80 px-2.5 sm:px-3 py-1.5 rounded-full border border-slate-700/80">
                    <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="font-medium text-slate-100 max-w-[130px] sm:max-w-none truncate">
                        {user?.fullName || 'Khách'}
                    </span>
                    <span className="hidden sm:inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                        {user?.role || 'Admin'}
                    </span>
                </div>

                <button
                    type="button"
                    onClick={onLogout}
                    aria-label="Đăng xuất khỏi hệ thống"
                    className="inline-flex items-center gap-1.5 text-xs font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 px-3 py-2 rounded-lg transition-colors"
                >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Đăng xuất</span>
                </button>
            </div>
        </header>
    );
}
