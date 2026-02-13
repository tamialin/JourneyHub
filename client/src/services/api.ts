const API_BASE = process.env.REACT_APP_API_URL || '/api';

async function request(endpoint: string, options: RequestInit = {}) {
  const token = localStorage.getItem('token');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || '發生錯誤');
  }

  return data;
}

// Auth
export const authAPI = {
  login: (email: string, password: string) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (email: string, password: string, name: string, joinCode: string) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name, joinCode }) }),
  getMe: () => request('/auth/me'),
};

// Groups
export const groupsAPI = {
  getAll: () => request('/groups'),
  getMyGroup: () => request('/groups/my-group'),
  create: (data: { name: string; description?: string }) =>
    request('/groups', { method: 'POST', body: JSON.stringify(data) }),
  getCodes: (groupId: number) => request(`/groups/${groupId}/codes`),
  createCode: (groupId: number, data: any) =>
    request(`/groups/${groupId}/codes`, { method: 'POST', body: JSON.stringify(data) }),
  toggleCode: (codeId: number) =>
    request(`/groups/codes/${codeId}/toggle`, { method: 'PATCH' }),
  getPendingUsers: () => request('/groups/pending-users'),
  approveUser: (userId: number, approved: boolean) =>
    request(`/groups/approve-user/${userId}`, { method: 'PATCH', body: JSON.stringify({ approved }) }),
};

// Posts
export const postsAPI = {
  getAll: (page?: number) => request(`/posts?page=${page || 1}`),
  getOne: (id: number) => request(`/posts/${id}`),
  create: (data: { title: string; content: string; visibility?: string; visibleGroups?: number[] }) =>
    request('/posts', { method: 'POST', body: JSON.stringify(data) }),
  addComment: (postId: number, content: string) =>
    request(`/posts/${postId}/comments`, { method: 'POST', body: JSON.stringify({ content }) }),
  update: (id: number, data: { title?: string; content?: string }) =>
    request(`/posts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  updateComment: (commentId: number, content: string) =>
    request(`/posts/comments/${commentId}`, { method: 'PATCH', body: JSON.stringify({ content }) }),
  delete: (id: number) => request(`/posts/${id}`, { method: 'DELETE' }),
  togglePin: (id: number) => request(`/posts/${id}/pin`, { method: 'PATCH' }),
};

// Vocabulary
export const vocabAPI = {
  getSets: () => request('/vocabulary/sets'),
  getSet: (id: number) => request(`/vocabulary/sets/${id}`),
  createSet: (data: any) =>
    request('/vocabulary/sets', { method: 'POST', body: JSON.stringify(data) }),
  addWord: (setId: number, data: any) =>
    request(`/vocabulary/sets/${setId}/words`, { method: 'POST', body: JSON.stringify(data) }),
  submitQuiz: (setId: number, score: number, totalQuestions: number) =>
    request(`/vocabulary/sets/${setId}/quiz`, { method: 'POST', body: JSON.stringify({ score, totalQuestions }) }),
  getLeaderboard: (setId: number) => request(`/vocabulary/sets/${setId}/leaderboard`),
};

// Activities
export const activitiesAPI = {
  getAll: () => request('/activities'),
  getOne: (id: number) => request(`/activities/${id}`),
  create: (data: any) =>
    request('/activities', { method: 'POST', body: JSON.stringify(data) }),
  submit: (activityId: number, content: string) =>
    request(`/activities/${activityId}/submit`, { method: 'POST', body: JSON.stringify({ content }) }),
  reviewSubmission: (subId: number, status: string, feedback?: string) =>
    request(`/activities/submissions/${subId}/review`, { method: 'PATCH', body: JSON.stringify({ status, feedback }) }),
  toggle: (id: number, isActive: boolean) =>
    request(`/activities/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
};

// Games
export const gamesAPI = {
  getRooms: () => request('/games/rooms'),
  getRoom: (id: number) => request(`/games/rooms/${id}`),
  createRoom: (data: any) =>
    request('/games/rooms', { method: 'POST', body: JSON.stringify(data) }),
  joinByCode: (code: string) => request(`/games/rooms/join/${code}`),
  submitAnswer: (roomId: number, data: any) =>
    request(`/games/rooms/${roomId}/answer`, { method: 'POST', body: JSON.stringify(data) }),
  updateStatus: (roomId: number, status: string) =>
    request(`/games/rooms/${roomId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};

// Notifications
export const notificationsAPI = {
  getAll: () => request('/notifications'),
  getUnreadCount: () => request('/notifications/unread-count'),
  markRead: (id: number) =>
    request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () =>
    request('/notifications/read-all', { method: 'PATCH' }),
};
