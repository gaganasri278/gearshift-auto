import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService.js';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('access_token') || null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Restore session on mount
  useEffect(() => {
    const restoreSession = async () => {
      const storedToken = localStorage.getItem('access_token');
      if (!storedToken) {
        setLoading(false);
        return;
      }

      try {
        const responseData = await authService.getProfile();
        if (responseData?.success && responseData?.data) {
          setUser(responseData.data);
          setToken(storedToken);
        } else {
          logout();
        }
      } catch (err) {
        // Only clear session if token is explicitly rejected (401 Unauthorized)
        // Avoid logging out users on cold-start delays or transient network interruptions
        if (err.status === 401) {
          logout();
        }
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email, password) => {
    setAuthError(null);
    try {
      const responseData = await authService.login(email, password);
      const { token: accessToken, user: userData } = responseData.data;
      
      localStorage.setItem('access_token', accessToken);
      setToken(accessToken);
      setUser(userData);
      return { success: true, user: userData };
    } catch (err) {
      const message = err.message || err.data?.error || 'Login failed. Please check credentials.';
      setAuthError(message);
      return { success: false, error: message };
    }
  };

  const register = async (formData) => {
    setAuthError(null);
    try {
      const responseData = await authService.register(formData);
      const { token: accessToken, user: userData } = responseData.data;

      localStorage.setItem('access_token', accessToken);
      setToken(accessToken);
      setUser(userData);
      return { success: true, user: userData };
    } catch (err) {
      const message = err.message || err.data?.error || 'Registration failed.';
      setAuthError(message);
      return { success: false, error: message, details: err.data?.details };
    }
  };

  const logout = async () => {
    try {
      if (token) {
        await authService.logout();
      }
    } catch {
      // Ignore network errors on logout to allow local cleanup
    } finally {
      localStorage.removeItem('access_token');
      setToken(null);
      setUser(null);
      setAuthError(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        authError,
        isAuthenticated: !!user,
        role: user?.role || null,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
