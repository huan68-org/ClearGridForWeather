import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Bot,
    ChevronDown,
    ChevronUp,
    Compass,
    Loader2,
    Map as MapIcon,
    MessageSquare,
    Send,
    Sparkles,
    X
} from 'lucide-react';
import { askRouteAdvisorApi } from '../../services/apiClient';

const VEHICLES = [
    { id: 'MOTORBIKE', label: 'Xe máy' },
    { id: 'EBIKE', label: 'Xe đạp điện' },
    { id: 'CAR', label: 'Ô tô' },
    { id: 'WALK', label: 'Đi bộ' }
];

const QUICK_PROMPTS = [
    'Từ ĐH GTVT đi Nguyễn Chí Thanh tránh điểm ngập',
    'Từ Cầu Giấy đi Đường Bưởi bằng xe máy',
    'Đi từ Xuân Thủy tới Duy Tân có đoạn nào ngập sâu?'
];

const WELCOME_MSG = {
    id: 'welcome',
    role: 'assistant',
    text: 'Xin chào! Tôi là Trợ lý Lộ trình AI Harness của ClearGrid. Hãy hỏi điểm đi — điểm đến quanh quận Cầu Giấy để tôi tra cứu dữ liệu ngập IDW sạch và tìm tuyến đường an toàn nhất (Dijkstra).'
};

export default function RouteAdvisorWidget({ user, onApplyRouteHighlight }) {
    const navigate = useNavigate();
    const [isOpen, setIsOpen] = useState(false);
    const [vehicleType, setVehicleType] = useState('MOTORBIKE');
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [messages, setMessages] = useState([WELCOME_MSG]);
    const [expandedTraces, setExpandedTraces] = useState({});
    const scrollRef = useRef(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen]);

    const handleSend = async (promptOverride = null) => {
        const text = (promptOverride !== null ? promptOverride : input).trim();
        if (!text || sending) return;

        const userMsg = {
            id: `u-${Date.now()}`,
            role: 'user',
            text
        };
        setMessages((prev) => [...prev, userMsg]);
        if (promptOverride === null) setInput('');
        setSending(true);

        try {
            const advice = await askRouteAdvisorApi({
                message: text,
                vehicleType
            });
            setMessages((prev) => [
                ...prev,
                {
                    id: `a-${Date.now()}`,
                    role: 'assistant',
                    text: advice.replyText,
                    advice
                }
            ]);
        } catch (err) {
            setMessages((prev) => [
                ...prev,
                {
                    id: `e-${Date.now()}`,
                    role: 'assistant',
                    text: err.message || 'Không thể phân tích lộ trình lúc này. Vui lòng thử lại.',
                    isError: true
                }
            ]);
        } finally {
            setSending(false);
        }
    };

    const toggleTrace = (msgId) => {
        setExpandedTraces((prev) => ({
            ...prev,
            [msgId]: !prev[msgId]
        }));
    };

    const handleShowOnMap = (advice) => {
        if (!advice) return;
        onApplyRouteHighlight?.(advice);
        navigate('/grid-map');
    };

    if (!user) return null;

    return (
        <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end">
            {isOpen && (
                <section
                    aria-label="Trợ lý lộ trình AI Harness"
                    className="mb-3 w-[calc(100vw-2rem)] sm:w-[410px] h-[540px] max-h-[78vh] bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
                >
                    {/* Header */}
                    <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/90 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-cyan-400 shrink-0">
                                <Bot className="w-4 h-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                                <h3 className="text-xs font-bold text-slate-100 truncate flex items-center gap-1.5">
                                    Trợ lý Lộ trình AI Harness
                                    <Sparkles className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                                </h3>
                                <p className="text-[10px] text-slate-400 truncate">
                                    Dijkstra + IDW sạch · Không bịa số liệu
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            aria-label="Thu gọn trợ lý lộ trình"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Vehicle Selector */}
                    <div className="px-3 py-2 border-b border-slate-800/80 bg-slate-900/95 flex items-center gap-1 overflow-x-auto">
                        {VEHICLES.map((v) => (
                            <button
                                key={v.id}
                                type="button"
                                onClick={() => setVehicleType(v.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                                    vehicleType === v.id
                                        ? 'bg-cyan-600 text-white'
                                        : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                {v.label}
                            </button>
                        ))}
                    </div>

                    {/* Chat Messages */}
                    <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-950/40">
                        {messages.map((m) => {
                            const isUser = m.role === 'user';
                            const traceOpen = Boolean(expandedTraces[m.id]);
                            return (
                                <div
                                    key={m.id}
                                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                                >
                                    <div
                                        className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                                            isUser
                                                ? 'bg-sky-600 text-white rounded-br-sm'
                                                : m.isError
                                                    ? 'bg-red-500/15 border border-red-500/30 text-red-200 rounded-bl-sm'
                                                    : 'bg-slate-800/95 border border-slate-700/80 text-slate-100 rounded-bl-sm'
                                        }`}
                                    >
                                        {m.text}
                                    </div>

                                    {m.advice && (
                                        <div className="mt-1.5 w-[90%] space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {m.advice.bestRouteIds?.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleShowOnMap(m.advice)}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                                                    >
                                                        <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                                        Xem lộ trình trên bản đồ
                                                    </button>
                                                )}

                                                {m.advice.toolTrace?.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleTrace(m.id)}
                                                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
                                                    >
                                                        <Compass className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                                                        Tool Trace ({m.advice.toolTrace.length})
                                                        {traceOpen ? (
                                                            <ChevronUp className="w-3 h-3" />
                                                        ) : (
                                                            <ChevronDown className="w-3 h-3" />
                                                        )}
                                                    </button>
                                                )}
                                            </div>

                                            {traceOpen && m.advice.toolTrace && (
                                                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] space-y-1.5">
                                                    {m.advice.toolTrace.map((t, idx) => (
                                                        <div key={idx} className="text-slate-300">
                                                            <span className="font-mono text-emerald-400 font-semibold">
                                                                {t.tool}:
                                                            </span>{' '}
                                                            <span className="text-slate-400">{t.summary}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {sending && (
                            <div className="flex items-center gap-2 text-xs text-slate-400 px-1">
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                                Đang gọi Harness kiểm tra 24 đoạn đường Cầu Giấy...
                            </div>
                        )}
                    </div>

                    {/* Quick Prompts */}
                    <div className="px-3 py-2 border-t border-slate-800/80 bg-slate-900/90 flex items-center gap-1.5 overflow-x-auto">
                        {QUICK_PROMPTS.map((q) => (
                            <button
                                key={q}
                                type="button"
                                disabled={sending}
                                onClick={() => handleSend(q)}
                                className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-slate-300 whitespace-nowrap transition-colors cursor-pointer"
                            >
                                {q}
                            </button>
                        ))}
                    </div>

                    {/* Input Form */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleSend();
                        }}
                        className="p-2.5 border-t border-slate-800 bg-slate-950 flex items-center gap-2"
                    >
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="VD: Từ ĐH GTVT đi Nguyễn Chí Thanh..."
                            aria-label="Nhập câu hỏi tư vấn quãng đường tránh ngập"
                            className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                        />
                        <button
                            type="submit"
                            disabled={sending || !input.trim()}
                            aria-label="Gửi câu hỏi lộ trình"
                            className="p-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white transition-colors cursor-pointer"
                        >
                            <Send className="w-4 h-4" />
                        </button>
                    </form>
                </section>
            )}

            {/* Launcher Button */}
            <button
                type="button"
                onClick={() => setIsOpen((v) => !v)}
                aria-expanded={isOpen}
                aria-label="Mở Trợ lý Lộ trình AI tránh ngập"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-xl shadow-cyan-950/60 border border-cyan-400/30 transition-all cursor-pointer"
            >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                <span>Hỏi đường tránh ngập (AI)</span>
            </button>
        </div>
    );
}
