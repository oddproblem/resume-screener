import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import api, { ensureSession } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  // Why the sign-in modal was opened (e.g. "to send emails"), and what to do once signed in
  const [authReason, setAuthReason] = useState(null);
  const afterSignIn = useRef(null);

  useEffect(() => {
    ensureSession().then((r) => setUser(r?.data?.user ?? null));
  }, []);

  /** Accounts that proved their email with a code. Guests and the demo profile are not verified. */
  const isVerified = Boolean(user && !user.isTest && user.email);

  /** Open the sign-in modal, optionally explaining why and running `onSuccess` after sign-in. */
  const openSignIn = useCallback((reason = null, onSuccess = null) => {
    setAuthReason(reason);
    afterSignIn.current = onSuccess;
    setIsRoleModalOpen(true);
  }, []);

  const closeSignIn = useCallback(() => {
    setIsRoleModalOpen(false);
    setAuthReason(null);
    afterSignIn.current = null;
  }, []);

  // Email one-time-code sign-in: step 1 sends the code, step 2 verifies it and starts the session
  const requestOtp = async ({ email, name, company }) => {
    const { data } = await api.post('/auth/otp/request', { email, name, company });
    return data;
  };

  const verifyOtp = async (email, code) => {
    const { data } = await api.post('/auth/otp/verify', { email, code });
    setUser(data.user);
    const next = afterSignIn.current;
    afterSignIn.current = null;
    next?.();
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
        isVerified,
        requestOtp,
        verifyOtp,
        updateProfile,
        testLogin,
        logout,
        loading: user === undefined,
        isRoleModalOpen,
        setIsRoleModalOpen,
        openSignIn,
        closeSignIn,
        authReason,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
