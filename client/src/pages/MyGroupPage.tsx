import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { groupsAPI } from '../services/api';
import { Group } from '../types';

const roleLabels: Record<string, string> = {
  admin: '管理員',
  leader: '教師',
  student: '學生',
};

export default function MyGroupPage() {
  const { user } = useAuth();
  const [group, setGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadGroup(); }, []);

  const loadGroup = async () => {
    try {
      const data = await groupsAPI.getMyGroup();
      setGroup(data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  if (loading) return <div className="loading"><div className="spinner" /> 載入中...</div>;

  if (!group) {
    return (
      <div className="empty-state" style={{ marginTop: 40 }}>
        <div className="icon">👥</div>
        <p>您尚未加入任何旅行團</p>
      </div>
    );
  }

  const leaders = group.members?.filter(m => m.role === 'leader' || m.role === 'admin') || [];
  const students = group.members?.filter(m => m.role === 'student') || [];

  return (
    <div>
      <div className="page-header">
        <h2>我的團隊</h2>
        <p>{group.name}</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">{group.member_count}</div>
          <div className="stat-label">團隊成員</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{leaders.length}</div>
          <div className="stat-label">教師/管理員</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{students.length}</div>
          <div className="stat-label">學生</div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 8 }}>團隊資訊</h3>
        {group.description && (
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.7 }}>
            {group.description}
          </p>
        )}
        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          建立時間：{new Date(group.created_at).toLocaleDateString('zh-TW')}
        </div>
      </div>

      {leaders.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>教師 / 負責人</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {leaders.map(member => (
              <div key={member.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 16px', background: '#F8FAFC', borderRadius: 8 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', background: '#F59E0B', color: 'white',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14
                }}>
                  {member.name.charAt(0)}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{member.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{roleLabels[member.role]}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <h3 style={{ marginBottom: 12 }}>學生成員 ({students.length})</h3>
        {students.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>目前沒有學生成員</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
            {students.map(member => (
              <div key={member.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#F8FAFC', borderRadius: 8 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: '50%', background: 'var(--primary-light)', color: 'white',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12
                }}>
                  {member.name.charAt(0)}
                </div>
                <span style={{ fontWeight: 500, fontSize: 14 }}>{member.name}</span>
                {member.id === user?.id && <span className="badge badge-primary">我</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
