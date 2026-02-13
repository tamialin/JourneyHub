export interface User {
  id: number;
  email: string;
  name: string;
  avatar_url?: string;
  role: 'student' | 'leader' | 'admin';
  group_id: number | null;
  group_name?: string;
}

export interface Group {
  id: number;
  name: string;
  description?: string;
  image_url?: string;
  member_count: number;
  members?: GroupMember[];
  created_at: string;
}

export interface GroupMember {
  id: number;
  name: string;
  avatar_url?: string;
  role: string;
}

export interface JoinCode {
  id: number;
  code: string;
  group_id: number;
  max_uses: number;
  current_uses: number;
  is_active: boolean;
  requires_approval: boolean;
  expires_at?: string;
  created_at: string;
}

export interface Post {
  id: number;
  author_id: number;
  author_name: string;
  author_avatar?: string;
  author_role: string;
  title: string;
  content: string;
  image_url?: string;
  visibility: string;
  visible_groups: number[];
  is_pinned: boolean;
  comment_count: number;
  comments?: Comment[];
  created_at: string;
}

export interface Comment {
  id: number;
  post_id: number;
  author_id: number;
  author_name: string;
  author_avatar?: string;
  author_role: string;
  content: string;
  created_at: string;
}

export interface GameRoom {
  id: number;
  title: string;
  host_id: number;
  host_name: string;
  group_id: number;
  group_name?: string;
  game_type: string;
  status: 'waiting' | 'active' | 'finished';
  room_code: string;
  questions?: GameQuestion[];
  leaderboard?: LeaderboardEntry[];
  created_at: string;
}

export interface GameQuestion {
  id: number;
  room_id: number;
  question_text: string;
  question_type: string;
  options: string[];
  correct_answer: string;
  points: number;
  time_limit: number;
  sort_order: number;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  avatar_url?: string;
  score: number;
  correctCount: number;
  total_points?: number;
  correct_count?: number;
}

export interface VocabularySet {
  id: number;
  title: string;
  description?: string;
  group_id: number;
  group_name?: string;
  created_by: number;
  created_by_name?: string;
  category?: string;
  visibility: string;
  word_count: number;
  words?: VocabularyWord[];
  my_attempts?: QuizAttempt[];
  created_at: string;
}

export interface VocabularyWord {
  id: number;
  set_id: number;
  word: string;
  translation: string;
  pronunciation?: string;
  example_sentence?: string;
  image_url?: string;
  sort_order: number;
}

export interface QuizAttempt {
  id: number;
  user_id: number;
  set_id: number;
  score: number;
  total_questions: number;
  completed_at: string;
}

export interface Activity {
  id: number;
  title: string;
  description?: string;
  activity_type: 'mission' | 'checkin' | 'reminder' | 'assignment';
  created_by: number;
  created_by_name?: string;
  group_id: number;
  group_name?: string;
  visibility: string;
  due_date?: string;
  location?: string;
  is_active: boolean;
  submission_count: number;
  my_submission?: Submission;
  submissions?: Submission[];
  created_at: string;
}

export interface Submission {
  id: number;
  activity_id: number;
  user_id: number;
  user_name?: string;
  content: string;
  image_url?: string;
  status: 'submitted' | 'reviewed' | 'approved' | 'rejected';
  feedback?: string;
  submitted_at: string;
  reviewed_at?: string;
}

export interface Notification {
  id: number;
  user_id: number;
  type: string;
  title: string;
  message: string;
  link?: string;
  related_post_id?: number;
  related_user_id?: number;
  from_user_name?: string;
  is_read: boolean;
  created_at: string;
}
