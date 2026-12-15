import React, { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { Radio, Activity, MapPin, ShieldCheck, X, Layers, Cpu } from 'lucide-react';

const NAV_ITEMS = [
    {
        to: '/stations',
        icon: Radio,
        code: '01',
        label: 'Quản lý Trạm đo',
        sub: '6 trạm IoT giả lập'
    },
    {
        to: '/cleansing',
        icon: Activity,
        code: '02',
        label: 'Biểu đồ Lọc nhiễu',
        sub: 'Pipeline 4 quy tắc'
    },
    {
        to: '/grid-map',
        icon: MapPin,
        code: '03',
        label: 'Bản đồ Ô lưới (3×3)',
        sub: 'Nội suy IDW & WTII'
    }
];

export default function Sidebar({ isOpen = false, onClose }) {
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    return (
        <>
            {isOpen && (
                <div
                    className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm lg:hidden"
                    onClick={onClose}
                    aria-hidden="true"
                />
            )}

            <aside
                aria-label="Điều hướng chính"
                className={`fixed inset-y-0 left-0 z-50 w-72 bg-slate-900/95 backdrop-blur-md border-r border-slate-800/80 flex flex-col justify-between p-4 transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:shrink-0 ${
                    isOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div>
                    <div className="flex items-center justify-between gap-3 px-2 py-3 border-b border-slate-800/80 mb-5">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg shadow-sky-500/20 ring-1 ring-sky-400/30">
                                <ShieldCheck className="w-5 h-5 text-white" aria-hidden="true" />
                            </div>
                            <div>
                                <div className="flex items-center gap-1.5">
                                    <h1 className="font-bold text-base tracking-tight text-white">
                                        ClearGrid UTC
                                    </h1>
                                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                        v1.0
                                    </span>
                                </div>
                                <p className="text-xs text-slate-400">NCKH Khoa CNTT · K65</p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Đóng menu điều hướng"
                            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        >
                            <X className="w-5 h-5" aria-hidden="true" />
                        </button>
                    </div>

                    <p className="px-2.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Phân hệ giám sát
                    </p>

                    <nav className="space-y-1.5">
                        {NAV_ITEMS.map((item) => {
                            const Icon = item.icon;
                            return (
                                <NavLink
                                    key={item.to}
                                    to={item.to}
                                    onClick={() => onClose?.()}
                                    className={({ isActive }) =>
                                        `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all ${
                                            isActive
                                                ? 'bg-sky-500/15 text-white border border-sky-500/30 shadow-sm'
                                                : 'text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-white'
                                        }`
                                    }
                                >
                                    {({ isActive }) => (
                                        <>
                                            <span
                                                className={`absolute left-0 top-2 bottom-2 w-1 rounded-r-full transition-opacity ${
                                                    isActive ? 'bg-sky-400 opacity-100' : 'opacity-0'
                                                }`}
                                                aria-hidden="true"
                                            />
                                            <div
                                                className={`p-2 rounded-lg transition-colors ${
                                                    isActive
                                                        ? 'bg-sky-500/20 text-sky-300'
                                                        : 'bg-slate-800/80 text-slate-400 group-hover:text-slate-200'
                                                }`}
                                            >
                                                <Icon className="w-4 h-4" aria-hidden="true" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-semibold truncate">{item.label}</span>
                                                    <span className="font-mono text-[10px] text-slate-500">
                                                        {item.code}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                                    {item.sub}
                                                </p>
                                            </div>
                                        </>
                                    )}
                                </NavLink>
                            );
                        })}
                    </nav>
                </div>

                <div className="space-y-3 pt-4 border-t border-slate-800/80">
                    <div className="p-3.5 bg-slate-950/70 rounded-xl border border-slate-800/90 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                                Vùng thí điểm
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
                                Sẵn sàng
                            </span>
                        </div>
                        <div>
                            <p className="text-xs font-semibold text-slate-200">
                                Quận Cầu Giấy · ĐH GTVT
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                                21.0300°N, 105.8020°E
                            </p>
                        </div>
                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-300">
                            <span className="flex items-center gap-1">
                                <Cpu className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                6 Trạm · 9 Ô IDW
                            </span>
                            <span className="font-mono text-sky-300">p=2</span>
                        </div>
                    </div>
                </div>
            </aside>
        </>
    );
}
