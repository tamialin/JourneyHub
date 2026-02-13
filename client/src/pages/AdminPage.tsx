import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { groupsAPI } from '../services/api';
import { JoinCode } from '../types';

export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'groups' | 'codes' | 'pending'>('groups');
  const [groups, setGroups] = useState<any[]>([]);
  const [codes, setCodes] = useState<JoinCode[]>([]);
  const [pendingUsers, setPendingUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);

  useEffect(() => { loadData(); }, [tab]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'groups') {
        const data = await groupsAPI.getAll();
        setGroups(data);
      } else if (tab === 'codes' && selectedGroupId) {
        const data = await groupsAPI.getCodes(selectedGroupId);
        setCodes(data);
      } else if (tab === 'pending') {
        const data = await groupsAPI.getPendingUsers();
        setPendingUsers(data);
      }
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await groupsAPI.create({ name: newGroupName, description: newGroupDesc });
      setShowCreateGroup(false);
      setNewGroupName('');
      setNewGroupDesc('');
      loadData();
    } catch (err: any) { alert(err.message); }
  };

  const handleViewCodes = async (groupId: number) => {
    setSelectedGroupId(groupId);
    setTab('codes');
    try {
      const data = await groupsAPI.getCodes(groupId);
      setCodes(data);
    } catch (err) { console.error(err); }
  };

  const handleCreateCode = async () => {
    if (!selectedGroupId) return;
    try {
      await groupsAPI.createCode(selectedGroupId, { maxUses: 50 });
      const data = await groupsAPI.getCodes(selectedGroupId);
      setCodes(data);
    } catch (err: any) { alert(err.message); }
  };

  const handleToggleCode = async (codeId: number) => {
    try {
      await groupsAPI.toggleCode(codeId);
      if (selectedGroupId) {
        const data = await groupsAPI.getCodes(selectedGroupId);
        setCodes(data);
      }
    } catch (err: any) { alert(err.message); }
  };

  const handleApproveUser = async (userId: number, approved: boolean) => {
    try {
      await groupsAPI.approveUser(userId, approved);
      const data = await groupsAPI.getPendingUsers();
      setPendingUsers(data);
    } catch (err: any) { alert(err.message); }
  };

  return (
    <div>
      <div className="page-header">
        <h2>管理後台</h2>
        <p>管理旅行團組、加入碼與使用者</p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24 }}>
        <button className={`btn ${tab === 'groups' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('groups')}>
          旅行團組
        </button>
        <button className={`btn ${tab === 'codes' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { if (groups.length > 0 && !selectedGroupId) setSelectedGroupId(groups[0].id); setTab('codes'); }}>
          加入碼管理
        </button>
        <button className={`btn ${tab === 'pending' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('pending')}>
          待審核使用者
          {pendingUsers.length > 0 && <span className="badge badge-danger" style={{ marginLeft: 4 }}>{pendingUsers.length}</span>}
        </button>
      </div>

      {/* Groups Tab */}
      {tab === 'groups' && (
        <div>
          <div style={{ marginBottom: 16 }}>
            <button className="btn btn-primary" onClick={() => setShowCreateGroup(true)}>
              ➕ 建立新團組
            </button>
          </div>

          {loading ? (
            <div className="loading"><div className="spinner" /> 載入中...</div>
          ) : (
            <div className="grid grid-3">
              {groups.map(g => (
                <div key={g.id} className="card">
                  <h3 style={{ marginBottom: 4 }}>{g.name}</h3>
                  {g.description && <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>{g.description}</p>}
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                    👥 {g.member_count} 位成員
                  </div>
                  <button className="btn btn-sm btn-secondary" onClick={() => handleViewCodes(g.id)}>
                    管理加入碼
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Codes Tab */}
      {tab === 'codes' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <select className="form-control" value={selectedGroupId || ''} onChange={e => { setSelectedGroupId(parseInt(e.target.value)); }} style={{ width: 200 }}>
                {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
            <button className="btn btn-primary" onClick={handleCreateCode}>
              ➕ 產生新加入碼
            </button>
          </div>

          {codes.length === 0 ? (
            <div className="empty-state"><p>此團組尚無加入碼</p></div>
          ) : (
            <div>
              {codes.map(code => (
                <div key={code.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontFamily: 'monospace', fontSize: 20, fontWeight: 700, letterSpacing: 3, color: 'var(--primary)' }}>
                      {code.code}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      已使用 {code.current_uses}/{code.max_uses} 次
                      {code.expires_at && ` · 到期日：${new Date(code.expires_at).toLocaleDateString('zh-TW')}`}
                      {code.requires_approval && ' · 需審核'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span className={`badge ${code.is_active ? 'badge-success' : 'badge-danger'}`}>
                      {code.is_active ? '啟用中' : '已停用'}
                    </span>
                    <button className="btn btn-sm btn-secondary" onClick={() => handleToggleCode(code.id)}>
                      {code.is_active ? '停用' : '啟用'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pending Users Tab */}
      {tab === 'pending' && (
        <div>
          {loading ? (
            <div className="loading"><div className="spinner" /> 載入中...</div>
          ) : pendingUsers.length === 0 ? (
            <div className="empty-state"><p>沒有待審核的使用者</p></div>
          ) : (
            pendingUsers.map(u => (
              <div key={u.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{u.name}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {u.email} · {u.group_name} · 申請時間：{new Date(u.created_at).toLocaleDateString('zh-TW')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-sm btn-success" onClick={() => handleApproveUser(u.id, true)}>核准</button>
                  <button className="btn btn-sm btn-danger" onClick={() => handleApproveUser(u.id, false)}>拒絕</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateGroup && (
        <div className="modal-overlay" onClick={() => setShowCreateGroup(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>建立新旅行團組</h3>
            <form onSubmit={handleCreateGroup}>
              <div className="form-group">
                <label>團組名稱</label>
                <input className="form-control" value={newGroupName} onChange={e => setNewGroupName(e.target.value)} placeholder="例如：歐洲探索團" required />
              </div>
              <div className="form-group">
                <label>描述</label>
                <textarea className="form-control" value={newGroupDesc} onChange={e => setNewGroupDesc(e.target.value)} placeholder="團組簡介..." />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateGroup(false)}>取消</button>
                <button type="submit" className="btn btn-primary">建立</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
