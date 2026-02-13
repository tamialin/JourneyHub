import React, { useState, useEffect, useCallback } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { notificationsAPI } from '../services/api';
import { Notification } from '../types';

const roleLabels: Record<string, string> = {
  admin: '系統管理員',
  leader: '團隊教師',
  student: '學生',
};

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '剛剛';
  if (mins < 60) return `${mins} 分鐘前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小時前`;
  const days = Math.floor(hours / 24);
  return `${days} 天前`;
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  const loadUnreadCount = useCallback(async () => {
    try {
      const data = await notificationsAPI.getUnreadCount();
      setUnreadCount(data.count);
    } catch {}
  }, []);

  const loadNotifications = async () => {
    try {
      const data = await notificationsAPI.getAll();
      setNotifications(data);
    } catch {}
  };

  // Poll for new notifications every 15 seconds
  useEffect(() => {
    loadUnreadCount();
    const interval = setInterval(loadUnreadCount, 15000);
    return () => clearInterval(interval);
  }, [loadUnreadCount]);

  const handleOpenNotifications = async () => {
    if (showNotifications) {
      setShowNotifications(false);
      return;
    }
    await loadNotifications();
    setShowNotifications(true);
  };

  const handleClickNotification = async (notif: Notification) => {
    if (!notif.is_read) {
      await notificationsAPI.markRead(notif.id);
      setUnreadCount(c => Math.max(0, c - 1));
      setNotifications(prev =>
        prev.map(n => n.id === notif.id ? { ...n, is_read: true } : n)
      );
    }
    setShowNotifications(false);
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const handleMarkAllRead = async () => {
    await notificationsAPI.markAllRead();
    setUnreadCount(0);
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-layout">
      <button className="mobile-menu-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
        {sidebarOpen ? '✕' : '☰'}
      </button>

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <h1>JourneyHub</h1>
          <p>旅學互動平台</p>
        </div>

        <ul className="sidebar-nav">
          <li>
            <NavLink to="/dashboard" onClick={() => setSidebarOpen(false)}>
              <span className="icon">🏠</span> 首頁總覽
            </NavLink>
          </li>
          <li>
            <NavLink to="/community" onClick={() => setSidebarOpen(false)}>
              <span className="icon">💬</span> 社群討論
            </NavLink>
          </li>
          <li>
            <NavLink to="/vocabulary" onClick={() => setSidebarOpen(false)}>
              <span className="icon">📚</span> 英語學習
            </NavLink>
          </li>
          <li>
            <NavLink to="/games" onClick={() => setSidebarOpen(false)}>
              <span className="icon">🎮</span> 互動遊戲
            </NavLink>
          </li>
          <li>
            <NavLink to="/activities" onClick={() => setSidebarOpen(false)}>
              <span className="icon">📋</span> 活動任務
            </NavLink>
          </li>
          <li>
            <NavLink to="/my-group" onClick={() => setSidebarOpen(false)}>
              <span className="icon">👥</span> 我的團隊
            </NavLink>
          </li>
          {isAdmin && (
            <li>
              <NavLink to="/admin" onClick={() => setSidebarOpen(false)}>
                <span className="icon">⚙️</span> 管理後台
              </NavLink>
            </li>
          )}
        </ul>

        <div className="sidebar-user">
          <div className="user-info">
            <div className="avatar">{user?.name?.charAt(0)}</div>
            <div style={{ flex: 1 }}>
              <div className="user-name">{user?.name}</div>
              <div className="user-role">
                {roleLabels[user?.role || ''] || user?.role}
                {user?.group_name && ` · ${user.group_name}`}
              </div>
            </div>
            {/* Notification Bell */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={handleOpenNotifications}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer', fontSize: 20,
                  padding: 4, position: 'relative',
                }}
                title="通知"
              >
                🔔
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute', top: -4, right: -4,
                    background: '#EF4444', color: 'white',
                    fontSize: 10, fontWeight: 700,
                    width: 18, height: 18, borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>
          <button className="btn btn-secondary btn-sm btn-block" onClick={handleLogout}>
            登出
          </button>
        </div>
      </aside>

      <main className="main-content">
        {children}
      </main>

      {/* Notification Dropdown */}
      {showNotifications && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 199 }}
            onClick={() => setShowNotifications(false)}
          />
          <div style={{
            position: 'fixed', bottom: 70, left: 16, width: 320,
            background: 'white', borderRadius: 12, boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
            zIndex: 200, maxHeight: 420, display: 'flex', flexDirection: 'column',
            border: '1px solid var(--border)',
          }}>
            <div style={{
              padding: '14px 16px', borderBottom: '1px solid var(--border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <h4 style={{ fontSize: 15, fontWeight: 700 }}>通知</h4>
              {unreadCount > 0 && (
                <button
                  className="btn btn-sm btn-secondary"
                  style={{ fontSize: 11 }}
                  onClick={handleMarkAllRead}
                >
                  全部已讀
                </button>
              )}
            </div>

            <div style={{ overflowY: 'auto', flex: 1 }}>
              {notifications.length === 0 ? (
                <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                  沒有通知
                </div>
              ) : (
                notifications.map(notif => (
                  <div
                    key={notif.id}
                    onClick={() => handleClickNotification(notif)}
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--border)',
                      cursor: 'pointer',
                      background: notif.is_read ? 'white' : '#EEF2FF',
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = '#F8FAFC')}
                    onMouseLeave={e => (e.currentTarget.style.background = notif.is_read ? 'white' : '#EEF2FF')}
                  >
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <span style={{ fontSize: 16, marginTop: 2 }}>
                        {notif.type === 'comment' ? '💬' : '🔔'}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: 13, fontWeight: notif.is_read ? 400 : 600,
                          color: 'var(--text)',
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }}>
                          {notif.title}
                        </div>
                        <div style={{
                          fontSize: 12, color: 'var(--text-secondary)', marginTop: 2,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }}>
                          {notif.message}
                        </div>
                        <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>
                          {timeAgo(notif.created_at)}
                        </div>
                      </div>
                      {!notif.is_read && (
                        <span style={{
                          width: 8, height: 8, borderRadius: '50%',
                          background: 'var(--primary)', flexShrink: 0, marginTop: 6,
                        }} />
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {sidebarOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 99 }}
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
}
