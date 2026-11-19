import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Helper to get base URL for files (stripping /api).
// File /uploads kini diproteksi di backend, jadi token disisipkan sebagai
// query (?token=) karena tag <img>/<image> tidak bisa mengirim header.
export const getFileUrl = (path: string) => {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    const base = baseURL.replace('/api', '');
    let url = `${base}${path.startsWith('/') ? '' : '/'}${path}`;
    try {
        const userJson = localStorage.getItem('car_inspector_user');
        const token = userJson ? JSON.parse(userJson)?.token : null;
        if (token) url += `${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
    } catch { /* tanpa token: file publik (avatar) tetap bisa diakses */ }
    return url;
};

// Add a request interceptor to add the JWT token to headers
api.interceptors.request.use(
  (config) => {
    const userJson = localStorage.getItem('car_inspector_user');
    if (userJson) {
      const user = JSON.parse(userJson);
      if (user.token) {
        config.headers.Authorization = `Bearer ${user.token}`;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Add a response interceptor to handle errors globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    // Jangan paksa redirect bila 401 berasal dari proses autentikasi sendiri
    // (mis. login dengan password salah). Biarkan error diteruskan ke form
    // agar pesan peringatan bisa ditampilkan. Redirect hanya untuk sesi yang
    // sudah login lalu token-nya kedaluwarsa di endpoint terproteksi lain.
    const isAuthEndpoint = url.includes('/auth/');
    if (error.response?.status === 401 && !isAuthEndpoint) {
      localStorage.removeItem('car_inspector_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
