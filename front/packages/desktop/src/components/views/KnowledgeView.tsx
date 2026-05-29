import React, { useState, useEffect } from 'react';
import { BookOpen, RefreshCw, Loader2, AlertCircle, FileText, Clock } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { useUser } from '@/context/UserContext';
import { knowledgeApi, type KnowledgeGroup } from '@/services';

export default function KnowledgeView() {
    const t = useT();
    const { user } = useUser();
    const [groups, setGroups] = useState<KnowledgeGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isConfigured, setIsConfigured] = useState(false);

    // 加载知识库组列表
    const loadGroups = async () => {
        if (!user?.username) return;

        setLoading(true);
        setError(null);

        try {
            // 检查 RAG 服务器是否配置
            const configured = await knowledgeApi.isRagServerConfigured();
            setIsConfigured(configured);

            if (!configured) {
                setError(t('knowledge.notConfigured'));
                setLoading(false);
                return;
            }

            // 确保用户存在并获取 token
            const userResult = await knowledgeApi.ensureRagUser(user.username);
            if (!userResult.success || !userResult.token) {
                setError(userResult.error || t('knowledge.userError'));
                setLoading(false);
                return;
            }

            // 获取知识库组列表
            const result = await knowledgeApi.listKnowledgeGroups(userResult.token);
            if (result.success && result.groups) {
                setGroups(result.groups);
            } else {
                setError(result.error || t('knowledge.loadFailed'));
            }
        } catch (err: any) {
            setError(err.message || t('knowledge.loadFailed'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadGroups();
    }, [user?.username]);

    // 格式化日期
    const formatDate = (dateStr: string) => {
        try {
            const date = new Date(dateStr);
            return date.toLocaleDateString('zh-CN', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
            });
        } catch {
            return dateStr;
        }
    };

    // 未配置 RAG 服务器
    if (!isConfigured && !loading) {
        return (
            <div className="flex flex-col h-full bg-[#09090b] text-zinc-300">
                <div className="flex items-center justify-between p-4 border-b border-zinc-800">
                    <div className="flex items-center space-x-3">
                        <BookOpen className="w-5 h-5 text-indigo-400" />
                        <h2 className="text-lg font-semibold">{t('knowledge.title')}</h2>
                    </div>
                </div>
                <div className="flex-1 flex items-center justify-center">
                    <div className="text-center space-y-4">
                        <AlertCircle className="w-12 h-12 text-zinc-600 mx-auto" />
                        <p className="text-zinc-500">{t('knowledge.notConfigured')}</p>
                        <p className="text-sm text-zinc-600">{t('knowledge.configureHint')}</p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full bg-[#09090b] text-zinc-300">
            {/* 头部 */}
            <div className="flex items-center justify-between p-4 border-b border-zinc-800">
                <div className="flex items-center space-x-3">
                    <BookOpen className="w-5 h-5 text-indigo-400" />
                    <h2 className="text-lg font-semibold">{t('knowledge.title')}</h2>
                    <span className="text-sm text-zinc-500">({groups.length})</span>
                </div>
                <button
                    onClick={loadGroups}
                    disabled={loading}
                    className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors disabled:opacity-50"
                >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    <span className="text-sm">{t('common.refresh')}</span>
                </button>
            </div>

            {/* 内容区域 */}
            <div className="flex-1 overflow-auto p-4">
                {loading ? (
                    <div className="flex items-center justify-center h-full">
                        <div className="text-center space-y-4">
                            <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
                            <p className="text-zinc-500">{t('knowledge.loading')}</p>
                        </div>
                    </div>
                ) : error ? (
                    <div className="flex items-center justify-center h-full">
                        <div className="text-center space-y-4">
                            <AlertCircle className="w-12 h-12 text-red-400/50 mx-auto" />
                            <p className="text-red-400">{error}</p>
                            <button
                                onClick={loadGroups}
                                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors text-sm"
                            >
                                {t('common.retry')}
                            </button>
                        </div>
                    </div>
                ) : groups.length === 0 ? (
                    <div className="flex items-center justify-center h-full">
                        <div className="text-center space-y-4">
                            <BookOpen className="w-12 h-12 text-zinc-600 mx-auto" />
                            <p className="text-zinc-500">{t('knowledge.noGroups')}</p>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                        {groups.map((group) => (
                            <div
                                key={group.id}
                                className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 hover:border-indigo-500/30 transition-colors cursor-pointer"
                            >
                                <div className="flex items-start justify-between mb-3">
                                    <div className="flex items-center space-x-2">
                                        <BookOpen className="w-4 h-4 text-indigo-400" />
                                        <h3 className="font-medium text-zinc-200 truncate">{group.name}</h3>
                                    </div>
                                    <div className="flex items-center space-x-1 text-xs text-zinc-500">
                                        <FileText className="w-3 h-3" />
                                        <span>{group.doc_count}</span>
                                    </div>
                                </div>

                                {group.description && (
                                    <p className="text-sm text-zinc-400 mb-3 line-clamp-2">{group.description}</p>
                                )}

                                <div className="flex items-center space-x-1 text-xs text-zinc-600">
                                    <Clock className="w-3 h-3" />
                                    <span>{formatDate(group.created_at)}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
