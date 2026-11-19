import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '@/lib/api';
import { disconnectSocket } from '@/lib/realtime';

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

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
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

  const login = async (email: string, password: string) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const userData = response.data;
      setUser(userData);
      localStorage.setItem('car_inspector_user', JSON.stringify(userData));
      return true;
    } catch (error: any) {
      console.error('Login error:', error);
      // Lempar objek data lengkap bila ada (mis. needVerification), fallback ke pesan
      throw error.response?.data || { message: 'Login failed' };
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
    setUser(null);
    localStorage.removeItem('car_inspector_user');
    disconnectSocket(); // tutup koneksi chat waktu nyata milik akun ini
  };

  const updateUser = (userData: User) => {
    setUser(userData);
    localStorage.setItem('car_inspector_user', JSON.stringify(userData));
  };

  return (
    <AuthContext.Provider value={{ user, login, loginWithGoogle, register, logout, updateUser, isLoading }}>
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
