import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [role, setRoleState] = useState(() => localStorage.getItem('screener_role') || 'job_seeker');
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);

  useEffect(() => {
    api.get('/auth/me')
      .then((r) => {
        const u = r.data.user;
        setUser(u);
        if (u?.role) {
          setRoleState(u.role);
          localStorage.setItem('screener_role', u.role);
        }
      })
      .catch(() => setUser(null));
  }, []);

  const setRole = async (newRole) => {
    setRoleState(newRole);
    localStorage.setItem('screener_role', newRole);
    try {
      const { data } = await api.patch('/auth/role', { role: newRole });
      if (data?.user) setUser(data.user);
    } catch (e) {
      console.warn('Role switch network sync:', e.message);
    }
  };

  const signup = async (name, email, chosenRole) => {
    const roleToSet = chosenRole || role;
    const { data } = await api.post('/auth/signup', { name, email, role: roleToSet });
    setUser(data.user);
    setRoleState(data.user.role || roleToSet);
    localStorage.setItem('screener_role', data.user.role || roleToSet);
    return data.user;
  };

  const testLogin = async (requestedRole) => {
    const r = requestedRole || role || 'job_seeker';
    const { data } = await api.get(`/auth/test-login?role=${r}`);
    setUser(data.user);
    setRoleState(data.user.role || r);
    localStorage.setItem('screener_role', data.user.role || r);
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
        role,
        setRole,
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
