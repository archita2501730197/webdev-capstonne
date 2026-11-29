import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
} from 'react';
import {
  apiFetch,
  setAccessToken,
  clearSessionStorage,
} from '../services/api';

const AuthContext = createContext(null);

const initialState = {
  user: (() => {
    const saved = localStorage.getItem('chatbuddy_user');
    return saved ? JSON.parse(saved) : null;
  })(),
  loading: true,
  theme: localStorage.getItem('chatbuddy_theme') || 'dark',
};

function authReducer(state, action) {
  switch (action.type) {
    case 'SET_USER':
      return { ...state, user: action.payload, loading: false };
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'LOGOUT':
      return { ...state, user: null, loading: false };
    case 'TOGGLE_THEME': {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      return { ...state, theme: next };
    }
    default:
      return state;
  }
}

export const AuthProvider = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem('chatbuddy_theme', state.theme);
  }, [state.theme]);

  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem('chatbuddy_access_token');
      if (!token) {
        dispatch({ type: 'SET_LOADING', payload: false });
        return;
      }
      try {
        const data = await apiFetch('/api/auth/me');
        localStorage.setItem('chatbuddy_user', JSON.stringify(data.user));
        dispatch({ type: 'SET_USER', payload: data.user });
      } catch {
        clearSessionStorage();
        dispatch({ type: 'LOGOUT' });
      }
    };
    verifySession();
  }, []);

  const persistSession = (data) => {
    setAccessToken(data.accessToken);
    localStorage.setItem('chatbuddy_user', JSON.stringify(data.user));
    dispatch({ type: 'SET_USER', payload: data.user });
  };

  const login = useCallback(async (email, password) => {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    persistSession(data);
    return data.user;
  }, []);

  const register = useCallback(async (name, username, email, password, about) => {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, username, email, password, about }),
    });
    persistSession(data);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    } finally {
      clearSessionStorage();
      dispatch({ type: 'LOGOUT' });
    }
  }, []);

  const logoutAllDevices = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout-all', { method: 'POST' });
    } finally {
      clearSessionStorage();
      dispatch({ type: 'LOGOUT' });
    }
  }, []);

  const updateUserLocal = useCallback((updatedUser) => {
    localStorage.setItem('chatbuddy_user', JSON.stringify(updatedUser));
    dispatch({ type: 'SET_USER', payload: updatedUser });
  }, []);

  const toggleTheme = useCallback(() => {
    dispatch({ type: 'TOGGLE_THEME' });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: state.user,
        loading: state.loading,
        theme: state.theme,
        login,
        register,
        logout,
        logoutAllDevices,
        updateUserLocal,
        toggleTheme,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
