import React, { createContext, useState, useContext, useEffect, ReactNode } from 'react';
import toast from 'react-hot-toast';
import axios from 'axios';
import { API_URL } from '../lib/api';

export interface User {
  id: string;
  name: string;
  email: string;
  isAdmin?: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  isAdmin: boolean;
  fetchUsers: () => Promise<User[]>;
  deleteUser: (id: string) => Promise<void>;
  updateUser: (id: string, data: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: async () => {},
  signup: async () => {},
  logout: () => {},
  isAdmin: false,
  fetchUsers: async () => [],
  deleteUser: async () => {},
  updateUser: async () => {},
});


// Create Axios instance with token
const getApi = () => {
  const token = localStorage.getItem('token');
  return axios.create({
    baseURL: API_URL,
    headers: { Authorization: `Bearer ${token}` },
  });
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (token && storedUser) {
      setUser(JSON.parse(storedUser));
    }

    setLoading(false);
  }, []);

  const signup = async (name: string, email: string, password: string) => {
    try {
      const response = await fetch(`${API_URL}/Signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullname: name,
          email,
          password,
          confirm_password: password,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Signup failed');
      }

      await response.json();
      toast.success('Account created successfully! Please log in.');
    } catch (error) {
      console.error('Signup error:', error);
      toast.error(error instanceof Error ? error.message : 'Signup failed');
      throw error;
    }
  };

  const login = async (email: string, password: string) => {
    try {
      const response = await fetch(`${API_URL}/Login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Login failed');
      }

      const data = await response.json();

      localStorage.setItem('token', data.access_token);

      const loggedInUser: User = {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        isAdmin: data.user.isAdmin,
      };

      localStorage.setItem('user', JSON.stringify(loggedInUser));
      setUser(loggedInUser);
      toast.success('Logged in successfully!');
    } catch (error) {
      console.error('Login error:', error);
      toast.error(error instanceof Error ? error.message : 'Login failed');
      throw error;
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    toast('Logged out');
  };

  // --- Admin API actions ---
  const fetchUsers = async (): Promise<User[]> => {
    try {
      const res = await getApi().get('/admin/users');
      return res.data;
    } catch (err) {
      console.error('Fetch users failed', err);
      toast.error('Failed to fetch users');
      return [];
    }
  };

  const deleteUser = async (id: string) => {
    try {
      await getApi().delete(`/admin/users/${id}`);
      toast.success('User deleted successfully');
    } catch (err) {
      console.error('Delete user failed', err);
      toast.error('Failed to delete user');
    }
  };

  const updateUser = async (id: string, data: Partial<User>) => {
    try {
      await getApi().put(`/admin/users/${id}`, data);
      toast.success('User updated successfully');
    } catch (err) {
      console.error('Update user failed', err);
      toast.error('Failed to update user');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        signup,
        logout,
        isAdmin: user?.isAdmin || false,
        fetchUsers,
        deleteUser,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
