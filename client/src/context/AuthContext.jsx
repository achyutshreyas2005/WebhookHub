import { useCallback, useState } from "react";
import api from "../services/api";
import AuthContext from "./authContext";

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);

  const login = useCallback((userData, jwtToken) => {
    setUser(userData);
    setToken(jwtToken);

    api.defaults.headers.common.Authorization = `Bearer ${jwtToken}`;
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);

    delete api.defaults.headers.common.Authorization;
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};