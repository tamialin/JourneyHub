import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { postsAPI, vocabAPI, activitiesAPI, gamesAPI } from '../services/api';

export default function DashboardPage() {
  const { user, isLeader } = useAuth();
  const [stats, setStats] = useState({ posts: 0, vocabSets: 0, activities: 0, gameRooms: 0 });
  const [recentPosts, setRecentPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [posts, vocab, activities, games] = await Promise.all([
        postsAPI.getAll(1),
        vocabAPI.getSets(),
        activitiesAPI.getAll(),
        gamesAPI.getRooms(),
      ]);
      setStats({
        posts: posts.length,
        vocabSets: vocab.length,
        activities: activities.length,
        gameRooms: games.filter((g: any) => g.status !== 'finished').length,
      });
      setRecentPosts(posts.slice(0, 3));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="loading"><div className="spinner" /> 載入中...</div>;
  }

  return (
    <div>
      <div className="page-header">
        <h2>歡迎回來，{user?.name}！</h2>
        <p>{user?.group_name ? `${user.group_name} 成員` : '旅學互動平台'}</p>
      </div>

      <div className="stats-grid">
        <Link to="/community" style={{ textDecoration: 'none' }}>
          <div className="stat-card">
            <div className="stat-value">{stats.posts}</div>
            <div className="stat-label">社群貼文</div>
          </div>
        </Link>
        <Link to="/vocabulary" style={{ textDecoration: 'none' }}>
          <div className="stat-card">
            <div className="stat-value">{stats.vocabSets}</div>
            <div className="stat-label">單字集</div>
          </div>
        </Link>
        <Link to="/activities" style={{ textDecoration: 'none' }}>
          <div className="stat-card">
            <div className="stat-value">{stats.activities}</div>
            <div className="stat-label">活動任務</div>
          </div>
        </Link>
        <Link to="/games" style={{ textDecoration: 'none' }}>
          <div className="stat-card">
            <div className="stat-value">{stats.gameRooms}</div>
            <div className="stat-label">進行中遊戲</div>
          </div>
        </Link>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div>
          <div className="card">
            <div className="card-header">
              <h3>最新動態</h3>
              <Link to="/community" className="btn btn-sm btn-secondary">查看全部</Link>
            </div>
            {recentPosts.length === 0 ? (
              <div className="empty-state">
                <p>目前沒有貼文</p>
              </div>
            ) : (
              recentPosts.map(post => (
                <div key={post.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    {post.is_pinned && <span className="badge badge-warning">置頂</span>}
                    <strong style={{ fontSize: 14 }}>{post.title}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {post.author_name} · {new Date(post.created_at).toLocaleDateString('zh-TW')} · {post.comment_count} 則留言
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div>
          <div className="card">
            <h3 style={{ marginBottom: 16 }}>快速操作</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Link to="/community" className="btn btn-primary btn-block">
                💬 前往社群討論
              </Link>
              <Link to="/vocabulary" className="btn btn-secondary btn-block">
                📚 學習英語單字
              </Link>
              <Link to="/games" className="btn btn-secondary btn-block">
                🎮 加入互動遊戲
              </Link>
              <Link to="/activities" className="btn btn-secondary btn-block">
                📋 查看活動任務
              </Link>
              {isLeader && (
                <Link to="/games" className="btn btn-success btn-block">
                  ➕ 建立遊戲房間
                </Link>
              )}
            </div>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <h3 style={{ marginBottom: 12 }}>學習小提示</h3>
            <div style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.8 }}>
              <p>🌍 旅行是最好的學習方式！</p>
              <p>📝 每天學習5個新單字</p>
              <p>🗣️ 嘗試用英文描述你看到的景點</p>
              <p>🤝 和同學分享你的旅行心得</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
