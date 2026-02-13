import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { postsAPI } from '../services/api';
import { Post, Comment } from '../types';

function formatTime(dateStr: string) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '剛剛';
  if (mins < 60) return `${mins} 分鐘前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小時前`;
  return date.toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' });
}

export default function CommunityPage() {
  const { user, isLeader } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit states
  const [editingPost, setEditingPost] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editCommentContent, setEditCommentContent] = useState('');

  useEffect(() => { loadPosts(); }, []);

  const loadPosts = async () => {
    try {
      const data = await postsAPI.getAll();
      setPosts(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await postsAPI.create({ title: newTitle, content: newContent });
      setNewTitle('');
      setNewContent('');
      setShowCreate(false);
      loadPosts();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPost = async (post: Post) => {
    try {
      const data = await postsAPI.getOne(post.id);
      setSelectedPost(data);
      setEditingPost(false);
      setEditingCommentId(null);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !newComment.trim()) return;
    setSubmitting(true);
    try {
      await postsAPI.addComment(selectedPost.id, newComment);
      setNewComment('');
      const data = await postsAPI.getOne(selectedPost.id);
      setSelectedPost(data);
      loadPosts();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (postId: number) => {
    if (!window.confirm('確定要刪除這篇貼文嗎？')) return;
    try {
      await postsAPI.delete(postId);
      setSelectedPost(null);
      loadPosts();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handlePin = async (postId: number) => {
    try {
      await postsAPI.togglePin(postId);
      loadPosts();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Edit post
  const startEditPost = () => {
    if (!selectedPost) return;
    setEditTitle(selectedPost.title);
    setEditContent(selectedPost.content);
    setEditingPost(true);
  };

  const handleEditPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost) return;
    setSubmitting(true);
    try {
      await postsAPI.update(selectedPost.id, { title: editTitle, content: editContent });
      setEditingPost(false);
      const data = await postsAPI.getOne(selectedPost.id);
      setSelectedPost(data);
      loadPosts();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Edit comment
  const startEditComment = (comment: Comment) => {
    setEditingCommentId(comment.id);
    setEditCommentContent(comment.content);
  };

  const handleEditComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCommentId || !selectedPost) return;
    setSubmitting(true);
    try {
      await postsAPI.updateComment(editingCommentId, editCommentContent);
      setEditingCommentId(null);
      setEditCommentContent('');
      const data = await postsAPI.getOne(selectedPost.id);
      setSelectedPost(data);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="loading"><div className="spinner" /> 載入中...</div>;
  }

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>社群討論</h2>
            <p>分享旅行心得、討論景點與任務</p>
          </div>
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            ✏️ 發表貼文
          </button>
        </div>
      </div>

      {posts.length === 0 ? (
        <div className="empty-state">
          <div className="icon">💬</div>
          <p>目前沒有貼文，成為第一個發文的人吧！</p>
        </div>
      ) : (
        posts.map(post => (
          <div
            key={post.id}
            className={`post-card ${post.is_pinned ? 'pinned' : ''}`}
            onClick={() => handleOpenPost(post)}
            style={{ cursor: 'pointer' }}
          >
            <div className="post-author">
              <div className="avatar">{post.author_name.charAt(0)}</div>
              <div className="meta">
                <div className="name">
                  {post.author_name}
                  {post.author_role === 'leader' && <span className="badge badge-primary" style={{ marginLeft: 6 }}>教師</span>}
                  {post.author_role === 'admin' && <span className="badge badge-danger" style={{ marginLeft: 6 }}>管理員</span>}
                </div>
                <div className="time">{formatTime(post.created_at)}</div>
              </div>
              {post.is_pinned && <span className="badge badge-warning">📌 置頂</span>}
            </div>
            <h3>{post.title}</h3>
            <div className="post-content">
              {post.content.length > 200 ? post.content.substring(0, 200) + '...' : post.content}
            </div>
            <div className="post-footer">
              <span>💬 {post.comment_count} 則留言</span>
              <span>{post.visibility === 'public' ? '🌐 公開' : '👥 團隊'}</span>
            </div>
          </div>
        ))
      )}

      {/* 建立貼文 Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>發表新貼文</h3>
            <form onSubmit={handleCreatePost}>
              <div className="form-group">
                <label>標題</label>
                <input
                  className="form-control"
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="輸入貼文標題"
                  required
                />
              </div>
              <div className="form-group">
                <label>內容</label>
                <textarea
                  className="form-control"
                  value={newContent}
                  onChange={e => setNewContent(e.target.value)}
                  placeholder="分享你的想法..."
                  required
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>取消</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? '發布中...' : '發布'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 貼文詳情 Modal */}
      {selectedPost && (
        <div className="modal-overlay" onClick={() => setSelectedPost(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="post-author">
              <div className="avatar">{selectedPost.author_name.charAt(0)}</div>
              <div className="meta">
                <div className="name">{selectedPost.author_name}</div>
                <div className="time">{formatTime(selectedPost.created_at)}</div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                {isLeader && (
                  <button className="btn btn-sm btn-secondary" onClick={() => handlePin(selectedPost.id)}>
                    {selectedPost.is_pinned ? '取消置頂' : '📌 置頂'}
                  </button>
                )}
                {(selectedPost.author_id === user?.id || user?.role === 'admin') && !editingPost && (
                  <button className="btn btn-sm btn-secondary" onClick={startEditPost}>✏️ 編輯</button>
                )}
                {(selectedPost.author_id === user?.id || isLeader) && (
                  <button className="btn btn-sm btn-danger" onClick={() => handleDelete(selectedPost.id)}>刪除</button>
                )}
              </div>
            </div>

            {editingPost ? (
              <form onSubmit={handleEditPost} style={{ margin: '16px 0' }}>
                <div className="form-group">
                  <label>標題</label>
                  <input
                    className="form-control"
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>內容</label>
                  <textarea
                    className="form-control"
                    value={editContent}
                    onChange={e => setEditContent(e.target.value)}
                    required
                  />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                    {submitting ? '儲存中...' : '儲存'}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingPost(false)}>取消</button>
                </div>
              </form>
            ) : (
              <>
                <h3 style={{ margin: '16px 0 8px' }}>{selectedPost.title}</h3>
                <div style={{ fontSize: 14, lineHeight: 1.8, color: 'var(--text-secondary)', marginBottom: 20 }}>
                  {selectedPost.content}
                </div>
              </>
            )}

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <h4 style={{ fontSize: 14, marginBottom: 12 }}>留言 ({selectedPost.comments?.length || 0})</h4>

              {selectedPost.comments?.map(comment => (
                <div key={comment.id} className="comment">
                  {editingCommentId === comment.id ? (
                    <form onSubmit={handleEditComment} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        className="form-control"
                        value={editCommentContent}
                        onChange={e => setEditCommentContent(e.target.value)}
                        style={{ flex: 1 }}
                        autoFocus
                      />
                      <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>儲存</button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingCommentId(null)}>取消</button>
                    </form>
                  ) : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <strong style={{ fontSize: 13 }}>{comment.author_name}</strong>
                        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{formatTime(comment.created_at)}</span>
                        {(comment.author_id === user?.id || user?.role === 'admin') && (
                          <button
                            className="btn btn-sm btn-secondary"
                            style={{ padding: '1px 6px', fontSize: 11 }}
                            onClick={() => startEditComment(comment)}
                          >
                            編輯
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{comment.content}</div>
                    </>
                  )}
                </div>
              ))}

              <form onSubmit={handleAddComment} style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                <input
                  className="form-control"
                  value={newComment}
                  onChange={e => setNewComment(e.target.value)}
                  placeholder="輸入留言..."
                  style={{ flex: 1 }}
                />
                <button type="submit" className="btn btn-primary" disabled={submitting}>送出</button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
