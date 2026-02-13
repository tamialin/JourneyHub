import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { vocabAPI } from '../services/api';
import { VocabularySet, VocabularyWord } from '../types';

export default function VocabularyPage() {
  const { isLeader } = useAuth();
  const [sets, setSets] = useState<VocabularySet[]>([]);
  const [selectedSet, setSelectedSet] = useState<VocabularySet | null>(null);
  const [mode, setMode] = useState<'list' | 'study' | 'quiz'>('list');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizAnswer, setQuizAnswer] = useState('');
  const [quizResult, setQuizResult] = useState<null | boolean>(null);
  const [quizFinished, setQuizFinished] = useState(false);

  // Study state
  const [cardFlipped, setCardFlipped] = useState(false);
  const [studyIndex, setStudyIndex] = useState(0);

  // Create state
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newWords, setNewWords] = useState([{ word: '', translation: '', pronunciation: '', exampleSentence: '' }]);

  useEffect(() => { loadSets(); }, []);

  const loadSets = async () => {
    try {
      const data = await vocabAPI.getSets();
      setSets(data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const openSet = async (setId: number) => {
    try {
      const data = await vocabAPI.getSet(setId);
      setSelectedSet(data);
      setMode('study');
      setStudyIndex(0);
      setCardFlipped(false);
    } catch (err) { console.error(err); }
  };

  const startQuiz = () => {
    if (!selectedSet?.words?.length) return;
    setMode('quiz');
    setQuizIndex(0);
    setQuizScore(0);
    setQuizAnswer('');
    setQuizResult(null);
    setQuizFinished(false);
  };

  const submitQuizAnswer = () => {
    if (!selectedSet?.words) return;
    const currentWord = selectedSet.words[quizIndex];
    const isCorrect = quizAnswer.toLowerCase().trim() === currentWord.word.toLowerCase().trim();
    if (isCorrect) setQuizScore(s => s + 1);
    setQuizResult(isCorrect);
  };

  const nextQuizQuestion = async () => {
    if (!selectedSet?.words) return;
    if (quizIndex + 1 >= selectedSet.words.length) {
      setQuizFinished(true);
      try {
        await vocabAPI.submitQuiz(selectedSet.id, quizScore + (quizResult ? 0 : 0), selectedSet.words.length);
      } catch (err) { console.error(err); }
      return;
    }
    setQuizIndex(i => i + 1);
    setQuizAnswer('');
    setQuizResult(null);
  };

  const handleCreateSet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const validWords = newWords.filter(w => w.word && w.translation);
      await vocabAPI.createSet({
        title: newTitle,
        description: newDesc,
        words: validWords,
      });
      setShowCreate(false);
      setNewTitle('');
      setNewDesc('');
      setNewWords([{ word: '', translation: '', pronunciation: '', exampleSentence: '' }]);
      loadSets();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const addWordField = () => {
    setNewWords([...newWords, { word: '', translation: '', pronunciation: '', exampleSentence: '' }]);
  };

  const updateWordField = (idx: number, field: string, value: string) => {
    const updated = [...newWords];
    (updated[idx] as any)[field] = value;
    setNewWords(updated);
  };

  if (loading) return <div className="loading"><div className="spinner" /> 載入中...</div>;

  // 學習模式
  if (selectedSet && mode === 'study') {
    const words = selectedSet.words || [];
    const currentWord = words[studyIndex];

    return (
      <div>
        <div className="page-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <button className="btn btn-secondary btn-sm" onClick={() => { setSelectedSet(null); setMode('list'); }} style={{ marginBottom: 8 }}>
                ← 返回列表
              </button>
              <h2>{selectedSet.title}</h2>
              <p>{selectedSet.description} · {words.length} 個單字</p>
            </div>
            <button className="btn btn-primary" onClick={startQuiz}>開始測驗</button>
          </div>
        </div>

        {currentWord && (
          <div style={{ maxWidth: 500, margin: '0 auto' }}>
            <div
              className="vocab-card"
              onClick={() => setCardFlipped(!cardFlipped)}
              style={{ minHeight: 200, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}
            >
              {!cardFlipped ? (
                <>
                  <div className="word">{currentWord.word}</div>
                  {currentWord.pronunciation && <div className="pronunciation">{currentWord.pronunciation}</div>}
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 12 }}>點擊翻轉查看翻譯</div>
                </>
              ) : (
                <>
                  <div className="translation" style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>{currentWord.translation}</div>
                  <div className="word" style={{ fontSize: 16 }}>{currentWord.word}</div>
                  {currentWord.example_sentence && (
                    <div className="example" style={{ marginTop: 12 }}>{currentWord.example_sentence}</div>
                  )}
                </>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
              <button
                className="btn btn-secondary"
                disabled={studyIndex === 0}
                onClick={() => { setStudyIndex(i => i - 1); setCardFlipped(false); }}
              >
                ← 上一個
              </button>
              <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                {studyIndex + 1} / {words.length}
              </span>
              <button
                className="btn btn-primary"
                disabled={studyIndex >= words.length - 1}
                onClick={() => { setStudyIndex(i => i + 1); setCardFlipped(false); }}
              >
                下一個 →
              </button>
            </div>
          </div>
        )}

        <div style={{ marginTop: 32 }}>
          <h3 style={{ marginBottom: 12 }}>所有單字</h3>
          <div className="grid grid-2">
            {words.map((w, i) => (
              <div key={w.id} className="vocab-card" onClick={() => { setStudyIndex(i); setCardFlipped(false); }}>
                <div className="word">{w.word}</div>
                <div className="translation">{w.translation}</div>
                {w.pronunciation && <div className="pronunciation">{w.pronunciation}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 測驗模式
  if (selectedSet && mode === 'quiz') {
    const words = selectedSet.words || [];

    if (quizFinished) {
      return (
        <div style={{ maxWidth: 500, margin: '40px auto', textAlign: 'center' }}>
          <div className="card" style={{ padding: 40 }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🎉</div>
            <h2>測驗完成！</h2>
            <div style={{ fontSize: 36, fontWeight: 700, color: 'var(--primary)', margin: '16px 0' }}>
              {quizScore} / {words.length}
            </div>
            <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 24 }}>
              正確率 {Math.round((quizScore / words.length) * 100)}%
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={startQuiz}>再測一次</button>
              <button className="btn btn-secondary" onClick={() => setMode('study')}>返回學習</button>
            </div>
          </div>
        </div>
      );
    }

    const currentWord = words[quizIndex];
    return (
      <div style={{ maxWidth: 500, margin: '40px auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, fontSize: 14, color: 'var(--text-secondary)' }}>
          <span>第 {quizIndex + 1} 題 / 共 {words.length} 題</span>
          <span>得分: {quizScore}</span>
        </div>

        <div className="card" style={{ textAlign: 'center', padding: 32 }}>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 8 }}>請輸入以下中文對應的英文單字：</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 24 }}>{currentWord.translation}</div>

          {quizResult === null ? (
            <form onSubmit={e => { e.preventDefault(); submitQuizAnswer(); }}>
              <input
                className="form-control"
                value={quizAnswer}
                onChange={e => setQuizAnswer(e.target.value)}
                placeholder="輸入英文單字..."
                autoFocus
                style={{ textAlign: 'center', fontSize: 18 }}
              />
              <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 12 }}>確認</button>
            </form>
          ) : (
            <div>
              <div style={{
                padding: 16, borderRadius: 8, marginBottom: 16,
                background: quizResult ? '#D1FAE5' : '#FEE2E2',
                color: quizResult ? '#059669' : '#DC2626',
                fontSize: 16, fontWeight: 600
              }}>
                {quizResult ? '✅ 正確！' : `❌ 錯誤！正確答案：${currentWord.word}`}
              </div>
              <button className="btn btn-primary btn-block" onClick={nextQuizQuestion}>
                {quizIndex + 1 >= words.length ? '查看結果' : '下一題'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 列表模式
  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>英語學習</h2>
            <p>旅行主題英語單字學習與測驗</p>
          </div>
          {isLeader && (
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
              ➕ 建立單字集
            </button>
          )}
        </div>
      </div>

      {sets.length === 0 ? (
        <div className="empty-state">
          <div className="icon">📚</div>
          <p>目前沒有單字集</p>
        </div>
      ) : (
        <div className="grid grid-3">
          {sets.map(set => (
            <div key={set.id} className="vocab-card" onClick={() => openSet(set.id)}>
              <div style={{ fontSize: 14, marginBottom: 4 }}>
                {set.category && <span className="badge badge-info" style={{ marginRight: 6 }}>{set.category}</span>}
                {set.group_name && <span className="badge badge-primary">{set.group_name}</span>}
              </div>
              <h3 style={{ fontSize: 18, margin: '8px 0' }}>{set.title}</h3>
              {set.description && <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>{set.description}</p>}
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                📝 {set.word_count} 個單字 · 👤 {set.created_by_name}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 建立單字集 Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <h3>建立新單字集</h3>
            <form onSubmit={handleCreateSet}>
              <div className="form-group">
                <label>名稱</label>
                <input className="form-control" value={newTitle} onChange={e => setNewTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>描述</label>
                <input className="form-control" value={newDesc} onChange={e => setNewDesc(e.target.value)} />
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-secondary)' }}>單字列表</label>
                {newWords.map((w, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8, padding: 12, background: '#F8FAFC', borderRadius: 8 }}>
                    <input className="form-control" placeholder="英文單字" value={w.word} onChange={e => updateWordField(i, 'word', e.target.value)} />
                    <input className="form-control" placeholder="中文翻譯" value={w.translation} onChange={e => updateWordField(i, 'translation', e.target.value)} />
                    <input className="form-control" placeholder="發音（選填）" value={w.pronunciation} onChange={e => updateWordField(i, 'pronunciation', e.target.value)} />
                    <input className="form-control" placeholder="例句（選填）" value={w.exampleSentence} onChange={e => updateWordField(i, 'exampleSentence', e.target.value)} />
                  </div>
                ))}
                <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={addWordField}>
                  + 新增單字
                </button>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>取消</button>
                <button type="submit" className="btn btn-primary">建立</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
