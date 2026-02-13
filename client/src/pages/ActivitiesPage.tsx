import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { activitiesAPI } from '../services/api';
import { Activity } from '../types';

const typeLabels: Record<string, string> = {
  mission: '🎯 任務',
  checkin: '📍 打卡',
  reminder: '⏰ 提醒',
  assignment: '📝 作業',
};

const typeClasses: Record<string, string> = {
  mission: 'type-mission',
  checkin: 'type-checkin',
  reminder: 'type-reminder',
  assignment: 'type-assignment',
};

export default function ActivitiesPage() {
  const { user, isLeader } = useAuth();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [submitContent, setSubmitContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Create form
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState('mission');
  const [newLocation, setNewLocation] = useState('');
  const [newDueDate, setNewDueDate] = useState('');

  useEffect(() => { loadActivities(); }, []);

  const loadActivities = async () => {
    try {
      const data = await activitiesAPI.getAll();
      setActivities(data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const openActivity = async (id: number) => {
    try {
      const data = await activitiesAPI.getOne(id);
      setSelectedActivity(data);
    } catch (err) { console.error(err); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedActivity) return;
    setSubmitting(true);
    try {
      await activitiesAPI.submit(selectedActivity.id, submitContent);
      setSubmitContent('');
      openActivity(selectedActivity.id);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (subId: number, status: string) => {
    try {
      const feedback = status === 'rejected' ? window.prompt('請輸入拒絕原因：') : undefined;
      await activitiesAPI.reviewSubmission(subId, status, feedback || undefined);
      if (selectedActivity) openActivity(selectedActivity.id);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await activitiesAPI.create({
        title: newTitle,
        description: newDesc,
        activityType: newType,
        location: newLocation || undefined,
        dueDate: newDueDate || undefined,
      });
      setShowCreate(false);
      setNewTitle('');
      setNewDesc('');
      setNewType('mission');
      setNewLocation('');
      setNewDueDate('');
      loadActivities();
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (loading) return <div className="loading"><div className="spinner" /> 載入中...</div>;

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>活動任務</h2>
            <p>完成旅行任務、打卡景點、提交作業</p>
          </div>
          {isLeader && (
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
              ➕ 發布活動
            </button>
          )}
        </div>
      </div>

      {activities.length === 0 ? (
        <div className="empty-state">
          <div className="icon">📋</div>
          <p>目前沒有活動任務</p>
        </div>
      ) : (
        activities.map(act => (
          <div key={act.id} className="activity-card" onClick={() => openActivity(act.id)} style={{ cursor: 'pointer' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <span className={`type-badge ${typeClasses[act.activity_type]}`}>
                  {typeLabels[act.activity_type]}
                </span>
                {!act.is_active && <span className="badge badge-info" style={{ marginLeft: 4 }}>已結束</span>}
                <h3 style={{ marginTop: 8 }}>{act.title}</h3>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {act.submission_count} 人提交
                </div>
              </div>
            </div>
            {act.description && (
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 8, lineHeight: 1.7 }}>
                {act.description.length > 150 ? act.description.substring(0, 150) + '...' : act.description}
              </p>
            )}
            <div style={{ display: 'flex', gap: 16, marginTop: 12, fontSize: 12, color: 'var(--text-secondary)' }}>
              {act.location && <span>📍 {act.location}</span>}
              {act.due_date && <span>⏰ 截止：{new Date(act.due_date).toLocaleDateString('zh-TW')}</span>}
              <span>👤 {act.created_by_name}</span>
            </div>
          </div>
        ))
      )}

      {/* 活動詳情 Modal */}
      {selectedActivity && (
        <div className="modal-overlay" onClick={() => setSelectedActivity(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <span className={`type-badge ${typeClasses[selectedActivity.activity_type]}`}>
              {typeLabels[selectedActivity.activity_type]}
            </span>
            <h3 style={{ marginTop: 8 }}>{selectedActivity.title}</h3>

            {selectedActivity.description && (
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '12px 0', lineHeight: 1.8 }}>
                {selectedActivity.description}
              </p>
            )}

            <div style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20 }}>
              {selectedActivity.location && <span>📍 {selectedActivity.location}</span>}
              {selectedActivity.due_date && <span>⏰ {new Date(selectedActivity.due_date).toLocaleDateString('zh-TW')}</span>}
            </div>

            {/* 學生提交區 */}
            {user?.role === 'student' && selectedActivity.is_active && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, marginTop: 16 }}>
                {selectedActivity.my_submission ? (
                  <div>
                    <h4 style={{ fontSize: 14, marginBottom: 8 }}>我的提交</h4>
                    <div style={{ padding: 12, background: '#F8FAFC', borderRadius: 8 }}>
                      <p style={{ fontSize: 14 }}>{selectedActivity.my_submission.content}</p>
                      <div style={{ marginTop: 8 }}>
                        <span className={`badge ${
                          selectedActivity.my_submission.status === 'approved' ? 'badge-success' :
                          selectedActivity.my_submission.status === 'rejected' ? 'badge-danger' : 'badge-warning'
                        }`}>
                          {selectedActivity.my_submission.status === 'submitted' ? '待審核' :
                           selectedActivity.my_submission.status === 'approved' ? '已通過' : '已退回'}
                        </span>
                      </div>
                      {selectedActivity.my_submission.feedback && (
                        <div style={{ marginTop: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                          教師回饋：{selectedActivity.my_submission.feedback}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <h4 style={{ fontSize: 14, marginBottom: 8 }}>提交任務</h4>
                    <form onSubmit={handleSubmit}>
                      <textarea
                        className="form-control"
                        value={submitContent}
                        onChange={e => setSubmitContent(e.target.value)}
                        placeholder="輸入您的任務內容..."
                        required
                      />
                      <button type="submit" className="btn btn-primary" style={{ marginTop: 8 }} disabled={submitting}>
                        {submitting ? '提交中...' : '提交'}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* 教師審核區 */}
            {isLeader && selectedActivity.submissions && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, marginTop: 16 }}>
                <h4 style={{ fontSize: 14, marginBottom: 12 }}>學生提交 ({selectedActivity.submissions.length})</h4>
                {selectedActivity.submissions.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>尚無學生提交</p>
                ) : (
                  selectedActivity.submissions.map(sub => (
                    <div key={sub.id} style={{ padding: 12, background: '#F8FAFC', borderRadius: 8, marginBottom: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <strong style={{ fontSize: 13 }}>{sub.user_name}</strong>
                        <span className={`badge ${
                          sub.status === 'approved' ? 'badge-success' :
                          sub.status === 'rejected' ? 'badge-danger' : 'badge-warning'
                        }`}>
                          {sub.status === 'submitted' ? '待審核' :
                           sub.status === 'approved' ? '已通過' : '已退回'}
                        </span>
                      </div>
                      <p style={{ fontSize: 14, marginBottom: 8 }}>{sub.content}</p>
                      {sub.status === 'submitted' && (
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn btn-sm btn-success" onClick={() => handleReview(sub.id, 'approved')}>
                            通過
                          </button>
                          <button className="btn btn-sm btn-danger" onClick={() => handleReview(sub.id, 'rejected')}>
                            退回
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setSelectedActivity(null)}>關閉</button>
            </div>
          </div>
        </div>
      )}

      {/* 建立活動 Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>發布新活動</h3>
            <form onSubmit={handleCreate}>
              <div className="form-group">
                <label>活動名稱</label>
                <input className="form-control" value={newTitle} onChange={e => setNewTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>活動類型</label>
                <select className="form-control" value={newType} onChange={e => setNewType(e.target.value)}>
                  <option value="mission">🎯 任務</option>
                  <option value="checkin">📍 打卡</option>
                  <option value="reminder">⏰ 提醒</option>
                  <option value="assignment">📝 作業</option>
                </select>
              </div>
              <div className="form-group">
                <label>說明</label>
                <textarea className="form-control" value={newDesc} onChange={e => setNewDesc(e.target.value)} />
              </div>
              <div className="form-group">
                <label>地點（選填）</label>
                <input className="form-control" value={newLocation} onChange={e => setNewLocation(e.target.value)} />
              </div>
              <div className="form-group">
                <label>截止日期（選填）</label>
                <input type="datetime-local" className="form-control" value={newDueDate} onChange={e => setNewDueDate(e.target.value)} />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>取消</button>
                <button type="submit" className="btn btn-primary">發布</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
