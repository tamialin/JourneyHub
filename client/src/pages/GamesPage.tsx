import React, { useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '../contexts/AuthContext';
import { gamesAPI } from '../services/api';
import { GameRoom, LeaderboardEntry } from '../types';

export default function GamesPage() {
  const { user, token, isLeader } = useAuth();
  const [rooms, setRooms] = useState<GameRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [gameState, setGameState] = useState<'lobby' | 'list' | 'playing' | 'finished'>('list');
  const [currentRoom, setCurrentRoom] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [question, setQuestion] = useState<any>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [answerResult, setAnswerResult] = useState<any>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isHost, setIsHost] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);

  // Create form
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState('multiple_choice');
  const [newQuestions, setNewQuestions] = useState([
    { questionText: '', options: ['', '', '', ''], correctAnswer: '', timeLimit: 30, points: 10 }
  ]);

  useEffect(() => {
    loadRooms();
    return () => {
      socketRef.current?.disconnect();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const loadRooms = async () => {
    try {
      const data = await gamesAPI.getRooms();
      setRooms(data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const connectSocket = useCallback(() => {
    if (socketRef.current?.connected) return socketRef.current;

    const socket = io(window.location.origin, {
      auth: { token },
    });

    socket.on('room_joined', (data) => {
      setCurrentRoom(data);
      setPlayers(data.players);
      setIsHost(data.isHost);
      setGameState('lobby');
    });

    socket.on('player_joined', (data) => {
      setPlayers(data.players);
    });

    socket.on('player_left', (data) => {
      setPlayers(prev => prev.filter(p => p.userId !== data.player.userId));
    });

    socket.on('game_started', () => {
      setGameState('playing');
    });

    socket.on('new_question', (data) => {
      setQuestion(data);
      setSelectedAnswer(null);
      setAnswerResult(null);
      setTimeLeft(data.timeLimit);
      startTimeRef.current = Date.now();

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    });

    socket.on('answer_result', (data) => {
      setAnswerResult(data);
      if (timerRef.current) clearInterval(timerRef.current);
    });

    socket.on('leaderboard_update', (data) => {
      setLeaderboard(data);
    });

    socket.on('game_finished', (data) => {
      setGameState('finished');
      setLeaderboard(data.leaderboard);
      if (timerRef.current) clearInterval(timerRef.current);
    });

    socket.on('error', (data) => {
      alert(data.message);
    });

    socketRef.current = socket;
    return socket;
  }, [token]);

  const handleJoinRoom = (roomCode: string) => {
    const socket = connectSocket();
    socket.emit('join_room', { roomCode: roomCode.toUpperCase() });
  };

  const handleStartGame = () => {
    if (!currentRoom) return;
    socketRef.current?.emit('start_game', { roomCode: currentRoom.roomCode });
  };

  const handleAnswer = (answer: string) => {
    if (selectedAnswer || !question) return;
    setSelectedAnswer(answer);
    const responseTimeMs = Date.now() - startTimeRef.current;
    socketRef.current?.emit('submit_answer', {
      roomCode: currentRoom.roomCode,
      questionId: question.questionId,
      answer,
      responseTimeMs,
    });
  };

  const handleNextQuestion = () => {
    socketRef.current?.emit('next_question', { roomCode: currentRoom.roomCode });
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const validQuestions = newQuestions.filter(q => q.questionText && q.correctAnswer);
      await gamesAPI.createRoom({
        title: newTitle,
        gameType: newType,
        questions: validQuestions.map(q => ({
          questionText: q.questionText,
          questionType: newType,
          options: q.options.filter(o => o),
          correctAnswer: q.correctAnswer,
          timeLimit: q.timeLimit,
          points: q.points,
        })),
      });
      setShowCreate(false);
      setNewTitle('');
      setNewQuestions([{ questionText: '', options: ['', '', '', ''], correctAnswer: '', timeLimit: 30, points: 10 }]);
      loadRooms();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const addQuestion = () => {
    setNewQuestions([...newQuestions, { questionText: '', options: ['', '', '', ''], correctAnswer: '', timeLimit: 30, points: 10 }]);
  };

  const updateQuestion = (idx: number, field: string, value: any) => {
    const updated = [...newQuestions];
    (updated[idx] as any)[field] = value;
    setNewQuestions(updated);
  };

  const updateOption = (qIdx: number, oIdx: number, value: string) => {
    const updated = [...newQuestions];
    updated[qIdx].options[oIdx] = value;
    setNewQuestions(updated);
  };

  const exitGame = () => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setGameState('list');
    setCurrentRoom(null);
    setPlayers([]);
    setQuestion(null);
    setLeaderboard([]);
    loadRooms();
  };

  if (loading) return <div className="loading"><div className="spinner" /> 載入中...</div>;

  // 遊戲結束畫面
  if (gameState === 'finished') {
    return (
      <div className="game-container">
        <div className="card" style={{ textAlign: 'center', padding: 32 }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🏆</div>
          <h2>遊戲結束！</h2>
          <div style={{ marginTop: 24 }}>
            <h3 style={{ marginBottom: 12 }}>排行榜</h3>
            <ul className="leaderboard">
              {leaderboard.map((p, i) => (
                <li key={i}>
                  <span className="rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
                  <span className="player-name">{p.name}</span>
                  <span className="player-score">{p.score} 分</span>
                </li>
              ))}
            </ul>
          </div>
          <button className="btn btn-primary" style={{ marginTop: 24 }} onClick={exitGame}>返回列表</button>
        </div>
      </div>
    );
  }

  // 遊戲中畫面
  if (gameState === 'playing' && question) {
    const timerPercent = question.timeLimit > 0 ? (timeLeft / question.timeLimit) * 100 : 0;

    return (
      <div className="game-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontSize: 13, color: 'var(--text-secondary)' }}>
          <span>第 {question.questionNumber} 題 / 共 {question.totalQuestions} 題</span>
          <span>⏱️ {timeLeft}秒</span>
        </div>

        <div className="timer-bar">
          <div
            className={`fill ${timerPercent < 30 ? 'danger' : timerPercent < 60 ? 'warning' : ''}`}
            style={{ width: `${timerPercent}%` }}
          />
        </div>

        <div className="question-box">
          <div className="question-text">{question.questionText}</div>

          {answerResult ? (
            <div>
              <div style={{
                padding: 16, borderRadius: 8, marginBottom: 16,
                background: answerResult.isCorrect ? '#D1FAE5' : '#FEE2E2',
                color: answerResult.isCorrect ? '#059669' : '#DC2626',
                fontSize: 16, fontWeight: 600
              }}>
                {answerResult.isCorrect
                  ? `✅ 正確！+${answerResult.pointsEarned} 分`
                  : `❌ 錯誤！正確答案：${answerResult.correctAnswer}`}
              </div>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                目前得分：{answerResult.totalScore} 分
              </div>
              {isHost && (
                <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={handleNextQuestion}>
                  {question.questionNumber >= question.totalQuestions ? '結束遊戲' : '下一題 →'}
                </button>
              )}
            </div>
          ) : (
            <div className="options-grid">
              {question.options.map((opt: string, i: number) => (
                <button
                  key={i}
                  className={`option-btn ${selectedAnswer === opt ? 'selected' : ''}`}
                  onClick={() => handleAnswer(opt)}
                  disabled={!!selectedAnswer || timeLeft === 0}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}
        </div>

        {leaderboard.length > 0 && (
          <div className="card" style={{ marginTop: 16 }}>
            <h4 style={{ marginBottom: 8 }}>即時排行</h4>
            <ul className="leaderboard">
              {leaderboard.slice(0, 5).map((p, i) => (
                <li key={i}>
                  <span className="rank">{p.rank}</span>
                  <span className="player-name">{p.name}</span>
                  <span className="player-score">{p.score} 分</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  // 等候大廳
  if (gameState === 'lobby' && currentRoom) {
    return (
      <div className="game-container">
        <div className="card" style={{ textAlign: 'center', padding: 32 }}>
          <h2>{currentRoom.title}</h2>
          <div style={{ fontSize: 32, fontFamily: 'monospace', fontWeight: 700, margin: '16px 0', color: 'var(--primary)', letterSpacing: 4 }}>
            {currentRoom.roomCode}
          </div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 24 }}>
            分享房間代碼給同學加入
          </div>

          <h4 style={{ marginBottom: 12 }}>已加入的玩家 ({players.length})</h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginBottom: 24 }}>
            {players.map((p, i) => (
              <span key={i} className="badge badge-primary" style={{ padding: '6px 14px', fontSize: 14 }}>
                {p.name}
              </span>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            {isHost && (
              <button className="btn btn-success" onClick={handleStartGame} disabled={players.length < 1}>
                🚀 開始遊戲
              </button>
            )}
            <button className="btn btn-secondary" onClick={exitGame}>離開房間</button>
          </div>

          {!isHost && (
            <div style={{ marginTop: 16, fontSize: 14, color: 'var(--text-secondary)' }}>
              等待主持人開始遊戲...
            </div>
          )}
        </div>
      </div>
    );
  }

  // 房間列表
  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>互動遊戲</h2>
            <p>加入即時互動遊戲，和同學一起競賽！</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {isLeader && (
              <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
                ➕ 建立遊戲
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 加入房間 */}
      <div className="card" style={{ marginBottom: 24 }}>
        <h3 style={{ marginBottom: 12 }}>快速加入</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="form-control"
            value={joinCode}
            onChange={e => setJoinCode(e.target.value.toUpperCase())}
            placeholder="輸入房間代碼"
            style={{ maxWidth: 200, fontFamily: 'monospace', letterSpacing: 2 }}
          />
          <button className="btn btn-primary" onClick={() => handleJoinRoom(joinCode)} disabled={!joinCode}>
            加入遊戲
          </button>
        </div>
      </div>

      {/* 房間列表 */}
      {rooms.length === 0 ? (
        <div className="empty-state">
          <div className="icon">🎮</div>
          <p>目前沒有遊戲房間</p>
        </div>
      ) : (
        <div className="grid grid-2">
          {rooms.map(room => (
            <div key={room.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <h3>{room.title}</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    主持人：{room.host_name} · {room.group_name}
                  </div>
                </div>
                <span className={`badge ${room.status === 'waiting' ? 'badge-warning' : room.status === 'active' ? 'badge-success' : 'badge-info'}`}>
                  {room.status === 'waiting' ? '等待中' : room.status === 'active' ? '進行中' : '已結束'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  🎯 {room.game_type === 'multiple_choice' ? '選擇題' : room.game_type === 'vocabulary' ? '單字比賽' : '快問快答'}
                </span>
                {room.status !== 'finished' && (
                  <button className="btn btn-sm btn-primary" onClick={() => handleJoinRoom(room.room_code)}>
                    加入
                  </button>
                )}
                {room.status === 'finished' && (
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    代碼：{room.room_code}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 建立遊戲 Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <h3>建立新遊戲</h3>
            <form onSubmit={handleCreateRoom}>
              <div className="form-group">
                <label>遊戲名稱</label>
                <input className="form-control" value={newTitle} onChange={e => setNewTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>遊戲類型</label>
                <select className="form-control" value={newType} onChange={e => setNewType(e.target.value)}>
                  <option value="multiple_choice">選擇題</option>
                  <option value="quick_response">快問快答</option>
                  <option value="vocabulary">單字比賽</option>
                </select>
              </div>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-secondary)' }}>題目列表</label>
                {newQuestions.map((q, qi) => (
                  <div key={qi} style={{ padding: 12, background: '#F8FAFC', borderRadius: 8, marginTop: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-secondary)' }}>
                      題目 {qi + 1}
                    </div>
                    <input
                      className="form-control"
                      placeholder="題目內容"
                      value={q.questionText}
                      onChange={e => updateQuestion(qi, 'questionText', e.target.value)}
                      style={{ marginBottom: 8 }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                      {q.options.map((opt, oi) => (
                        <input
                          key={oi}
                          className="form-control"
                          placeholder={`選項 ${oi + 1}`}
                          value={opt}
                          onChange={e => updateOption(qi, oi, e.target.value)}
                        />
                      ))}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 6 }}>
                      <input
                        className="form-control"
                        placeholder="正確答案"
                        value={q.correctAnswer}
                        onChange={e => updateQuestion(qi, 'correctAnswer', e.target.value)}
                      />
                      <input
                        className="form-control"
                        type="number"
                        placeholder="時限(秒)"
                        value={q.timeLimit}
                        onChange={e => updateQuestion(qi, 'timeLimit', parseInt(e.target.value) || 30)}
                      />
                      <input
                        className="form-control"
                        type="number"
                        placeholder="分數"
                        value={q.points}
                        onChange={e => updateQuestion(qi, 'points', parseInt(e.target.value) || 10)}
                      />
                    </div>
                  </div>
                ))}
                <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={addQuestion}>
                  + 新增題目
                </button>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>取消</button>
                <button type="submit" className="btn btn-primary">建立遊戲</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
