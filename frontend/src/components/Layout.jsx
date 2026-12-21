import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  Send,
  Radio,
  UsersRound,
  MessageSquare,
  Car,
  ChartNoAxesCombined,
  Users,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Bell,
  ChevronRight,
  Clock3,
  Activity,
} from 'lucide-react';
import logo from '../assets/logo.svg';
import InstitutionLogo from './InstitutionLogo';
import { useApp } from '../context/AppContext';
import { useData } from '../hooks/useData';
import { fmtTime, fmtDate, fmtDateTime, duration } from '../utils/format';
import { Button, Modal, Empty } from './UI';
import { api } from '../services/api';
import GpsControl from './GpsControl';
import PushControl from './PushControl';
import ProfileMenu from './ProfileMenu';
import ServiceCpu from './ServiceCpu';
import DayOperations from './DayOperations';
import OperationalSafety from './OperationalSafety';
import ConnectionStatus from './ConnectionStatus';
import CpuTransferPrompt from './cpu/CpuTransferPrompt';
import CpuShiftClosed from './cpu/CpuShiftClosed';
const links = [
  ['/dashboard', 'Dashboard', LayoutDashboard, 'all'],
  ['/ocorrencias', 'Ocorrências', FileText, 'all'],
  ['/operacao', 'Operação', Activity, 'management'],
  ['/despachos', 'Despachos', Send, 'management'],
  ['/atendimento', 'Atendimento', Radio, 'all'],
  ['/guarnicoes', 'Guarnições', UsersRound, 'all'],
  ['/chat-operacional', 'Chat operacional', MessageSquare, 'all'],
  ['/viaturas', 'Viaturas', Car, 'management'],
  ['/relatorios', 'Relatórios', ChartNoAxesCombined, 'management'],
  ['/usuarios', 'Usuários', Users, 'management'],
  ['/administrativo', 'Administrativo', ShieldCheck, 'admin'],
  ['/configuracoes', 'Configurações', Settings, 'management'],
];
export default function Layout() {
  const app = useApp();
  const [drawer, setDrawer] = useState(false);
  const [exit, setExit] = useState(false);
  const [bell, setBell] = useState(false);
  const { data: notifications } = useData('/notifications', []);
  const location = useLocation();
  const sidebar = useRef(null);
  const [compact, setCompact] = useState(window.matchMedia('(max-width: 960px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 960px)');
    const change = () => setCompact(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!drawer || !compact) return;
    const previous = document.activeElement;
    sidebar.current?.querySelector('button')?.focus();
    const key = (e) => {
      if (e.key === 'Escape') setDrawer(false);
      if (e.key === 'Tab') {
        const nodes = sidebar.current.querySelectorAll('a,button');
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, [drawer, compact]);
  const allowed = links
    .filter(
      (l) =>
        l[3] === 'all' ||
        (l[3] === 'management' && app.user.role !== 'Praça') ||
        (l[3] === 'admin' && app.user.role === 'Administrativo'),
    )
    .filter(
      (l) =>
        !app.activeAttendance ||
        [
          '/dashboard',
          '/ocorrencias',
          '/atendimento',
          '/guarnicoes',
          '/chat-operacional',
        ].includes(l[0]),
    );
  const title =
    location.pathname === '/minha-conta'
      ? 'Minha conta'
      : links.find((l) => location.pathname.startsWith(l[0]))?.[1] || 'SRGOP';
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Pular para o conteúdo
      </a>
      {drawer && (
        <button
          className="drawer-shade"
          aria-label="Fechar menu"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside
        ref={sidebar}
        inert={compact && !drawer ? true : undefined}
        aria-hidden={compact && !drawer}
        className={`sidebar ${drawer ? 'open' : ''}`}
      >
        <div className="brand">
          <img src={logo} alt="" />
          <div>
            <strong>
              SRGOP<span>18º BPM · MARANHÃO</span>
            </strong>
          </div>
          <button
            className="icon-button close-nav"
            aria-label="Fechar menu"
            onClick={() => setDrawer(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="unit">
          <InstitutionLogo version={app.settings?.logoVersion} className="unit-logo" />
        </div>
        {app.user.role !== 'Praça' && <span className="nav-caption">OPERACIONAL</span>}
        <nav aria-label="Menu principal">
          {allowed.map(([path, label, Icon]) => (
            <NavLink key={path} to={path} onClick={() => setDrawer(false)}>
              <Icon size={19} />
              <span>
                {app.user.role === 'Praça' && path === '/guarnicoes' ? 'Minha guarnição' : label}
              </span>
              {path === '/atendimento' &&
                (app.ringing ||
                  notifications.some((n) => n.kind === 'pedido-apoio' && !n.read)) && (
                  <i className="notification-dot" />
                )}
              {path === '/despachos' &&
                notifications.some((n) => n.kind === 'pendente' && !n.read) && (
                  <i className="notification-dot" />
                )}
              {path === '/chat-operacional' &&
                notifications.some((n) => n.kind === 'chat' && !n.read) && (
                  <i className="notification-dot" />
                )}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="network">
            <span className={`live-dot ${app.online ? '' : 'offline'}`} />
            <span>{app.online ? 'Conectado à central' : 'Reconectando à central'}</span>
          </div>
          <button
            onClick={() => {
              setDrawer(false);
              setExit(true);
            }}
          >
            <LogOut size={18} /> Sair do sistema
          </button>
          <small>SRGOP · Versão 1.0</small>
        </div>
      </aside>
      <div className="workspace" inert={compact && drawer ? true : undefined}>
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-toggle"
              aria-label="Abrir menu"
              aria-expanded={drawer}
              onClick={() => setDrawer(true)}
            >
              <Menu size={21} />
            </button>
            <span>Operacional</span>
            <ChevronRight size={14} />
            <strong>{title}</strong>
          </div>
          <div className="header-actions">
            {location.pathname === '/dashboard' && (
              <span className="dashboard-date">{fmtDate(app.now)}</span>
            )}
            <div
              className={`inactivity ${app.remaining < 60 ? 'warning' : ''}`}
              title="Tempo restante até sair por inatividade"
            >
              <Clock3 size={14} />
              <span>
                {app.remaining >= 3600
                  ? duration(app.remaining)
                  : `${Math.floor(app.remaining / 60)}:${String(app.remaining % 60).padStart(2, '0')}`}
              </span>
            </div>
            <button
              className="icon-button"
              onClick={() => app.setTheme(app.theme === 'light' ? 'dark' : 'light')}
              aria-label="Alternar tema"
            >
              {app.theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
            </button>
            <button
              className="icon-button bell"
              aria-label="Notificações"
              onClick={() => setBell(true)}
            >
              <Bell size={19} />
              {notifications.some((n) => !n.read) && <i />}
            </button>
            <ProfileMenu onExit={() => setExit(true)} />
          </div>
        </header>
        {app.activeAttendance && (
          <div className="service-banner">
            <Radio size={16} /> Você está em atendimento. As funções essenciais permanecem
            disponíveis.<NavLink to="/atendimento">Abrir atendimento →</NavLink>
          </div>
        )}
        <main id="main-content" tabIndex={-1}>
          <ConnectionStatus />
          <OperationalSafety />
          {app.user.role === 'Praça' && location.pathname === '/dashboard' && (
            <div className="service-overview">
              <ServiceCpu />
              <DayOperations />
            </div>
          )}
          {app.user.role === 'Oficial' && (
            <>
              <CpuTransferPrompt />
              <CpuShiftClosed notifications={notifications} />
            </>
          )}
          <GpsControl />
          <PushControl />
          <Outlet />
        </main>
        <footer className="app-footer">
          <span>
            {app.settings?.institution || '18º Batalhão de Polícia Militar'} <b>·</b> Uso
            institucional
          </span>
          <span>
            {fmtTime(app.now)} <span className="live-dot" /> Horário de Brasília
          </span>
        </footer>
      </div>
      {exit && (
        <Modal title="Sair do sistema" onClose={() => setExit(false)}>
          <p>Deseja realmente sair do sistema?</p>
          <div className="form-actions">
            <Button variant="secondary" onClick={() => setExit(false)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={() => app.logout()}>
              Sair
            </Button>
          </div>
        </Modal>
      )}
      {bell && (
        <Modal title="Central de notificações" onClose={() => setBell(false)}>
          {!notifications.length ? (
            <Empty text="Nenhuma notificação por enquanto." />
          ) : (
            notifications.map((n) => (
              <div className={`notification-item ${n.read ? 'read' : ''}`} key={n._id}>
                <strong>{n.title}</strong>
                <p>{n.message}</p>
                <small>{fmtDateTime(n.createdAt)}</small>
                {n.kind === 'urgencia' && n.emergency && app.user.role !== 'Praça' && (
                  <NavLink
                    className="button danger"
                    to={`/operacao?emergency=${n.emergency}`}
                    onClick={() => setBell(false)}
                  >
                    Urgência UU — ver localização
                  </NavLink>
                )}
                {n.kind === 'automatico' && n.occurrence && (
                  <NavLink
                    className="button secondary"
                    to={`/ocorrencias?ver=${n.occurrence}`}
                    onClick={() => setBell(false)}
                  >
                    Ver atendimento automático
                  </NavLink>
                )}
                {n.kind === 'pendente' && n.occurrence && (
                  <NavLink
                    className="button secondary"
                    to="/despachos"
                    onClick={() => {
                      setBell(false);
                      if (!n.read) app.run(() => api.patch(`/notifications/${n._id}/read`));
                    }}
                  >
                    Abrir despachos
                  </NavLink>
                )}
                {n.kind === 'pedido-apoio' && n.occurrence && (
                  <NavLink
                    className="button secondary"
                    to="/atendimento"
                    onClick={() => {
                      setBell(false);
                      if (!n.read) app.run(() => api.patch(`/notifications/${n._id}/read`));
                    }}
                  >
                    Abrir pedidos de apoio
                  </NavLink>
                )}
                {n.kind === 'chat' && n.chat && (
                  <NavLink
                    className="button secondary"
                    to={`/chat-operacional?chat=${n.chat}`}
                    onClick={() => {
                      setBell(false);
                      if (!n.read) app.run(() => api.patch(`/notifications/${n._id}/read`));
                    }}
                  >
                    Abrir conversa
                  </NavLink>
                )}
                {!n.read && (
                  <Button
                    variant="ghost"
                    onClick={() => app.run(() => api.patch(`/notifications/${n._id}/read`))}
                  >
                    Marcar como lida
                  </Button>
                )}
              </div>
            ))
          )}
        </Modal>
      )}
    </div>
  );
}
