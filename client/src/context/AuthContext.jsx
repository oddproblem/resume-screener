import { createContext, useContext, useState, useEffect } from 'react';
import api, { ensureSession } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [role, setRoleState] = useState('recruiter');
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);

  useEffect(() => {
    ensureSession().then((r) => {
      setUser(r?.data?.user ?? null);
      setRoleState('recruiter');
    });
  }, []);

  const signup = async (name, email, company = 'Enterprise HR') => {
    const { data } = await api.post('/auth/signup', { name, email, role: 'recruiter', company });
    setUser(data.user);
    setRoleState('recruiter');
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
        signup,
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

