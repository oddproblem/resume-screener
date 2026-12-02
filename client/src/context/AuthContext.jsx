import { createContext, useContext, useState, useEffect } from 'react';
import api, { ensureSession } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [, setRoleState] = useState('recruiter');
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);

  useEffect(() => {
    ensureSession().then((r) => {
      setUser(r?.data?.user ?? null);
      setRoleState('recruiter');
    });
  }, []);

  // Email one-time-code sign-in: step 1 sends the code, step 2 verifies it and starts the session
  const requestOtp = async ({ email, name, company }) => {
    const { data } = await api.post('/auth/otp/request', { email, name, company });
    return data;
  };

  const verifyOtp = async (email, code) => {
    const { data } = await api.post('/auth/otp/verify', { email, code });
    setUser(data.user);
    setRoleState('recruiter');
    return data;
  };

  const updateProfile = async ({ name, company }) => {
    const { data } = await api.patch('/auth/profile', { name, company });
    setUser(data.user);
    return data.user;
  };

  const testLogin = async () => {
    const { data } = await api.get('/auth/test-login?role=recruiter');
    setUser(data.user);
    setRoleState('recruiter');
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (e) {
      console.warn(e);
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        role: 'recruiter',
        requestOtp,
        verifyOtp,
        updateProfile,
        testLogin,
        logout,
        loading: user === undefined,
        isRoleModalOpen,
        setIsRoleModalOpen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

