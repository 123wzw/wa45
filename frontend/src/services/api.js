import axios from 'axios';

const API_BASE = '/api';

export const api = {
  getAllTasks: () => axios.get(`${API_BASE}/tasks`),
  getTask: (id) => axios.get(`${API_BASE}/tasks/${id}`),
  createTask: (data) => axios.post(`${API_BASE}/tasks`, data),
  updateTask: (id, data) => axios.put(`${API_BASE}/tasks/${id}`, data),
  deleteTask: (id) => axios.delete(`${API_BASE}/tasks/${id}`),
  triggerTask: (id) => axios.post(`${API_BASE}/tasks/${id}/trigger`),
  cancelTask: (id) => axios.post(`${API_BASE}/tasks/${id}/cancel`),
  resetBlocked: (id) => axios.post(`${API_BASE}/tasks/${id}/reset-blocked`),
  getGraph: () => axios.get(`${API_BASE}/graph`),
  triggerAll: () => axios.post(`${API_BASE}/trigger-all`),
};
