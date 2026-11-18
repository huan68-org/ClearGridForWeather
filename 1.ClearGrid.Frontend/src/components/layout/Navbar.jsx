import React from 'react';
import { LogOut, UserCheck } from 'lucide-react';

export default function Navbar({ user, onLogout }) {
    return (
        <header className="h-16 bg-slate-900 border-b border-slate-800 px-6 flex items-center justify-between">
            <div>
                <h2 className="text-sm font-semibold text-slate-200">
                    HỆ THỐNG LỌC NHIỄU DỮ LIỆU THỜI TIẾT GIẢ LẬP & CẢNH BÁO NGẬP CỤC BỘ
                </h2>
            </div>
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm bg-slate-800 px-3 py-1.5 rounded-full border border-slate-700">
                    <UserCheck className="w-4 h-4 text-emerald-400" />
                    <span className="font-medium text-slate-200">{user?.fullName || 'Khách'}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        {user?.role || 'Admin'}
                    </span>
                </div>
                <button
                    onClick={onLogout}
                    className="flex items-center gap-1.5 text-xs bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 px-3 py-2 rounded-lg transition"
                >
                    <LogOut className="w-4 h-4" />
                    Đăng xuất
                </button>
            </div>
        </header>
    );
}