import pool from '../config/database';

const migration = `
-- ========================================
-- JourneyHub Database Schema
-- 旅學互動平台 資料庫結構
-- ========================================

-- 旅行團組
CREATE TABLE IF NOT EXISTS groups (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  image_url VARCHAR(500),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 加入碼
CREATE TABLE IF NOT EXISTS join_codes (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) UNIQUE NOT NULL,
  group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  max_uses INTEGER DEFAULT 50,
  current_uses INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  requires_approval BOOLEAN DEFAULT false,
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 使用者
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  avatar_url VARCHAR(500),
  role VARCHAR(20) DEFAULT 'student' CHECK (role IN ('student', 'leader', 'admin')),
  group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL,
  is_approved BOOLEAN DEFAULT true,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 社群貼文
CREATE TABLE IF NOT EXISTS posts (
  id SERIAL PRIMARY KEY,
  author_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  image_url VARCHAR(500),
  visibility VARCHAR(20) DEFAULT 'group' CHECK (visibility IN ('public', 'group', 'segment')),
  visible_groups INTEGER[] DEFAULT '{}',
  is_pinned BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 留言
CREATE TABLE IF NOT EXISTS comments (
  id SERIAL PRIMARY KEY,
  post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  author_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 遊戲房間
CREATE TABLE IF NOT EXISTS game_rooms (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  host_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  game_type VARCHAR(30) DEFAULT 'multiple_choice' CHECK (game_type IN ('multiple_choice', 'quick_response', 'vocabulary')),
  status VARCHAR(20) DEFAULT 'waiting' CHECK (status IN ('waiting', 'active', 'finished')),
  room_code VARCHAR(10) UNIQUE,
  created_at TIMESTAMP DEFAULT NOW(),
  ended_at TIMESTAMP
);

-- 遊戲題目
CREATE TABLE IF NOT EXISTS game_questions (
  id SERIAL PRIMARY KEY,
  room_id INTEGER REFERENCES game_rooms(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  question_type VARCHAR(30) DEFAULT 'multiple_choice',
  options JSONB DEFAULT '[]',
  correct_answer VARCHAR(500) NOT NULL,
  points INTEGER DEFAULT 10,
  time_limit INTEGER DEFAULT 30,
  sort_order INTEGER DEFAULT 0
);

-- 遊戲作答紀錄
CREATE TABLE IF NOT EXISTS game_answers (
  id SERIAL PRIMARY KEY,
  room_id INTEGER REFERENCES game_rooms(id) ON DELETE CASCADE,
  question_id INTEGER REFERENCES game_questions(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  answer VARCHAR(500),
  is_correct BOOLEAN DEFAULT false,
  points_earned INTEGER DEFAULT 0,
  response_time_ms INTEGER,
  answered_at TIMESTAMP DEFAULT NOW()
);

-- 單字集
CREATE TABLE IF NOT EXISTS vocabulary_sets (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  visibility VARCHAR(20) DEFAULT 'group' CHECK (visibility IN ('public', 'group', 'segment')),
  visible_groups INTEGER[] DEFAULT '{}',
  category VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 單字
CREATE TABLE IF NOT EXISTS vocabulary_words (
  id SERIAL PRIMARY KEY,
  set_id INTEGER REFERENCES vocabulary_sets(id) ON DELETE CASCADE,
  word VARCHAR(200) NOT NULL,
  translation VARCHAR(200) NOT NULL,
  pronunciation VARCHAR(200),
  example_sentence TEXT,
  image_url VARCHAR(500),
  sort_order INTEGER DEFAULT 0
);

-- 測驗紀錄
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  set_id INTEGER REFERENCES vocabulary_sets(id) ON DELETE CASCADE,
  score INTEGER DEFAULT 0,
  total_questions INTEGER DEFAULT 0,
  completed_at TIMESTAMP DEFAULT NOW()
);

-- 活動 / 任務
CREATE TABLE IF NOT EXISTS activities (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  activity_type VARCHAR(30) DEFAULT 'mission' CHECK (activity_type IN ('mission', 'checkin', 'reminder', 'assignment')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  visibility VARCHAR(20) DEFAULT 'group' CHECK (visibility IN ('public', 'group', 'segment')),
  visible_groups INTEGER[] DEFAULT '{}',
  due_date TIMESTAMP,
  location VARCHAR(300),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 任務提交
CREATE TABLE IF NOT EXISTS submissions (
  id SERIAL PRIMARY KEY,
  activity_id INTEGER REFERENCES activities(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  content TEXT,
  image_url VARCHAR(500),
  status VARCHAR(20) DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed', 'approved', 'rejected')),
  feedback TEXT,
  submitted_at TIMESTAMP DEFAULT NOW(),
  reviewed_at TIMESTAMP
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_users_group ON users(group_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id);
CREATE INDEX IF NOT EXISTS idx_posts_visibility ON posts(visibility);
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id);
CREATE INDEX IF NOT EXISTS idx_join_codes_code ON join_codes(code);
CREATE INDEX IF NOT EXISTS idx_game_rooms_group ON game_rooms(group_id);
CREATE INDEX IF NOT EXISTS idx_game_rooms_code ON game_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_vocabulary_sets_group ON vocabulary_sets(group_id);
CREATE INDEX IF NOT EXISTS idx_activities_group ON activities(group_id);
CREATE INDEX IF NOT EXISTS idx_submissions_activity ON submissions(activity_id);
CREATE INDEX IF NOT EXISTS idx_submissions_user ON submissions(user_id);
`;

async function runMigrations() {
  try {
    console.log('Running migrations...');
    await pool.query(migration);
    console.log('Migrations completed successfully!');
  } catch (err) {
    console.error('Migration failed:', err);
  } finally {
    await pool.end();
  }
}

runMigrations();
