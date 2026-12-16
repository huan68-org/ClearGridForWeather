import React, { useState } from 'react';
import mockUsers from '../mocks/mockUsers.json';
import { loginApi, registerApi } from '../services/apiClient';
import {
    ShieldCheck,
    Lock,
    User,
    Eye,
    EyeOff,
    Activity,
    Grid3X3,
    Waves,
    ArrowRight,
    AlertCircle,
    Loader2
} from 'lucide-react';

const HIGHLIGHTS = [
    {
        icon: Activity,
        title: 'Pipeline lọc nhiễu 4 quy tắc',
        desc: 'Phát hiện và cách ly nhiễu Spike, OutOfRange, Flatline và Z-Score theo thời gian thực.'
    },
    {
        icon: Grid3X3,
        title: 'Nội suy không gian IDW (3×3 & 4×4)',
        desc: 'Ước lượng lượng mưa tại các ô lưới giao thông trọng điểm quanh ĐH Giao thông Vận tải.'
    },
    {
        icon: Waves,
        title: 'Chỉ số rủi ro ngập WTII & RBAC',
        desc: 'Xác thực JWT + BCrypt, tách biệt chế độ Quản trị (Admin) và Tra cứu ngập (Viewer).'
    }
];

export default function AuthPage({ onLoginSuccess }) {
    const [isLogin, setIsLogin] = useState(true);
    const [username, setUsername] = useState('admin_utc');
    const [password, setPassword] = useState('123');
    const [fullName, setFullName] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const fillDemoAccount = (demoUser) => {
        setIsLogin(true);
        setError('');
        setUsername(demoUser.username);
        setPassword(demoUser.password);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSubmitting(true);
        try {
            const { user } = isLogin
                ? await loginApi(username, password)
                : await registerApi(username, password, fullName);

            localStorage.setItem('cleargrid_user', JSON.stringify(user));
            onLoginSuccess(user);
        } catch (err) {
            setError(err.message || 'Xác thực thất bại, vui lòng thử lại.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 bg-telemetry-grid relative flex items-center justify-center p-4 sm:p-6 overflow-hidden">
            <div
                className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[720px] h-[420px] rounded-full bg-sky-500/10 blur-3xl"
                aria-hidden="true"
            />
            <div
                className="pointer-events-none absolute -bottom-40 right-0 w-[520px] h-[360px] rounded-full bg-blue-600/10 blur-3xl"
                aria-hidden="true"
            />

            <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left System Telemetry Overview */}
                <section className="lg:col-span-7 bg-slate-900/75 backdrop-blur-md border border-slate-800/90 rounded-2xl p-5 sm:p-6 flex flex-col justify-between shadow-panel">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/25 text-xs font-medium text-sky-300 mb-4">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" aria-hidden="true" />
                            Đề tài NCKH Sinh viên · ĐH Giao thông Vận tải (UTC)
                        </div>

                        <div className="flex items-center gap-3.5 mb-4">
                            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg shadow-sky-500/25 ring-1 ring-sky-400/30 shrink-0">
                                <ShieldCheck className="w-6 h-6 text-white" aria-hidden="true" />
                            </div>
                            <div>
                                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                                    ClearGrid Weather Engine
                                </h1>
                                <p className="text-sm text-slate-400 mt-0.5">
                                    Hệ thống lọc nhiễu dữ liệu thời tiết &amp; cảnh báo ngập cục bộ đô thị
                                </p>
                            </div>
                        </div>

                        <div className="mt-5 space-y-3">
                            {HIGHLIGHTS.map((item) => {
                                const Icon = item.icon;
                                return (
                                    <div
                                        key={item.title}
                                        className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-950/65 border border-slate-800/80"
                                    >
                                        <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
                                            <Icon className="w-4 h-4" aria-hidden="true" />
                                        </div>
                                        <div>
                                            <h2 className="text-sm font-semibold text-slate-100">
                                                {item.title}
                                            </h2>
                                            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                                                {item.desc}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-800/80 grid grid-cols-3 gap-3 text-center sm:text-left">
                        <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                            <p className="text-[11px] text-slate-400">Trạm quan trắc</p>
                            <p className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">06+ Trạm</p>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                            <p className="text-[11px] text-slate-400">Lưới không gian</p>
                            <p className="font-mono text-lg font-bold text-sky-400 tabular-nums mt-0.5">3×3 / 4×4</p>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70">
                            <p className="text-[11px] text-slate-400">Xác thực Backend</p>
                            <p className="text-sm font-semibold text-emerald-400 mt-1">JWT + BCrypt</p>
                        </div>
                    </div>
                </section>

                {/* Right Authentication Card */}
                <section className="lg:col-span-5 bg-slate-900/95 backdrop-blur-md border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl flex flex-col justify-center">
                    <div className="mb-6">
                        <h2 className="text-xl font-bold text-white">
                            {isLogin ? 'Đăng nhập Bảng điều khiển' : 'Đăng ký Tài khoản mới'}
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">
                            {isLogin
                                ? 'Kết nối AuthController (.NET 8 JWT) để truy cập dữ liệu thời gian thực.'
                                : 'Tài khoản đăng ký mới mặc định có quyền Viewer (Chế độ chỉ xem).'}
                        </p>
                    </div>

                    <div
                        role="tablist"
                        aria-label="Chế độ xác thực"
                        className="grid grid-cols-2 rounded-xl bg-slate-950 border border-slate-800 p-1 mb-6"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={isLogin}
                            onClick={() => {
                                setIsLogin(true);
                                setError('');
                            }}
                            className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                                isLogin
                                    ? 'bg-sky-600 text-white shadow-sm'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            Đăng nhập
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={!isLogin}
                            onClick={() => {
                                setIsLogin(false);
                                setError('');
                            }}
                            className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                                !isLogin
                                    ? 'bg-sky-600 text-white shadow-sm'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            Đăng ký tài khoản
                        </button>
                    </div>

                    {error && (
                        <div
                            role="alert"
                            className="mb-5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2.5"
                        >
                            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label
                                htmlFor="auth-username"
                                className="block text-xs font-medium text-slate-300 mb-1.5"
                            >
                                Tên đăng nhập
                            </label>
                            <div className="relative">
                                <User
                                    className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                                    aria-hidden="true"
                                />
                                <input
                                    id="auth-username"
                                    type="text"
                                    required
                                    autoComplete="username"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 focus:outline-none transition-colors"
                                    placeholder="Nhập tên đăng nhập..."
                                />
                            </div>
                        </div>

                        {!isLogin && (
                            <div>
                                <label
                                    htmlFor="auth-fullname"
                                    className="block text-xs font-medium text-slate-300 mb-1.5"
                                >
                                    Họ và tên thành viên
                                </label>
                                <input
                                    id="auth-fullname"
                                    type="text"
                                    required
                                    placeholder="VD: Nguyễn Vũ Công Huân"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 focus:outline-none transition-colors"
                                />
                            </div>
                        )}

                        <div>
                            <label
                                htmlFor="auth-password"
                                className="block text-xs font-medium text-slate-300 mb-1.5"
                            >
                                Mật khẩu
                            </label>
                            <div className="relative">
                                <Lock
                                    className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                                    aria-hidden="true"
                                />
                                <input
                                    id="auth-password"
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 focus:outline-none transition-colors"
                                    placeholder="••••••••"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 rounded-md transition-colors"
                                >
                                    {showPassword ? (
                                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                                    ) : (
                                        <Eye className="w-4 h-4" aria-hidden="true" />
                                    )}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-2.5 px-4 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-60 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-sky-600/25 flex items-center justify-center gap-2"
                        >
                            {submitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                    <span>Đang xác thực...</span>
                                </>
                            ) : (
                                <>
                                    <span>{isLogin ? 'Truy cập Hệ thống' : 'Tạo tài khoản mới'}</span>
                                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                                </>
                            )}
                        </button>
                    </form>

                    {isLogin && (
                        <div className="mt-6 pt-5 border-t border-slate-800/80">
                            <p className="text-[11px] font-medium text-slate-400 mb-2.5">
                                Điền nhanh tài khoản phân quyền (Admin vs Viewer):
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {mockUsers.map((u) => (
                                    <button
                                        key={u.id}
                                        type="button"
                                        onClick={() => fillDemoAccount(u)}
                                        className={`text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                                            username === u.username
                                                ? 'bg-sky-500/10 border-sky-500/40 text-sky-200'
                                                : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-800/50'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-1">
                                            <span className="font-mono font-semibold">{u.username}</span>
                                            <span
                                                className={`text-[10px] px-1.5 py-0.5 rounded ${
                                                    u.role === 'Admin'
                                                        ? 'bg-sky-500/20 text-sky-300'
                                                        : 'bg-amber-500/20 text-amber-300'
                                                }`}
                                            >
                                                {u.role}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                            MK: <span className="font-mono">{u.password}</span>
                                        </p>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
