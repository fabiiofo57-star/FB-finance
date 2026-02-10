
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Transaction, FinancialGoal, UserProfile, ThemeConfig, TransactionType, AppState } from './types';
import { CATEGORIES, COLORS, ICONS } from './constants';
import { getFinancialInsights } from './services/geminiService';
import { AreaChart, Area, XAxis, Tooltip, ResponsiveContainer } from 'recharts';

// --- Constantes de Armazenamento ---
const STORAGE_USERS = 'fb_finance_v3_users'; 
const STORAGE_SESSION = 'fb_finance_v3_session'; 

// --- Funções de Ajuda para Banco de Dados Local ---
const getCloudData = (email: string) => {
  try {
    if (!email) return null;
    const data = localStorage.getItem(`fb_db_${email.toLowerCase()}`);
    return data ? JSON.parse(data) : null;
  } catch (e) { return null; }
};

const saveToCloud = (email: string, data: any) => {
  try {
    if (!email) return;
    localStorage.setItem(`fb_db_${email.toLowerCase()}`, JSON.stringify(data));
  } catch (e) { console.error("Erro ao persistir dados", e); }
};

// --- Componentes Compartilhados ---

const Card: React.FC<{ 
  children: React.ReactNode; 
  className?: string; 
  noPadding?: boolean;
  style?: React.CSSProperties;
}> = ({ children, className = "", noPadding = false, style }) => (
  <div 
    className={`bg-white dark:bg-gray-900 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 transition-all ${noPadding ? '' : 'p-6'} ${className}`}
    style={style}
  >
    {children}
  </div>
);

const ProgressBar: React.FC<{ progress: number; color: string }> = ({ progress, color }) => {
  const safeProgress = Math.max(0, Math.min(100, isNaN(progress) ? 0 : progress));
  return (
    <div className="w-full bg-gray-100 dark:bg-gray-800 rounded-full h-2">
      <div 
        className="h-2 rounded-full transition-all duration-700 ease-out" 
        style={{ width: `${safeProgress}%`, backgroundColor: color }}
      />
    </div>
  );
};

// --- Componente de Autenticação ---

const AuthScreen: React.FC<{ 
  onAuthSuccess: (profile: UserProfile, initialData: any) => void; 
  primaryColor: string 
}> = ({ onAuthSuccess, primaryColor }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');

  const handleAuth = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const email = formData.email.trim().toLowerCase();
    
    if (!email || !formData.password || (!isLogin && !formData.name)) {
      setError('Preencha todos os campos obrigatórios.');
      return;
    }

    try {
      const users = JSON.parse(localStorage.getItem(STORAGE_USERS) || '[]');
      
      if (isLogin) {
        const user = users.find((u: any) => u.email === email && u.password === formData.password);
        if (user) {
          const profile: UserProfile = {
            name: user.name,
            email: user.email,
            profilePic: user.profilePic || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.name}`,
            monthlyIncome: Number(user.monthlyIncome) || 0,
            currency: 'R$'
          };
          const savedData = getCloudData(email);
          onAuthSuccess(profile, savedData);
        } else {
          setError('E-mail ou senha incorretos.');
        }
      } else {
        if (users.some((u: any) => u.email === email)) {
          setError('E-mail já está em uso.');
          return;
        }
        const newUser = { ...formData, email, monthlyIncome: 0 };
        users.push(newUser);
        localStorage.setItem(STORAGE_USERS, JSON.stringify(users));
        setIsLogin(true);
        setError('Conta criada com sucesso!');
      }
    } catch (e) { setError('Erro no sistema de arquivos local.'); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 p-4">
      <Card className="max-w-md w-full p-10 animate-scaleUp shadow-2xl">
        <div className="flex flex-col items-center mb-10 text-center">
          <div className="w-20 h-20 rounded-[30px] flex items-center justify-center mb-6 text-white shadow-xl" style={{ backgroundColor: primaryColor }}>
            <ICONS.Wallet className="w-10 h-10" />
          </div>
          <h1 className="text-4xl font-black tracking-tighter">FB finance</h1>
          <p className="text-gray-400 mt-2 text-sm font-medium">Gestão inteligente e segura</p>
        </div>

        <form onSubmit={handleAuth} className="space-y-4">
          {!isLogin && (
            <input className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 ring-indigo-500/20" placeholder="Nome" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
          )}
          <input type="email" className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 ring-indigo-500/20" placeholder="E-mail" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
          <input type="password" className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 ring-indigo-500/20" placeholder="Senha" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} />
          
          {error && <p className={`text-xs font-bold text-center ${error.includes('sucesso') ? 'text-emerald-500' : 'text-rose-500'}`}>{error}</p>}

          <button type="submit" className="w-full py-5 text-white font-black rounded-2xl shadow-lg transition-all hover:brightness-110 active:scale-95 mt-4" style={{ backgroundColor: primaryColor }}>
            {isLogin ? 'ENTRAR' : 'CRIAR CONTA'}
          </button>
        </form>

        <button onClick={() => setIsLogin(!isLogin)} className="w-full mt-8 text-xs font-bold text-gray-400 hover:text-indigo-500 uppercase tracking-widest">
          {isLogin ? 'Ainda não tem conta? Clique aqui' : 'Já tem uma conta? Entre'}
        </button>
      </Card>
    </div>
  );
};

// --- App Principal ---

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => !!localStorage.getItem(STORAGE_SESSION));
  const [activeTab, setActiveTab] = useState<'dashboard' | 'transactions' | 'goals' | 'profile' | 'settings'>('dashboard');
  
  const initialSession = JSON.parse(localStorage.getItem(STORAGE_SESSION) || '{}');
  const initialCloudData = initialSession.email ? getCloudData(initialSession.email) : null;

  const [profile, setProfile] = useState<UserProfile>(initialSession.email ? initialSession : {
    name: '', email: '', profilePic: '', monthlyIncome: 0, currency: 'R$'
  });
  const [transactions, setTransactions] = useState<Transaction[]>(initialCloudData?.transactions || []);
  const [goals, setGoals] = useState<FinancialGoal[]>(initialCloudData?.goals || []);
  const [theme, setTheme] = useState<ThemeConfig>(initialCloudData?.theme || { primaryColor: '#6366f1', isDarkMode: false });
  const [aiInsights, setAiInsights] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Efeito de Salvamento Robusto
  useEffect(() => {
    if (isAuthenticated && profile.email) {
      saveToCloud(profile.email, { transactions, goals, theme });
      localStorage.setItem(STORAGE_SESSION, JSON.stringify(profile));
      theme.isDarkMode ? document.documentElement.classList.add('dark') : document.documentElement.classList.remove('dark');
    }
  }, [transactions, goals, theme, isAuthenticated, profile.email]);

  const totals = useMemo(() => {
    const inc = transactions.filter(t => t.type === 'income').reduce((acc, t) => acc + Number(t.amount), 0) + (Number(profile.monthlyIncome) || 0);
    const exp = transactions.filter(t => t.type === 'expense').reduce((acc, t) => acc + Number(t.amount), 0);
    return { income: inc, expenses: exp, balance: inc - exp };
  }, [transactions, profile.monthlyIncome]);

  const chartData = useMemo(() => {
    const days = [...Array(7)].map((_, i) => {
      const d = new Date(); d.setDate(d.getDate() - i);
      return d.toISOString().split('T')[0];
    }).reverse();
    return days.map(date => {
      const dt = transactions.filter(t => t.date === date);
      return { 
        label: new Date(date).toLocaleDateString('pt-BR', { weekday: 'short' }),
        inc: dt.filter(t => t.type === 'income').reduce((a, b) => a + Number(b.amount), 0),
        exp: dt.filter(t => t.type === 'expense').reduce((a, b) => a + Number(b.amount), 0)
      };
    });
  }, [transactions]);

  const fetchInsights = async () => {
    setIsAiLoading(true);
    const res = await getFinancialInsights({ transactions, goals, profile, theme });
    setAiInsights(res);
    setIsAiLoading(false);
  };

  const handleAuthSuccess = (newProfile: UserProfile, cloudData: any) => {
    setProfile(newProfile);
    if (cloudData) {
      setTransactions(cloudData.transactions || []);
      setGoals(cloudData.goals || []);
      setTheme(cloudData.theme || { primaryColor: '#6366f1', isDarkMode: false });
    } else {
      setTransactions([]);
      setGoals([]);
    }
    setIsAuthenticated(true);
    localStorage.setItem(STORAGE_SESSION, JSON.stringify(newProfile));
  };

  const handleLogout = () => {
    if(confirm('Deseja realmente sair?')) {
      localStorage.removeItem(STORAGE_SESSION);
      window.location.reload();
    }
  };

  if (!isAuthenticated) return <AuthScreen onAuthSuccess={handleAuthSuccess} primaryColor={theme.primaryColor} />;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row dark:bg-gray-950 transition-colors">
      <aside className="w-80 h-screen sticky top-0 bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 hidden lg:flex flex-col p-8">
        <div className="flex items-center gap-4 mb-16">
          <div className="w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-lg" style={{ backgroundColor: theme.primaryColor }}>
            <ICONS.Wallet className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-black">FB finance</h1>
        </div>
        <nav className="space-y-3 flex-1">
          <NavItem active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<ICONS.Wallet />} label="Início" color={theme.primaryColor} />
          <NavItem active={activeTab === 'transactions'} onClick={() => setActiveTab('transactions')} icon={<ICONS.TrendDown />} label="Registros" color={theme.primaryColor} />
          <NavItem active={activeTab === 'goals'} onClick={() => setActiveTab('goals')} icon={<ICONS.Target />} label="Metas" color={theme.primaryColor} />
          <NavItem active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} icon={<ICONS.User />} label="Perfil" color={theme.primaryColor} />
          <NavItem active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} icon={<ICONS.Settings />} label="Ajustes" color={theme.primaryColor} />
        </nav>
        <div className="mt-auto flex items-center gap-3 p-4 rounded-3xl bg-gray-50 dark:bg-gray-800 overflow-hidden">
          <img src={profile.profilePic} className="w-10 h-10 rounded-2xl object-cover" alt="User" />
          <div className="truncate">
            <p className="text-xs font-black truncate">{profile.name}</p>
            <p className="text-[9px] text-gray-400 font-bold truncate uppercase">{profile.email}</p>
          </div>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-12 lg:p-20 overflow-y-auto pb-32 lg:pb-20">
        <header className="mb-12 flex items-center justify-between">
          <div className="flex items-center gap-5">
            {activeTab === 'dashboard' && <img src={profile.profilePic} className="w-16 h-16 rounded-[24px] object-cover shadow-xl border-2 border-white dark:border-gray-800 animate-fadeIn" alt="Me" />}
            <h2 className="text-4xl font-black text-gray-900 dark:text-white">
              {activeTab === 'dashboard' ? `Olá, ${profile.name.split(' ')[0]}!` : activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
            </h2>
          </div>
        </header>

        {activeTab === 'dashboard' && (
          <DashboardView 
            profile={profile} totals={totals} chartData={chartData} 
            aiInsights={aiInsights} isAiLoading={isAiLoading} 
            onRefreshInsights={fetchInsights} goals={goals} 
            onNavigate={setActiveTab} theme={theme}
          />
        )}

        {activeTab === 'transactions' && (
          <TransactionsView 
            transactions={transactions} currency={profile.currency} primaryColor={theme.primaryColor} 
            onAdd={t => setTransactions([{...t, id: crypto.randomUUID()}, ...transactions])}
            onDelete={id => setTransactions(transactions.filter(t => t.id !== id))}
          />
        )}

        {activeTab === 'goals' && (
          <GoalsView 
             goals={goals} currency={profile.currency} primaryColor={theme.primaryColor}
             onAdd={g => setGoals([{...g, id: crypto.randomUUID()}, ...goals])}
             onDelete={id => setGoals(goals.filter(g => g.id !== id))}
             onUpdateAmount={(id, val) => setGoals(goals.map(g => g.id === id ? {...g, currentAmount: Number(g.currentAmount) + Number(val)} : g))}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView profile={profile} onUpdate={setProfile} primaryColor={theme.primaryColor} />
        )}

        {activeTab === 'settings' && (
          <Card className="max-w-xl mx-auto space-y-8 animate-fadeIn">
            <h3 className="text-2xl font-black">Personalização</h3>
            <div className="flex items-center justify-between p-6 bg-gray-50 dark:bg-gray-800 rounded-[30px]">
              <div><p className="font-bold">Modo Escuro</p></div>
              <button onClick={() => setTheme({...theme, isDarkMode: !theme.isDarkMode})} className={`w-14 h-8 rounded-full relative transition-all ${theme.isDarkMode ? 'bg-indigo-600' : 'bg-gray-300'}`}>
                <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-all ${theme.isDarkMode ? 'left-7' : 'left-1'}`} />
              </button>
            </div>
            <div className="space-y-4">
              <p className="font-bold text-sm ml-2">Cores</p>
              <div className="flex flex-wrap gap-4">
                {COLORS.map(c => (
                  <button key={c.value} onClick={() => setTheme({...theme, primaryColor: c.value})} className={`w-10 h-10 rounded-2xl transition-all ${theme.primaryColor === c.value ? 'ring-4 ring-offset-4 scale-110' : 'hover:scale-105'}`} style={{ backgroundColor: c.value, '--tw-ring-color': c.value } as any} />
                ))}
              </div>
            </div>
            <button onClick={handleLogout} className="w-full py-5 rounded-2xl bg-rose-50 dark:bg-rose-950/20 text-rose-500 font-black hover:bg-rose-100 transition-all">SAIR DA CONTA</button>
          </Card>
        )}
      </main>

      <div className="lg:hidden fixed bottom-6 left-6 right-6 h-18 bg-white/95 dark:bg-gray-900/95 backdrop-blur-xl border border-gray-100 dark:border-gray-800 rounded-[30px] shadow-2xl z-40 flex items-center justify-around px-2">
          <MobileNavItem active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<ICONS.Wallet />} color={theme.primaryColor} />
          <MobileNavItem active={activeTab === 'transactions'} onClick={() => setActiveTab('transactions')} icon={<ICONS.TrendDown />} color={theme.primaryColor} />
          <MobileNavItem active={activeTab === 'goals'} onClick={() => setActiveTab('goals')} icon={<ICONS.Target />} color={theme.primaryColor} />
          <MobileNavItem active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} icon={<ICONS.User />} color={theme.primaryColor} />
          <MobileNavItem active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} icon={<ICONS.Settings />} color={theme.primaryColor} />
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes scaleUp { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
        .animate-fadeIn { animation: fadeIn 0.4s ease-out forwards; }
        .animate-scaleUp { animation: scaleUp 0.3s ease-out forwards; }
        .h-18 { height: 4.5rem; }
      `}</style>
    </div>
  );
}

const DashboardView: React.FC<{
  profile: UserProfile; totals: any; chartData: any[]; aiInsights: string; isAiLoading: boolean; 
  onRefreshInsights: () => void; goals: FinancialGoal[]; onNavigate: (tab: any) => void; theme: ThemeConfig;
}> = ({ profile, totals, chartData, aiInsights, isAiLoading, onRefreshInsights, goals, onNavigate, theme }) => (
  <div className="space-y-8 animate-fadeIn">
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <Card className="group border-none bg-indigo-600 text-white overflow-hidden relative shadow-lg">
         <p className="text-indigo-100 text-[10px] font-black uppercase tracking-wider mb-2">Saldo Total</p>
         <h3 className="text-4xl font-black">{profile.currency} {totals.balance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</h3>
      </Card>
      <Card className="border-l-8" style={{ borderLeftColor: '#10b981' }}>
         <p className="text-gray-400 text-[10px] font-black uppercase tracking-wider mb-2">Entradas</p>
         <h3 className="text-3xl font-black text-emerald-600">{profile.currency} {totals.income.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</h3>
      </Card>
      <Card className="border-l-8" style={{ borderLeftColor: '#f43f5e' }}>
         <p className="text-gray-400 text-[10px] font-black uppercase tracking-wider mb-2">Saídas</p>
         <h3 className="text-3xl font-black text-rose-600">{profile.currency} {totals.expenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</h3>
      </Card>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <Card className="flex flex-col">
        <h4 className="text-xl font-black mb-10 flex items-center gap-2">Histórico</h4>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <XAxis dataKey="label" axisLine={false} tickLine={false} style={{ fontSize: '10px', fontWeight: 'bold' }} />
              <Tooltip contentStyle={{ borderRadius: '20px', border: 'none', background: theme.isDarkMode ? '#111827' : '#fff' }} />
              <Area type="monotone" dataKey="inc" stroke="#10b981" fill="#10b98115" strokeWidth={3} />
              <Area type="monotone" dataKey="exp" stroke="#f43f5e" fill="#f43f5e15" strokeWidth={3} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="bg-gray-900 text-white border-none flex flex-col justify-between shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <ICONS.Bot className="w-8 h-8 text-indigo-400" />
          <h4 className="text-xl font-black">FB AI Insight</h4>
        </div>
        <div className="bg-white/5 rounded-3xl p-6 min-h-[160px] text-sm text-gray-300 leading-relaxed whitespace-pre-line overflow-y-auto">
          {isAiLoading ? "Analisando dados..." : aiInsights || "Pressione o botão para receber conselhos financeiros personalizados."}
        </div>
        <button onClick={onRefreshInsights} disabled={isAiLoading} className="mt-6 w-full py-5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm transition-all flex items-center justify-center gap-2">
          {isAiLoading ? 'ANÁLISE EM CURSO' : 'GERAR INSIGHTS'}
        </button>
      </Card>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
      <Card>
        <div className="flex items-center justify-between mb-8">
          <h4 className="text-xl font-black">Metas</h4>
          <button onClick={() => onNavigate('goals')} className="text-xs font-black text-indigo-500 hover:underline">Ver todas</button>
        </div>
        <div className="space-y-6">
          {goals.length > 0 ? goals.slice(0, 3).map(goal => (
            <div key={goal.id} className="space-y-2">
              <div className="flex justify-between text-xs font-bold uppercase tracking-widest text-gray-500">
                <span>{goal.name}</span>
                <span>{Math.round((goal.currentAmount/goal.targetAmount)*100)}%</span>
              </div>
              <ProgressBar progress={(goal.currentAmount/goal.targetAmount)*100} color={goal.color} />
            </div>
          )) : <p className="text-center text-gray-400 py-6 italic text-sm">Sem metas cadastradas.</p>}
        </div>
      </Card>
      
      <Card className="flex flex-col justify-center items-center text-center space-y-4 border-2 border-dashed border-gray-100 dark:border-gray-800 bg-transparent">
        <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-full text-indigo-500"><ICONS.Plus className="w-10 h-10" /></div>
        <div>
          <h4 className="text-lg font-black">Novo Lançamento</h4>
          <p className="text-xs text-gray-500 max-w-[200px] mx-auto">Registre seus gastos e ganhos para manter o controle.</p>
        </div>
        <button onClick={() => onNavigate('transactions')} className="px-8 py-3 rounded-2xl bg-gray-900 text-white dark:bg-white dark:text-gray-900 font-black text-xs hover:scale-105 transition-all">CRIAR REGISTRO</button>
      </Card>
    </div>
  </div>
);

const TransactionsView: React.FC<{
  transactions: Transaction[]; currency: string; primaryColor: string; onAdd: (t: any) => void; onDelete: (id: string) => void;
}> = ({ transactions, currency, primaryColor, onAdd, onDelete }) => {
  const [showModal, setShowModal] = useState(false);
  const [newT, setNewT] = useState({ description: '', amount: 0, type: 'expense' as TransactionType, category: CATEGORIES.expense[0], date: new Date().toISOString().split('T')[0] });

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-black">Histórico Financeiro</h2>
        <button onClick={() => setShowModal(true)} className="px-6 py-3 rounded-2xl text-white font-black shadow-lg flex items-center gap-2 hover:scale-105 transition-all" style={{ backgroundColor: primaryColor }}>
          <ICONS.Plus className="w-5 h-5" /> ADICIONAR
        </button>
      </div>
      <Card noPadding className="overflow-hidden shadow-xl">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-gray-50 dark:bg-gray-800/50 text-[10px] font-black uppercase tracking-widest text-gray-400">
              <th className="px-8 py-6">Título</th>
              <th className="px-8 py-6">Categoria</th>
              <th className="px-8 py-6 text-right">Valor</th>
              <th className="px-8 py-6 text-center">Excluir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
            {transactions.map(t => (
              <tr key={t.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                <td className="px-8 py-6 font-bold text-sm">{t.description}</td>
                <td className="px-8 py-6 text-[10px] font-black text-gray-400 uppercase">{t.category}</td>
                <td className={`px-8 py-6 text-right font-black ${t.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {t.type === 'income' ? '+' : '-'} {currency} {Number(t.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </td>
                <td className="px-8 py-6 text-center">
                  <button onClick={() => onDelete(t.id)} className="text-gray-300 hover:text-rose-500 p-2"><ICONS.Bot className="w-4 h-4 rotate-45" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-md animate-fadeIn">
          <Card className="max-w-md w-full animate-scaleUp shadow-2xl">
            <h3 className="text-2xl font-black mb-8">Novo Lançamento</h3>
            <div className="space-y-5">
              <div className="flex p-1 bg-gray-100 dark:bg-gray-800 rounded-2xl">
                <button onClick={() => setNewT({...newT, type: 'expense', category: CATEGORIES.expense[0]})} className={`flex-1 py-3 rounded-xl text-xs font-black transition-all ${newT.type === 'expense' ? 'bg-white text-rose-500 shadow-md' : 'text-gray-400'}`}>SAÍDA</button>
                <button onClick={() => setNewT({...newT, type: 'income', category: CATEGORIES.income[0]})} className={`flex-1 py-3 rounded-xl text-xs font-black transition-all ${newT.type === 'income' ? 'bg-white text-emerald-500 shadow-md' : 'text-gray-400'}`}>ENTRADA</button>
              </div>
              <input placeholder="Descrição" className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 font-bold ring-indigo-500/20" value={newT.description} onChange={e => setNewT({...newT, description: e.target.value})} />
              <input type="number" placeholder="Valor" className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 font-black text-2xl ring-indigo-500/20" value={newT.amount || ''} onChange={e => setNewT({...newT, amount: Number(e.target.value)})} />
              <select className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 font-bold ring-indigo-500/20" value={newT.category} onChange={e => setNewT({...newT, category: e.target.value})}>
                {(newT.type === 'income' ? CATEGORIES.income : CATEGORIES.expense).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <div className="flex gap-4 pt-6">
                <button onClick={() => setShowModal(false)} className="flex-1 py-4 font-black text-gray-400">CANCELAR</button>
                <button onClick={() => { if(newT.amount > 0 && newT.description) { onAdd(newT); setShowModal(false); } }} className="flex-1 py-4 rounded-2xl text-white font-black shadow-xl" style={{ backgroundColor: primaryColor }}>SALVAR</button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

const GoalsView: React.FC<{
  goals: FinancialGoal[]; currency: string; primaryColor: string; onAdd: (g: any) => void; onDelete: (id: string) => void; onUpdateAmount: (id: string, val: number) => void;
}> = ({ goals, currency, primaryColor, onAdd, onDelete, onUpdateAmount }) => {
  const [showModal, setShowModal] = useState(false);
  const [newG, setNewG] = useState({ name: '', targetAmount: 0, currentAmount: 0, deadline: new Date().toISOString().split('T')[0], color: COLORS[0].value });

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-black">Minhas Metas</h2>
        <button onClick={() => setShowModal(true)} className="px-6 py-3 rounded-2xl text-white font-black shadow-lg flex items-center gap-2 hover:scale-105 transition-all" style={{ backgroundColor: primaryColor }}>
          <ICONS.Plus className="w-5 h-5" /> NOVA META
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {goals.map(goal => (
          <Card key={goal.id} className="relative group overflow-hidden border-none shadow-xl">
             <button onClick={() => onDelete(goal.id)} className="absolute top-4 right-4 text-gray-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 p-2"><ICONS.Bot className="w-4 h-4" /></button>
             <div className="flex items-center gap-4 mb-6">
               <div className="p-4 rounded-3xl bg-gray-50 dark:bg-gray-800" style={{ color: goal.color }}><ICONS.Target className="w-8 h-8" /></div>
               <div><h3 className="text-xl font-black">{goal.name}</h3><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{new Date(goal.deadline).toLocaleDateString()}</p></div>
             </div>
             <div className="space-y-4 mb-8">
                <div className="flex justify-between items-end">
                   <span className="text-3xl font-black" style={{ color: goal.color }}>{currency} {Number(goal.currentAmount).toLocaleString('pt-BR')}</span>
                   <span className="text-xs font-bold text-gray-400">alvo: {Number(goal.targetAmount).toLocaleString('pt-BR')}</span>
                </div>
                <ProgressBar progress={(goal.currentAmount/goal.targetAmount)*100} color={goal.color} />
             </div>
             <div className="flex gap-2">
               <button onClick={() => onUpdateAmount(goal.id, 100)} className="flex-1 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 text-xs font-black hover:bg-gray-100 transition-all active:scale-95">+ 100</button>
               <button onClick={() => onUpdateAmount(goal.id, 500)} className="flex-1 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 text-xs font-black hover:bg-gray-100 transition-all active:scale-95">+ 500</button>
             </div>
          </Card>
        ))}
      </div>
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-md animate-fadeIn">
          <Card className="max-w-md w-full animate-scaleUp shadow-2xl">
            <h3 className="text-2xl font-black mb-8">Nova Meta</h3>
            <div className="space-y-4">
              <input placeholder="Ex: Reserva de Emergência" className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 font-bold ring-indigo-500/20" value={newG.name} onChange={e => setNewG({...newG, name: e.target.value})} />
              <input type="number" placeholder="Valor Total" className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 font-black text-2xl ring-indigo-500/20" value={newG.targetAmount || ''} onChange={e => setNewG({...newG, targetAmount: Number(e.target.value)})} />
              <input type="date" className="w-full px-5 py-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border-none outline-none focus:ring-2 font-bold ring-indigo-500/20" value={newG.deadline} onChange={e => setNewG({...newG, deadline: e.target.value})} />
              <div className="flex gap-2 pt-4">
                {COLORS.map(c => <button key={c.value} onClick={() => setNewG({...newG, color: c.value})} className={`w-8 h-8 rounded-full ${newG.color === c.value ? 'ring-4 ring-offset-2' : ''}`} style={{ backgroundColor: c.value, '--tw-ring-color': c.value } as any} />)}
              </div>
              <div className="flex gap-4 pt-6">
                <button onClick={() => setShowModal(false)} className="flex-1 py-4 font-black text-gray-400">VOLTAR</button>
                <button onClick={() => { if(newG.name && newG.targetAmount > 0) { onAdd(newG); setShowModal(false); } }} className="flex-1 py-4 rounded-2xl text-white font-black shadow-xl" style={{ backgroundColor: primaryColor }}>CRIAR</button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

const ProfileView: React.FC<{ profile: UserProfile; onUpdate: (p: UserProfile) => void; primaryColor: string; }> = ({ profile, onUpdate, primaryColor }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="max-w-xl mx-auto space-y-8 animate-fadeIn text-center">
      <h2 className="text-3xl font-black">Meu Perfil</h2>
      <Card className="p-12 shadow-2xl">
        <div className="relative inline-block mb-10 group cursor-pointer" onClick={() => fileRef.current?.click()}>
          <img src={profile.profilePic} className="w-40 h-40 rounded-[50px] object-cover border-8 border-white dark:border-gray-800 shadow-2xl mx-auto group-hover:scale-105 transition-all" alt="Eu" />
          <input type="file" ref={fileRef} className="hidden" accept="image/*" onChange={e => {
            const f = e.target.files?.[0]; if(f) { const r = new FileReader(); r.onloadend = () => onUpdate({...profile, profilePic: r.result as string}); r.readAsDataURL(f); }
          }} />
        </div>
        <div className="space-y-6 text-left">
           <div><label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-2">Nome</label><input className="w-full px-6 py-5 rounded-3xl bg-gray-50 dark:bg-gray-800 border-none font-bold" value={profile.name} onChange={e => onUpdate({...profile, name: e.target.value})} /></div>
           <div><label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-2">Salário Mensal</label><input type="number" className="w-full px-6 py-5 rounded-3xl bg-gray-50 dark:bg-gray-800 border-none font-black text-xl" value={profile.monthlyIncome || ''} onChange={e => onUpdate({...profile, monthlyIncome: Number(e.target.value)})} /></div>
        </div>
      </Card>
    </div>
  );
};

const NavItem: React.FC<{ active: boolean; label: string; icon: React.ReactNode; onClick: () => void; color: string }> = ({ active, label, icon, onClick, color }) => (
  <button onClick={onClick} className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-black transition-all ${active ? 'text-white shadow-xl scale-[1.02]' : 'text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'}`} style={active ? { backgroundColor: color } : {}}>
    <div className={active ? 'scale-110' : 'opacity-60'}>{icon}</div>
    <span className="text-sm">{label}</span>
  </button>
);

const MobileNavItem: React.FC<{ active: boolean; onClick: () => void; icon: React.ReactNode; color: string }> = ({ active, onClick, icon, color }) => (
  <button onClick={onClick} className={`p-3.5 rounded-2xl transition-all active:scale-90 ${active ? 'text-white' : 'text-gray-400'}`} style={active ? { backgroundColor: color, boxShadow: `0 8px 15px -3px ${color}50` } : {}}>
    {icon}
  </button>
);
