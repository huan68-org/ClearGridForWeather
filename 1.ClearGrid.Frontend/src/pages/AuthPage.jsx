import React, { useState } from 'react';
import mockUsers from '../mocks/mockUsers.json';
import { ShieldCheck, Lock, User } from 'lucide-react';

export default function AuthPage({ onLoginSuccess }) {
    const [isLogin, setIsLogin] = useState(true);
    const [username, setUsername] = useState('admin_utc');
    const [password, setPassword] = useState('123');
    const [fullName, setFullName] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = (e) => {
        e.preventDefault();
        setError('');
        if (isLogin) {
            const found = mockUsers.find(
                (u) => u.username === username && u.password === password
            );
            if (found) {
                localStorage.setItem('cleargrid_user', JSON.stringify(found));
                onLoginSuccess(found);
            } else {
                setError('Sai tài khoản hoặc mật khẩu! Thử: admin_utc / 123');
            }
        } else {
            const newUser = {
                id: Date.now(),
                username,
                fullName: fullName || username,
                role: 'Admin'
            };
            localStorage.setItem('cleargrid_user', JSON.stringify(newUser));
            onLoginSuccess(newUser);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
                <div className="flex flex-col items-center text-center mb-6">
                    <div className="p-3 bg-blue-600 rounded-xl mb-3 shadow-lg shadow-blue-600/30">
                        <ShieldCheck className="w-8 h-8 text-white" />
                    </div>
                    <h1 className="text-xl font-bold text-white">CLEARGRID WEATHER ENGINE</h1>
                    <p className="text-xs text-slate-400 mt-1">
                        Đề tài NCKH Sinh viên - Trường Đại học Giao thông Vận tải (UTC)
                    </p>
                </div>

                <div className="flex rounded-lg bg-slate-800 p-1 mb-6">
                    <button
                        type="button"
                        onClick={() => setIsLogin(true)}
                        className={`flex-1 py-2 text-xs font-semibold rounded-md transition ${isLogin ? 'bg-blue-600 text-white' : 'text-slate-400'
                            }`}
                    >
                        ĐĂNG NHẬP
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsLogin(false)}
                        className={`flex-1 py-2 text-xs font-semibold rounded-md transition ${!isLogin ? 'bg-blue-600 text-white' : 'text-slate-400'
                            }`}
                    >
                        ĐĂNG KÝ TÀI KHOẢN
                    </button>
                </div>

                {error && (
                    <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-xs text-slate-400 mb-1">Tên đăng nhập</label>
                        <div className="relative">
                            <User className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                            <input
                                type="text"
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                            />
                        </div>
                    </div>

                    {!isLogin && (
                        <div>
                            <label className="block text-xs text-slate-400 mb-1">Họ và tên thành viên</label>
                            <input
                                type="text"
                                required
                                placeholder="VD: Nguyễn Vũ Công Huân"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                            />
                        </div>
                    )}

                    <div>
                        <label className="block text-xs text-slate-400 mb-1">Mật khẩu</label>
                        <div className="relative">
                            <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg text-sm transition shadow-lg shadow-blue-600/30"
                    >
                        {isLogin ? 'Truy cập Hệ thống' : 'Tạo tài khoản mới'}
                    </button>
                </form>
            </div>
        </div>
    );
}