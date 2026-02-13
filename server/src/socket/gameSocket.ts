import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { query } from '../config/database';
import { AuthUser } from '../middleware/auth';

interface GamePlayer {
  userId: number;
  name: string;
  score: number;
  correctCount: number;
}

interface GameRoom {
  roomId: number;
  roomCode: string;
  hostId: number;
  players: Map<string, GamePlayer>;
  currentQuestion: number;
  status: 'waiting' | 'active' | 'finished';
}

const activeRooms = new Map<string, GameRoom>();

export function setupGameSocket(io: Server) {
  // 驗證 Socket 連線
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('請先登入'));
    }
    try {
      const user = jwt.verify(token, process.env.JWT_SECRET || 'secret') as AuthUser;
      (socket as any).user = user;
      next();
    } catch {
      next(new Error('登入已過期'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user as AuthUser;
    console.log(`User connected: ${user.name} (${user.id})`);

    // 加入遊戲房間
    socket.on('join_room', async (data: { roomCode: string }) => {
      try {
        const { roomCode } = data;
        const roomKey = roomCode.toUpperCase();

        // 從資料庫取得房間資訊
        const roomResult = await query(
          'SELECT * FROM game_rooms WHERE room_code = $1',
          [roomKey]
        );

        if (roomResult.rows.length === 0) {
          socket.emit('error', { message: '找不到此遊戲房間' });
          return;
        }

        const dbRoom = roomResult.rows[0];

        if (dbRoom.status === 'finished') {
          socket.emit('error', { message: '此遊戲已結束' });
          return;
        }

        // 初始化記憶體中的房間
        if (!activeRooms.has(roomKey)) {
          activeRooms.set(roomKey, {
            roomId: dbRoom.id,
            roomCode: roomKey,
            hostId: dbRoom.host_id,
            players: new Map(),
            currentQuestion: 0,
            status: dbRoom.status,
          });
        }

        const room = activeRooms.get(roomKey)!;

        // 加入玩家
        const player: GamePlayer = {
          userId: user.id,
          name: user.name,
          score: 0,
          correctCount: 0,
        };

        room.players.set(socket.id, player);
        socket.join(roomKey);

        // 通知所有人
        const playerList = Array.from(room.players.values());
        io.to(roomKey).emit('player_joined', {
          player: { name: user.name, userId: user.id },
          players: playerList,
          playerCount: playerList.length,
        });

        socket.emit('room_joined', {
          roomId: dbRoom.id,
          roomCode: roomKey,
          title: dbRoom.title,
          status: room.status,
          players: playerList,
          isHost: user.id === room.hostId,
        });

        console.log(`${user.name} joined room ${roomKey}`);
      } catch (err) {
        console.error('Join room error:', err);
        socket.emit('error', { message: '加入房間失敗' });
      }
    });

    // 主持人開始遊戲
    socket.on('start_game', async (data: { roomCode: string }) => {
      try {
        const { roomCode } = data;
        const room = activeRooms.get(roomCode);

        if (!room) {
          socket.emit('error', { message: '房間不存在' });
          return;
        }

        if (user.id !== room.hostId && user.role !== 'admin') {
          socket.emit('error', { message: '只有主持人可以開始遊戲' });
          return;
        }

        // 取得題目
        const questions = await query(
          'SELECT * FROM game_questions WHERE room_id = $1 ORDER BY sort_order',
          [room.roomId]
        );

        if (questions.rows.length === 0) {
          socket.emit('error', { message: '此房間沒有題目' });
          return;
        }

        room.status = 'active';
        room.currentQuestion = 0;

        // 更新資料庫
        await query('UPDATE game_rooms SET status = $1 WHERE id = $2', ['active', room.roomId]);

        io.to(roomCode).emit('game_started', {
          totalQuestions: questions.rows.length,
        });

        // 發送第一題
        sendQuestion(io, roomCode, room, questions.rows);
      } catch (err) {
        console.error('Start game error:', err);
        socket.emit('error', { message: '開始遊戲失敗' });
      }
    });

    // 玩家提交答案
    socket.on('submit_answer', async (data: { roomCode: string; questionId: number; answer: string; responseTimeMs: number }) => {
      try {
        const { roomCode, questionId, answer, responseTimeMs } = data;
        const room = activeRooms.get(roomCode);

        if (!room || room.status !== 'active') return;

        const player = room.players.get(socket.id);
        if (!player) return;

        // 驗證答案
        const qResult = await query(
          'SELECT * FROM game_questions WHERE id = $1 AND room_id = $2',
          [questionId, room.roomId]
        );

        if (qResult.rows.length === 0) return;

        const question = qResult.rows[0];
        const isCorrect = answer.toString().toLowerCase().trim() === question.correct_answer.toLowerCase().trim();

        let pointsEarned = 0;
        if (isCorrect) {
          const timeBonus = Math.max(0, question.time_limit * 1000 - responseTimeMs);
          pointsEarned = question.points + Math.floor(timeBonus / 100);
          player.score += pointsEarned;
          player.correctCount++;
        }

        // 儲存到資料庫
        await query(
          `INSERT INTO game_answers (room_id, question_id, user_id, answer, is_correct, points_earned, response_time_ms)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [room.roomId, questionId, user.id, answer, isCorrect, pointsEarned, responseTimeMs]
        );

        // 回傳結果給玩家
        socket.emit('answer_result', {
          isCorrect,
          pointsEarned,
          correctAnswer: question.correct_answer,
          totalScore: player.score,
        });

        // 更新排行榜
        const leaderboard = Array.from(room.players.values())
          .sort((a, b) => b.score - a.score)
          .map((p, i) => ({ rank: i + 1, name: p.name, score: p.score, correctCount: p.correctCount }));

        io.to(roomCode).emit('leaderboard_update', leaderboard);
      } catch (err) {
        console.error('Submit answer error:', err);
      }
    });

    // 主持人進入下一題
    socket.on('next_question', async (data: { roomCode: string }) => {
      try {
        const { roomCode } = data;
        const room = activeRooms.get(roomCode);

        if (!room || user.id !== room.hostId) return;

        room.currentQuestion++;

        const questions = await query(
          'SELECT * FROM game_questions WHERE room_id = $1 ORDER BY sort_order',
          [room.roomId]
        );

        if (room.currentQuestion >= questions.rows.length) {
          // 遊戲結束
          room.status = 'finished';
          await query('UPDATE game_rooms SET status = $1, ended_at = NOW() WHERE id = $2', ['finished', room.roomId]);

          const finalLeaderboard = Array.from(room.players.values())
            .sort((a, b) => b.score - a.score)
            .map((p, i) => ({ rank: i + 1, name: p.name, score: p.score, correctCount: p.correctCount }));

          io.to(roomCode).emit('game_finished', { leaderboard: finalLeaderboard });
          activeRooms.delete(roomCode);
        } else {
          sendQuestion(io, roomCode, room, questions.rows);
        }
      } catch (err) {
        console.error('Next question error:', err);
      }
    });

    // 離線處理
    socket.on('disconnect', () => {
      // 從所有房間移除
      for (const [roomCode, room] of activeRooms) {
        if (room.players.has(socket.id)) {
          const player = room.players.get(socket.id)!;
          room.players.delete(socket.id);

          io.to(roomCode).emit('player_left', {
            player: { name: player.name, userId: player.userId },
            playerCount: room.players.size,
          });

          // 如果房間為空，清除
          if (room.players.size === 0 && room.status !== 'active') {
            activeRooms.delete(roomCode);
          }
        }
      }
      console.log(`User disconnected: ${user.name}`);
    });
  });
}

function sendQuestion(io: Server, roomCode: string, room: GameRoom, questions: any[]) {
  const q = questions[room.currentQuestion];
  io.to(roomCode).emit('new_question', {
    questionId: q.id,
    questionNumber: room.currentQuestion + 1,
    totalQuestions: questions.length,
    questionText: q.question_text,
    questionType: q.question_type,
    options: q.options,
    timeLimit: q.time_limit,
    points: q.points,
  });
}
