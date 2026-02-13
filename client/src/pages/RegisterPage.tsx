import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const result = await register(email, password, name, joinCode);
      if (result.needsApproval) {
        setSuccess('註冊成功！您的帳號正在等待管理員審核，審核通過後即可登入。');
      } else {
        navigate('/dashboard');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>加入 JourneyHub</h1>
        <p className="subtitle">請輸入團隊加入碼來完成註冊</p>

        {error && <div className="error-msg">{error}</div>}
        {success && (
          <div style={{ background: '#D1FAE5', color: '#059669', padding: '10px 14px', borderRadius: 8, fontSize: 13, marginBottom: 16 }}>
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>姓名</label>
            <input
              type="text"
              className="form-control"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="請輸入您的姓名"
              required
            />
          </div>
          <div className="form-group">
            <label>電子郵件</label>
            <input
              type="email"
              className="form-control"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="請輸入電子郵件"
              required
            />
          </div>
          <div className="form-group">
            <label>密碼</label>
            <input
              type="password"
              className="form-control"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="請設定密碼（至少6個字元）"
              minLength={6}
              required
            />
          </div>
          <div className="form-group">
            <label>團隊加入碼</label>
            <input
              type="text"
              className="form-control"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase())}
              placeholder="例如：EURO-7H2K9"
              style={{ fontFamily: 'monospace', letterSpacing: 2 }}
              required
            />
            <small style={{ color: '#64748B', fontSize: 12 }}>
              請向您的老師或團隊負責人索取加入碼
            </small>
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? '註冊中...' : '註冊'}
          </button>
        </form>

        <div className="switch-link">
          已有帳號？ <Link to="/login">返回登入</Link>
        </div>
      </div>
    </div>
  );
}
