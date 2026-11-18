import React from 'react';
import { NavLink } from 'react-router-dom';
import { Radio, Activity, MapPin, ShieldCheck } from 'lucide-react';

export default function Sidebar() {
    const navItems = [
        { to: '/stations', icon: Radio, label: '1. Quản lý Trạm đo' },
        { to: '/cleansing', icon: Activity, label: '2. Biểu đồ Lọc nhiễu' },
        { to: '/grid-map', icon: MapPin, label: '3. Bản đồ Ô lưới (3x3)' }
    ];

    return (
        <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col justify-between p-4">
            <div>
                <div className="flex items-center gap-3 px-2 py-3 border-b border-slate-800 mb-6">
                    <div className="p-2 bg-blue-600 rounded-lg">
                        <ShieldCheck className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h1 className="font-bold text-lg tracking-wide text-white">ClearGrid UTC</h1>
                        <p className="text-xs text-slate-400">NCKH Khoa CNTT K65</p>
                    </div>
                </div>
                <nav className="space-y-2">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        return (
                            <NavLink
                                key={item.to}
                                to={item.to}
                                className={({ isActive }) =>
                                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${isActive
                                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                                        : 'text-slate-300 hover:bg-slate-800'
                                    }`
                                }
                            >
                                <Icon className="w-5 h-5" />
                                {item.label}
                            </NavLink>
                        );
                    })}
                </nav>
            </div>
            <div className="p-3 bg-slate-800/60 rounded-lg border border-slate-700 text-xs text-slate-400">
                <p className="font-semibold text-slate-200">Khu vực thử nghiệm:</p>
                <p>Quận Cầu Giấy - ĐH GTVT</p>
                <p className="mt-1 text-emerald-400">● 6 Trạm | 9 Ô lưới IDW</p>
            </div>
        </aside>
    );
}