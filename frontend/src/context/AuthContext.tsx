import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '@/lib/api';
import { disconnectSocket } from '@/lib/realtime';
import { lepasPerangkatSaatLogout } from '@/lib/push';

export type UserRole = 'admin' | 'customer' | 'inspector';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  phone: string;
  token?: string;
}

// Langkah kedua login (verifikasi dua langkah lewat kode email).
export interface LangkahOtp {
  butuh_otp: true;
  challenge: string;
  email: string;         // email yang disamarkan, mis. "iv***@gmail.com"
  berlaku_menit: number;
  message?: string;
}

// Perangkat yang dipilih "ingat 30 hari" menyimpan token per email di browser ini.
const KUNCI_PERANGKAT = 'av_perangkat_tepercaya';
const bacaPerangkat = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(KUNCI_PERANGKAT) || '{}') || {}; } catch { return {}; }
};
const simpanPerangkat = (email: string, token: string) => {
  try {
    localStorage.setItem(KUNCI_PERANGKAT, JSON.stringify({ ...bacaPerangkat(), [email.trim().toLowerCase()]: token }));
  } catch { /* penyimpanan browser tidak tersedia: perangkat tidak diingat */ }
};

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<true | LangkahOtp>;
  verifikasiOtp: (challenge: string, kode: string, ingatPerangkat: boolean) => Promise<boolean>;
  kirimUlangOtp: (challenge: string) => Promise<string>;
  loginWithGoogle: (credential: string) => Promise<boolean>;
  register: (data: any) => Promise<any>;
  logout: () => void;
  updateUser: (userData: User) => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const savedUser = localStorage.getItem('car_inspector_user');
      if (savedUser) {
        const userData = JSON.parse(savedUser);
        try {
          // Verify token by getting profile
          const response = await api.get('/auth/profile');
          setUser({ ...response.data, token: userData.token });
        } catch (error) {
          localStorage.removeItem('car_inspector_user');
          setUser(null);
        }
      }
      setIsLoading(false);
    };
    checkAuth();
  }, []);

  const simpanLogin = (userData: any) => {
    const { device_token, ...data } = userData || {};
    if (device_token) simpanPerangkat(data.email, device_token);
    setUser(data);
    localStorage.setItem('car_inspector_user', JSON.stringify(data));
  };

  const login = async (email: string, password: string): Promise<true | LangkahOtp> => {
    try {
      const device_token = bacaPerangkat()[email.trim().toLowerCase()];
      const response = await api.post('/auth/login', { email, password, device_token });
      simpanLogin(response.data);
      return true;
    } catch (error: any) {
      // 428 = password benar, tetapi perangkat ini perlu kode verifikasi dari email
      if (error.response?.status === 428 && error.response?.data?.butuh_otp) return error.response.data as LangkahOtp;
      console.error('Login error:', error);
      // Lempar objek data lengkap bila ada (mis. needVerification), fallback ke pesan
      throw error.response?.data || { message: 'Login failed' };
    }
  };

  const verifikasiOtp = async (challenge: string, kode: string, ingatPerangkat: boolean) => {
    try {
      const response = await api.post('/auth/login/verifikasi', { challenge, kode, ingat_perangkat: ingatPerangkat });
      simpanLogin(response.data);
      return true;
    } catch (error: any) {
      throw error.response?.data || { message: 'Verifikasi gagal' };
    }
  };

  const kirimUlangOtp = async (challenge: string) => {
    try {
      const response = await api.post('/auth/login/kirim-ulang', { challenge });
      return response.data?.message || 'Kode baru telah dikirim.';
    } catch (error: any) {
      throw error.response?.data || { message: 'Gagal mengirim ulang kode' };
    }
  };

  const loginWithGoogle = async (credential: string) => {
    try {
      const response = await api.post('/auth/google', { credential });
      const userData = response.data;
      setUser(userData);
      localStorage.setItem('car_inspector_user', JSON.stringify(userData));
      return true;
    } catch (error: any) {
      console.error('Google login error:', error);
      throw error.response?.data?.message || 'Login Google gagal';
    }
  };

  const register = async (data: any) => {
    try {
      const response = await api.post('/auth/register', data);
      // Akun baru perlu verifikasi email -> JANGAN auto-login.
      // Kembalikan data respons agar halaman bisa menampilkan pesan.
      return response.data;
    } catch (error: any) {
      console.error('Registration error:', error);
      throw error.response?.data?.message || 'Registration failed';
    }
  };

  const logout = () => {
    lepasPerangkatSaatLogout(user?.token); // notifikasi push akun ini berhenti di perangkat ini
    setUser(null);
    localStorage.removeItem('car_inspector_user');
    disconnectSocket(); // tutup koneksi chat waktu nyata milik akun ini
  };

  const updateUser = (userData: User) => {
    setUser(userData);
    localStorage.setItem('car_inspector_user', JSON.stringify(userData));
  };

  return (
    <AuthContext.Provider value={{ user, login, verifikasiOtp, kirimUlangOtp, loginWithGoogle, register, logout, updateUser, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
